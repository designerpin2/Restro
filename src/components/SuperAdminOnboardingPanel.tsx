import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  LayoutGrid,
  Link2,
  List,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  Rocket,
  Save,
  Search,
  Sparkles,
  Store,
  Table2,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import {
  getOnboardingTrackerUrl,
  getRestaurantLoginUrl,
  getRestaurantPublicUrl,
  LIVE_APP_URL,
  sanitizeUsername,
} from '../firebase';
import { useSuperAdminOnboarding } from '../hooks/useOnboarding';
import type { CreateRestaurantInput } from '../hooks/useLiveOrders';
import type {
  AdminEmailGrant,
  OnboardingChecklist,
  OnboardingLead,
  OnboardingLeadSource,
  OnboardingStage,
  Order,
  Restaurant,
  RestaurantDietaryType,
  VenueMode,
} from '../types/order';
import type { RestaurantOverlayPrefill } from './SuperAdminAddRestaurantOverlay';
import {
  downloadSampleLeadsExcel,
  parseAndValidateLeadsSpreadsheet,
  type LeadBulkParseResult,
} from '../utils/leadBulkImport';
import {
  buildProgressWhatsAppMessage,
  buildWelcomeWhatsAppMessage,
  buildWhatsAppHref,
  getChecklistProgress,
  isLeadStalled,
  ONBOARDING_CHECKLIST_STEPS,
  ONBOARDING_STAGE_MAP,
  ONBOARDING_STAGES,
  suggestSlugFromName,
} from '../utils/onboarding';
import {
  getIndianPhoneError,
  getUpiIdError,
  normalizeIndianPhoneInput,
  normalizeUpiId,
} from '../utils/validation';

interface SuperAdminOnboardingPanelProps {
  restaurants: Restaurant[];
  orders: Order[];
  adminEmailGrants: AdminEmailGrant[];
  onCreateRestaurant: (input: CreateRestaurantInput) => Promise<Restaurant>;
  onOpenRestaurantMenu: (restaurantId: string) => void;
  onOpenRestaurantAdmin: (restaurantId: string) => void;
  onOpenOnboardingTracker: (trackingCode: string) => void;
  onOpenAddRestaurantWithPrefill?: (prefill: RestaurantOverlayPrefill) => void;
}

type StageFilter = 'all' | 'stalled' | OnboardingStage;
type LeadViewMode = 'grid' | 'table' | 'list';

const SOURCE_LABELS: Record<OnboardingLeadSource, string> = {
  homepage_form: 'Homepage Form',
  telecaller: 'Telecaller',
  manual: 'Manual Entry',
};

export function SuperAdminOnboardingPanel({
  restaurants,
  orders,
  adminEmailGrants,
  onCreateRestaurant,
  onOpenRestaurantMenu,
  onOpenRestaurantAdmin,
  onOpenOnboardingTracker,
  onOpenAddRestaurantWithPrefill,
}: SuperAdminOnboardingPanelProps) {
  const { leads, loading, error, createManualLead, bulkCreateLeads, updateLead, deleteLead } =
    useSuperAdminOnboarding(true);

  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [viewMode, setViewMode] = useState<LeadViewMode>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Bulk Upload Modal state
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [bulkResult, setBulkResult] = useState<LeadBulkParseResult | null>(null);
  const [bulkParsing, setBulkParsing] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkSubmitError, setBulkSubmitError] = useState<string | null>(null);
  const [bulkBannerNotice, setBulkBannerNotice] = useState<string | null>(null);
  const bulkFileInputRef = useRef<HTMLInputElement | null>(null);

  // Manual / Telecaller Lead Modal state
  const [showAddLead, setShowAddLead] = useState(false);
  const [newRestroName, setNewRestroName] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newLayout, setNewLayout] = useState('Dine-In Tables + Counter');
  const [newTables, setNewTables] = useState('12');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUpiId, setNewUpiId] = useState('');
  const [newUpiPayeeName, setNewUpiPayeeName] = useState('');
  const [newSource, setNewSource] = useState<OnboardingLeadSource>('telecaller');
  const [newAssignedTo, setNewAssignedTo] = useState('');
  const [newFollowUp, setNewFollowUp] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Selected Lead Editable Form State
  const [editStage, setEditStage] = useState<OnboardingStage>('new_lead');
  const [editAssignedTo, setEditAssignedTo] = useState('');
  const [editFollowUpDate, setEditFollowUpDate] = useState('');
  const [editInternalNotes, setEditInternalNotes] = useState('');
  const [editPublicNote, setEditPublicNote] = useState('');
  const [editLinkedRestroId, setEditLinkedRestroId] = useState('');
  const [editConfiguredAdminEmail, setEditConfiguredAdminEmail] = useState('');
  const [editUpiId, setEditUpiId] = useState('');
  const [editUpiPayeeName, setEditUpiPayeeName] = useState('');
  const [emailSaveBusy, setEmailSaveBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Convert Lead to Outlet state
  const [convertSlug, setConvertSlug] = useState('');
  const [convertDietaryType, setConvertDietaryType] = useState<RestaurantDietaryType>('both');
  const [convertBusy, setConvertBusy] = useState(false);
  const [convertError, setConvertError] = useState<string | null>(null);

  // Delete confirmation inline state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const selectedLead = useMemo(
    () => (selectedLeadId ? leads.find((l) => l.id === selectedLeadId) ?? null : null),
    [leads, selectedLeadId]
  );

  // Close 80% lead detail overlay or modals on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showBulkUpload && !bulkBusy) {
        setShowBulkUpload(false);
      } else if (showAddLead && !addBusy) {
        setShowAddLead(false);
      } else if (selectedLeadId && !saveBusy && !convertBusy && !deleteBusy) {
        setSelectedLeadId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showBulkUpload, bulkBusy, showAddLead, addBusy, selectedLeadId, saveBusy, convertBusy, deleteBusy]);

  // Hydrate editable fields when selected lead changes
  useEffect(() => {
    if (!selectedLead) return;
    setEditStage(selectedLead.stage);
    setEditAssignedTo(selectedLead.assignedTo);
    setEditFollowUpDate(selectedLead.followUpDate);
    setEditInternalNotes(selectedLead.internalNotes);
    setEditPublicNote(selectedLead.publicNote);
    setEditLinkedRestroId(selectedLead.linkedRestaurantId);
    setEditConfiguredAdminEmail(selectedLead.configuredAdminEmail || selectedLead.email || '');
    setEditUpiId(selectedLead.upiId ?? '');
    setEditUpiPayeeName(selectedLead.upiPayeeName ?? '');
    setConvertSlug(
      selectedLead.linkedRestaurantSlug ||
        suggestSlugFromName(selectedLead.restaurantName, selectedLead.city)
    );
    setConvertDietaryType('both');
    setSaveNotice(null);
    setSaveError(null);
    setConvertError(null);
    setConfirmDeleteId(null);
  }, [selectedLead?.id]);

  const metrics = useMemo(() => {
    const total = leads.length;
    const liveCount = leads.filter((l) => l.stage === 'live').length;
    const stalledCount = leads.filter((l) => isLeadStalled(l).stalled).length;
    const activeCount = leads.filter(
      (l) => l.stage !== 'live' && l.stage !== 'dropped' && l.stage !== 'on_hold'
    ).length;
    const conversionPct = total > 0 ? Math.round((liveCount / total) * 100) : 0;
    return { total, liveCount, stalledCount, activeCount, conversionPct };
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (stageFilter === 'stalled') {
        if (!isLeadStalled(lead).stalled) return false;
      } else if (stageFilter !== 'all' && lead.stage !== stageFilter) {
        return false;
      }
      if (!q) return true;
      return (
        lead.restaurantName.toLowerCase().includes(q) ||
        lead.ownerName.toLowerCase().includes(q) ||
        lead.phone.includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        (lead.configuredAdminEmail ?? '').toLowerCase().includes(q) ||
        lead.city.toLowerCase().includes(q) ||
        lead.assignedTo.toLowerCase().includes(q) ||
        lead.trackingCode.toLowerCase().includes(q)
      );
    });
  }, [leads, stageFilter, searchQuery]);

  const linkedRestaurant = useMemo(() => {
    if (!selectedLead) return null;
    const targetId = editLinkedRestroId || selectedLead.linkedRestaurantId;
    if (!targetId) return null;
    return restaurants.find((r) => r.id === targetId) ?? null;
  }, [selectedLead, editLinkedRestroId, restaurants]);

  // Smart auto-detection of completed setup steps when linked to a live outlet
  const autoDetectedSignals = useMemo(() => {
    if (!linkedRestaurant) return null;
    const dishCount = linkedRestaurant.menu?.length ?? 0;
    const staffCount = adminEmailGrants.filter(
      (g) => g.restaurantId === linkedRestaurant.id
    ).length;
    const hasPrivateAdminEmail = Boolean(
      linkedRestaurant.adminEmail || linkedRestaurant.restaurantEmail
    );
    const orderCount = orders.filter((o) => o.restaurantId === linkedRestaurant.id).length;
    return {
      outletCreated: true,
      menuUploaded: dishCount >= 1,
      staffInvited: staffCount >= 1 || hasPrivateAdminEmail,
      testOrderVerified: orderCount >= 1,
      dishCount,
      staffCount,
      orderCount,
    };
  }, [linkedRestaurant, adminEmailGrants, orders]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  const handleCreateManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    const phoneErr = getIndianPhoneError(newPhone);
    if (phoneErr) {
      setAddError(phoneErr);
      return;
    }
    if (newEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmail.trim())) {
      setAddError('Please enter a valid email address (or leave it blank).');
      return;
    }
    const upiErr = getUpiIdError(newUpiId);
    if (upiErr) {
      setAddError(upiErr);
      return;
    }
    setAddBusy(true);
    try {
      const created = await createManualLead({
        restaurantName: newRestroName,
        city: newCity,
        serviceLayout: newLayout,
        tables: newLayout.includes('Dine-In') ? newTables || '12' : 'N/A',
        ownerName: newOwnerName,
        phone: newPhone,
        email: newEmail,
        upiId: normalizeUpiId(newUpiId),
        upiPayeeName: newUpiPayeeName.trim(),
        source: newSource,
        assignedTo: newAssignedTo,
        followUpDate: newFollowUp,
        internalNotes: newNotes,
      });
      setSelectedLeadId(created.id);
      setShowAddLead(false);
      setNewRestroName('');
      setNewCity('');
      setNewTables('12');
      setNewOwnerName('');
      setNewPhone('');
      setNewEmail('');
      setNewUpiId('');
      setNewUpiPayeeName('');
      setNewAssignedTo('');
      setNewFollowUp('');
      setNewNotes('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Could not add onboarding lead.');
    } finally {
      setAddBusy(false);
    }
  };

  const handleBulkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkSubmitError(null);
    setBulkParsing(true);
    try {
      const result = await parseAndValidateLeadsSpreadsheet(file);
      setBulkResult(result);
    } finally {
      setBulkParsing(false);
      if (bulkFileInputRef.current) {
        bulkFileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmBulkUpload = async () => {
    if (!bulkResult || !bulkResult.ok || bulkResult.leads.length === 0) return;
    setBulkBusy(true);
    setBulkSubmitError(null);
    try {
      const createdCount = await bulkCreateLeads(bulkResult.leads);
      setShowBulkUpload(false);
      setBulkResult(null);
      setBulkBannerNotice(
        `Bulk uploaded ${createdCount} ${createdCount === 1 ? 'lead' : 'leads'} into Onboarding & Leads with live kasaqr.in trackers.`
      );
      window.setTimeout(() => setBulkBannerNotice(null), 5000);
    } catch (err) {
      setBulkSubmitError(
        err instanceof Error ? err.message : 'Could not import leads. Try again.'
      );
    } finally {
      setBulkBusy(false);
    }
  };

  const handleSaveConfiguredEmail = async () => {
    if (!selectedLead) return;
    const cleanedEmail = editConfiguredAdminEmail.trim().toLowerCase();
    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setSaveError('Please enter a valid configured admin email address.');
      return;
    }
    const upiErr = getUpiIdError(editUpiId);
    if (upiErr) {
      setSaveError(upiErr);
      return;
    }
    setEmailSaveBusy(true);
    setSaveError(null);
    setSaveNotice(null);
    try {
      await updateLead(
        selectedLead,
        {
          configuredAdminEmail: cleanedEmail,
          upiId: normalizeUpiId(editUpiId),
          upiPayeeName: editUpiPayeeName.trim(),
        },
        linkedRestaurant
      );
      setSaveNotice('Saved admin email & direct UPI settings for this lead.');
      window.setTimeout(() => setSaveNotice(null), 2800);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not update configured settings.');
    } finally {
      setEmailSaveBusy(false);
    }
  };

  const handleSaveLeadDetails = async () => {
    if (!selectedLead) return;
    const cleanedEmail = editConfiguredAdminEmail.trim().toLowerCase();
    if (cleanedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      setSaveError('Please enter a valid configured admin email address.');
      return;
    }
    const upiErr = getUpiIdError(editUpiId);
    if (upiErr) {
      setSaveError(upiErr);
      return;
    }
    setSaveBusy(true);
    setSaveError(null);
    setSaveNotice(null);
    try {
      const linked = restaurants.find((r) => r.id === editLinkedRestroId) ?? null;
      const nextSlug = linked?.username || linked?.id || '';
      await updateLead(
        selectedLead,
        {
          stage: editStage,
          assignedTo: editAssignedTo,
          followUpDate: editFollowUpDate,
          internalNotes: editInternalNotes,
          publicNote: editPublicNote,
          configuredAdminEmail: cleanedEmail,
          upiId: normalizeUpiId(editUpiId),
          upiPayeeName: editUpiPayeeName.trim(),
          linkedRestaurantId: linked?.id ?? '',
          linkedRestaurantSlug: nextSlug,
        },
        linked
      );
      setSaveNotice('Saved lead updates & synced restaurant tracker.');
      window.setTimeout(() => setSaveNotice(null), 2800);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save lead updates.');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleToggleChecklistStep = async (key: keyof OnboardingChecklist) => {
    if (!selectedLead) return;
    setSaveError(null);
    const nextChecklist: OnboardingChecklist = {
      ...selectedLead.checklist,
      [key]: !selectedLead.checklist[key],
    };
    const nextProgress = getChecklistProgress(nextChecklist);
    let nextStage = editStage;
    if (nextStage === 'new_lead' && nextChecklist.outletCreated) {
      nextStage = 'outlet_configured';
    }
    if (nextChecklist.qrPackShared && nextStage !== 'live') {
      nextStage = 'qr_shared';
    }
    try {
      await updateLead(
        selectedLead,
        {
          checklist: nextChecklist,
          stage: nextStage,
        },
        linkedRestaurant
      );
      setEditStage(nextStage);
      setSaveNotice(
        `Checklist updated (${nextProgress.completed}/${nextProgress.total} complete · ${nextProgress.percent}%).`
      );
      window.setTimeout(() => setSaveNotice(null), 2200);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not update checklist.');
    }
  };

  const handleSyncAutoDetected = async () => {
    if (!selectedLead || !autoDetectedSignals) return;
    const nextChecklist: OnboardingChecklist = {
      outletCreated: selectedLead.checklist.outletCreated || autoDetectedSignals.outletCreated,
      menuUploaded: selectedLead.checklist.menuUploaded || autoDetectedSignals.menuUploaded,
      staffInvited: selectedLead.checklist.staffInvited || autoDetectedSignals.staffInvited,
      testOrderVerified:
        selectedLead.checklist.testOrderVerified || autoDetectedSignals.testOrderVerified,
      qrPackShared: selectedLead.checklist.qrPackShared,
    };
    setSaveBusy(true);
    setSaveError(null);
    try {
      await updateLead(selectedLead, { checklist: nextChecklist }, linkedRestaurant);
      setSaveNotice('Synced detected outlet milestones to checklist & tracker.');
      window.setTimeout(() => setSaveNotice(null), 2800);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not sync milestones.');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleConvertLeadToOutlet = async () => {
    if (!selectedLead) return;
    const safeSlug = sanitizeUsername(convertSlug || selectedLead.restaurantName);
    if (!safeSlug) {
      setConvertError('Enter a valid URL username (at least 2 lowercase letters/numbers).');
      return;
    }
    const existingSlug = restaurants.find(
      (r) => (r.username || '').toLowerCase() === safeSlug.toLowerCase()
    );
    if (existingSlug) {
      setConvertError(`Username "${safeSlug}" is already used by ${existingSlug.name}.`);
      return;
    }

    setConvertBusy(true);
    setConvertError(null);
    try {
      const venueMode: VenueMode = selectedLead.serviceLayout.toLowerCase().includes('street')
        ? 'street_counter'
        : 'hybrid';

      const effectiveAdminEmail = (
        editConfiguredAdminEmail.trim() ||
        selectedLead.configuredAdminEmail ||
        selectedLead.email ||
        ''
      )
        .trim()
        .toLowerCase();

      const effectiveUpiId = normalizeUpiId(editUpiId || selectedLead.upiId || '');
      const effectiveUpiPayee = (editUpiPayeeName || selectedLead.upiPayeeName || '').trim();

      const createdOutlet = await onCreateRestaurant({
        name: selectedLead.restaurantName,
        subtitle: selectedLead.city
          ? `Fresh QR Ordering · ${selectedLead.city}`
          : 'Commission-Free QR Menu Ordering',
        venueMode,
        dietaryType: convertDietaryType,
        address: selectedLead.city || 'India',
        phone: selectedLead.phone,
        ownerName: selectedLead.ownerName,
        ownerPhone: selectedLead.phone,
        chefName: selectedLead.ownerName,
        chefSpecialty: 'Freshly prepared kitchen specials',
        kitchenHygieneNote: 'Fresh ingredients prepared daily upon QR order',
        username: safeSlug,
        customUrl: `${LIVE_APP_URL}/${safeSlug}/menu`,
        restaurantEmail: selectedLead.email || effectiveAdminEmail || undefined,
        adminEmail: effectiveAdminEmail || undefined,
        upiId: effectiveUpiId || undefined,
        upiPayeeName: effectiveUpiPayee || undefined,
      });

      const nextChecklist: OnboardingChecklist = {
        ...selectedLead.checklist,
        outletCreated: true,
        staffInvited: Boolean(effectiveAdminEmail) || selectedLead.checklist.staffInvited,
      };
      const nextStage: OnboardingStage =
        selectedLead.stage === 'live' ? 'live' : 'outlet_configured';

      await updateLead(
        selectedLead,
        {
          configuredAdminEmail: effectiveAdminEmail,
          linkedRestaurantId: createdOutlet.id,
          linkedRestaurantSlug: createdOutlet.username || createdOutlet.id,
          stage: nextStage,
          checklist: nextChecklist,
          publicNote: `Great news! Your outlet profile is live at ${LIVE_APP_URL}/${safeSlug}/menu. Next step: finalizing your menu and QR pack.`,
        },
        createdOutlet
      );

      setEditLinkedRestroId(createdOutlet.id);
      setEditStage(nextStage);
      setEditPublicNote(
        `Great news! Your outlet profile is live at ${LIVE_APP_URL}/${safeSlug}/menu. Next step: finalizing your menu and QR pack.`
      );
      setSaveNotice(`Created & linked outlet "${createdOutlet.name}" at ${LIVE_APP_URL}/${safeSlug}/menu.`);
    } catch (err) {
      setConvertError(err instanceof Error ? err.message : 'Could not create outlet from lead.');
    } finally {
      setConvertBusy(false);
    }
  };

  const handleMarkGoLive = async () => {
    if (!selectedLead) return;
    setSaveBusy(true);
    setSaveError(null);
    try {
      const completedChecklist: OnboardingChecklist = {
        outletCreated: true,
        menuUploaded: true,
        staffInvited: true,
        testOrderVerified: true,
        qrPackShared: true,
      };
      const nowIso = new Date().toISOString();
      const nextPublicNote =
        'Congratulations! Your onboarding is 100% complete and your outlet is now live on KasaQR.';
      await updateLead(
        selectedLead,
        {
          stage: 'live',
          checklist: completedChecklist,
          wentLiveAt: selectedLead.wentLiveAt || nowIso,
          publicNote: nextPublicNote,
        },
        linkedRestaurant
      );
      setEditStage('live');
      setEditPublicNote(nextPublicNote);
      setSaveNotice(
        `${selectedLead.restaurantName} is marked LIVE! Tap "Send Welcome on WhatsApp" below to notify ${selectedLead.ownerName}.`
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not mark outlet live.');
    } finally {
      setSaveBusy(false);
    }
  };

  const handleMarkWelcomeSent = async () => {
    if (!selectedLead) return;
    try {
      await updateLead(
        selectedLead,
        { welcomeSentAt: new Date().toISOString() },
        linkedRestaurant
      );
    } catch {
      // Non-blocking timestamp log
    }
  };

  const handleDeleteLead = async (lead: OnboardingLead) => {
    setDeleteBusy(true);
    try {
      await deleteLead(lead);
      setConfirmDeleteId(null);
      setSelectedLeadId(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not delete lead.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const selectedProgress = selectedLead ? getChecklistProgress(selectedLead.checklist) : null;
  const selectedTrackerUrl = selectedLead ? getOnboardingTrackerUrl(selectedLead.trackingCode) : '';
  const selectedWelcomeMessage = selectedLead
    ? buildWelcomeWhatsAppMessage(selectedLead, linkedRestaurant)
    : '';
  const selectedWelcomeHref = selectedLead
    ? buildWhatsAppHref(selectedLead.phone, selectedWelcomeMessage)
    : '#';
  const selectedProgressHref = selectedLead
    ? buildWhatsAppHref(selectedLead.phone, buildProgressWhatsAppMessage(selectedLead))
    : '#';

  const selectedLiveMenuUrl = linkedRestaurant
    ? getRestaurantPublicUrl(
        linkedRestaurant.customUrl,
        linkedRestaurant.id,
        linkedRestaurant.username
      )
    : selectedLead?.linkedRestaurantSlug
      ? `${LIVE_APP_URL}/${encodeURIComponent(selectedLead.linkedRestaurantSlug)}/menu`
      : '';
  const selectedAdminLoginUrl = linkedRestaurant
    ? getRestaurantLoginUrl(
        linkedRestaurant.customUrl,
        linkedRestaurant.id,
        linkedRestaurant.username
      )
    : selectedLead?.linkedRestaurantSlug
      ? `${LIVE_APP_URL}/${encodeURIComponent(selectedLead.linkedRestaurantSlug)}/login`
      : '';

  return (
    <div className="space-y-6">
      {/* Phase 1 Business KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5">
          <p className="text-[11px] font-medium text-[#6B6B65]">Total Onboarding Leads</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#141413]">
            {metrics.total}
          </p>
          <p className="mt-0.5 text-[11px] text-[#575752]">Synced with Sheet + Super Admin</p>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5">
          <p className="text-[11px] font-medium text-[#6B6B65]">Active In Pipeline</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#EA580C]">
            {metrics.activeCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#575752]">Working toward go-live</p>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5">
          <p className="text-[11px] font-medium text-[#6B6B65]">Stalled (&gt;24h)</p>
          <p
            className={`mt-1 font-mono tabular-nums text-2xl font-semibold ${
              metrics.stalledCount > 0 ? 'text-[#B91C1C]' : 'text-[#166534]'
            }`}
          >
            {metrics.stalledCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#575752]">
            {metrics.stalledCount > 0 ? 'Needs telecaller follow-up' : 'All leads moving'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5">
          <p className="text-[11px] font-medium text-[#6B6B65]">Live on kasaqr.in</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#166534]">
            {metrics.liveCount}
          </p>
          <p className="mt-0.5 text-[11px] text-[#575752]">Completed 100% onboarding</p>
        </div>

        <div className="bg-white rounded-xl border border-[#E5E5E0] p-3.5 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-medium text-[#6B6B65]">Lead → Live Rate</p>
          <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-[#141413]">
            {metrics.conversionPct}%
          </p>
          <p className="mt-0.5 text-[11px] text-[#575752]">Conversion efficiency</p>
        </div>
      </div>

      {/* Toolbar: Search + View Switcher (Grid/Table/List) + Bulk Upload + Add Telecaller Lead */}
      <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0 max-w-md">
            <Search className="w-4 h-4 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search cafe, owner, 10-digit phone, city, telecaller..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs sm:text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Grid / Table / List View Switcher */}
            <div
              role="group"
              aria-label="Leads view layout"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#ECECE7]"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-[#575752] hover:text-[#141413]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                List
              </button>
            </div>

            {/* Bulk Upload Button right beside Add Telecaller */}
            <button
              type="button"
              onClick={() => {
                setBulkResult(null);
                setBulkSubmitError(null);
                setShowBulkUpload(true);
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#166534] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Bulk Upload
            </button>

            <button
              type="button"
              onClick={() => {
                setAddError(null);
                setShowAddLead(true);
              }}
              className="min-h-[40px] px-4 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Telecaller / Walk-in Lead
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
              stageFilter === 'all'
                ? 'bg-[#141413] text-white border-[#141413]'
                : 'bg-[#FAF9F7] text-[#3F3F3B] border-[#E5E5E0] hover:bg-white'
            }`}
          >
            All ({leads.length})
          </button>

          <button
            type="button"
            onClick={() => setStageFilter('stalled')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              stageFilter === 'stalled'
                ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA] hover:bg-[#FEE2E2]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Stalled ({metrics.stalledCount})
          </button>

          {ONBOARDING_STAGES.map((stage) => {
            const count = leads.filter((l) => l.stage === stage.id).length;
            const active = stageFilter === stage.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setStageFilter(stage.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#166534] text-white border-[#166534]'
                    : 'bg-white text-[#3F3F3B] border-[#E5E5E0] hover:bg-[#FAF9F7]'
                }`}
              >
                {stage.shortLabel} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {bulkBannerNotice && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs font-medium text-[#166534] flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {bulkBannerNotice}
          </span>
          <button
            type="button"
            onClick={() => setBulkBannerNotice(null)}
            className="text-[#166534] hover:text-[#14532D] cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Full-Width Leads Workspace (Grid / Table / List using <table>) */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-10 text-center text-sm text-[#575752] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#166534]" />
          Loading onboarding leads...
        </div>
      ) : leads.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-10 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#FFF7ED] border border-[#FED7AA] text-[#EA580C] flex items-center justify-center mx-auto">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <h3 className="font-display text-xl font-semibold text-[#141413]">
            No onboarding leads yet
          </h3>
          <p className="text-xs sm:text-sm text-[#575752] max-w-md mx-auto">
            Every restaurant submitting the <strong>Request onboarding</strong> form on{' '}
            <span className="font-mono">https://kasaqr.in</span> will appear here automatically (while
            also syncing to your Google Sheet), or you can bulk upload / add a telecaller lead right now.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setBulkResult(null);
                setBulkSubmitError(null);
                setShowBulkUpload(true);
              }}
              className="min-h-[40px] px-4 rounded-xl border border-[#166534] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-[#166534] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Bulk Upload Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => setShowAddLead(true)}
              className="min-h-[40px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add First Telecaller Lead
            </button>
          </div>
        </div>
      ) : filteredLeads.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5E5E0] p-8 text-center text-xs text-[#6B6B65]">
          No leads match your current filter or search.
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredLeads.map((lead) => {
            const isSelected = selectedLead?.id === lead.id;
            const progress = getChecklistProgress(lead.checklist);
            const stageMeta = ONBOARDING_STAGE_MAP[lead.stage] ?? ONBOARDING_STAGES[0];
            const stalledInfo = isLeadStalled(lead);
            return (
              <button
                key={lead.id}
                type="button"
                onClick={() => setSelectedLeadId(lead.id)}
                className={`w-full text-left rounded-2xl border p-4 transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-white border-[#166534] ring-2 ring-[#166534]/15 shadow-xs'
                    : 'bg-white border-[#E5E5E0] hover:border-[#166534]/60 hover:shadow-xs'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-semibold text-[#141413] truncate">
                          {lead.restaurantName}
                        </h3>
                        {stalledInfo.stalled && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[10px] font-semibold text-[#B91C1C]">
                            <AlertTriangle className="w-3 h-3" />
                            Stalled {stalledInfo.hoursSinceUpdate}h
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#575752] truncate">
                        {lead.ownerName} · <span className="font-mono">{lead.phone}</span>
                        {lead.city ? ` · ${lead.city}` : ''}
                      </p>
                      {(lead.configuredAdminEmail || lead.email) && (
                        <p className="mt-0.5 text-[11px] font-mono text-[#6B6B65] truncate">
                          {lead.configuredAdminEmail || lead.email}
                        </p>
                      )}
                      {lead.upiId && (
                        <p className="mt-0.5 text-[11px] font-mono text-[#166534] truncate">
                          UPI: {lead.upiId}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${stageMeta.badgeClass}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${stageMeta.dotClass}`} />
                      {stageMeta.shortLabel}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#575752] font-medium">
                        Go-Live Progress ({progress.completed}/{progress.total})
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-[#141413]">
                        {progress.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#ECECE7] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          lead.stage === 'live' ? 'bg-[#166534]' : 'bg-[#EA580C]'
                        }`}
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-3 pt-2.5 border-t border-[#F2F2EE] flex items-center justify-between gap-2 text-[11px] text-[#6B6B65]">
                  <span className="truncate">
                    {SOURCE_LABELS[lead.source]}
                    {lead.assignedTo ? ` · ${lead.assignedTo}` : ''}
                  </span>
                  <span className="font-semibold text-[#166534] inline-flex items-center gap-1 shrink-0">
                    Manage
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-[#E5E5E0] bg-[#FAF9F7] text-[11px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                  <th className="py-3 px-4">Restaurant &amp; City</th>
                  <th className="py-3 px-4">Owner &amp; Phone</th>
                  <th className="py-3 px-4">Admin Email / UPI</th>
                  <th className="py-3 px-4">Stage</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Telecaller / Follow-Up</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7] text-xs">
                {filteredLeads.map((lead) => {
                  const progress = getChecklistProgress(lead.checklist);
                  const stageMeta = ONBOARDING_STAGE_MAP[lead.stage] ?? ONBOARDING_STAGES[0];
                  const stalledInfo = isLeadStalled(lead);
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLeadId(lead.id)}
                      className="hover:bg-[#FAF9F7] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[#141413]">{lead.restaurantName}</span>
                          {stalledInfo.stalled && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[10px] font-semibold text-[#B91C1C]">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              {stalledInfo.hoursSinceUpdate}h
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#6B6B65] mt-0.5">
                          {lead.city || '—'} · {SOURCE_LABELS[lead.source]}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[#141413]">{lead.ownerName}</p>
                        <p className="font-mono text-[11px] text-[#575752]">+91 {lead.phone}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-mono text-[11px] text-[#141413] max-w-[200px] truncate">
                          {lead.configuredAdminEmail || lead.email || '—'}
                        </p>
                        {lead.upiId && (
                          <p className="font-mono text-[10px] text-[#166534] max-w-[200px] truncate">
                            UPI: {lead.upiId}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold whitespace-nowrap ${stageMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${stageMeta.dotClass}`} />
                          {stageMeta.shortLabel}
                        </span>
                      </td>
                      <td className="py-3 px-4 min-w-[130px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-[#ECECE7] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                lead.stage === 'live' ? 'bg-[#166534]' : 'bg-[#EA580C]'
                              }`}
                              style={{ width: `${progress.percent}%` }}
                            />
                          </div>
                          <span className="font-mono tabular-nums text-[11px] font-semibold text-[#141413] shrink-0">
                            {progress.percent}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-[#141413]">{lead.assignedTo || 'Unassigned'}</p>
                        <p className="text-[11px] text-[#6B6B65]">
                          {lead.followUpDate ? `Follow-up ${lead.followUpDate}` : 'No date'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLeadId(lead.id);
                          }}
                          className="min-h-[32px] px-2.5 rounded-lg border border-[#E5E5E0] bg-white hover:border-[#166534] text-[11px] font-semibold text-[#166534] inline-flex items-center gap-1 cursor-pointer"
                        >
                          Open
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* List View — explicitly built with a semantic <table> as requested */
        <div className="bg-white rounded-2xl border border-[#E5E5E0] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E5E5E0] bg-[#FAF9F7] text-[11px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                  <th className="py-2.5 px-4">Lead</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3">Checklist</th>
                  <th className="py-2.5 px-3">Assigned</th>
                  <th className="py-2.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECECE7] text-xs">
                {filteredLeads.map((lead) => {
                  const progress = getChecklistProgress(lead.checklist);
                  const stageMeta = ONBOARDING_STAGE_MAP[lead.stage] ?? ONBOARDING_STAGES[0];
                  const stalledInfo = isLeadStalled(lead);
                  return (
                    <tr
                      key={lead.id}
                      onClick={() => setSelectedLeadId(lead.id)}
                      className="hover:bg-[#FAF9F7] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[#141413]">
                            {lead.restaurantName}
                          </span>
                          {lead.city && (
                            <span className="text-[11px] text-[#6B6B65]">· {lead.city}</span>
                          )}
                          {stalledInfo.stalled && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[10px] font-semibold text-[#B91C1C]">
                              <AlertTriangle className="w-2.5 h-2.5" />
                              Stalled {stalledInfo.hoursSinceUpdate}h
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="text-[#141413] font-medium">{lead.ownerName}</span>{' '}
                        <span className="font-mono text-[11px] text-[#575752]">({lead.phone})</span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${stageMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${stageMeta.dotClass}`} />
                          {stageMeta.shortLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono tabular-nums text-[11px] font-semibold text-[#141413]">
                        {progress.completed}/{progress.total} ({progress.percent}%)
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-[#575752]">
                        {lead.assignedTo || 'Unassigned'}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <span className="text-[11px] font-semibold text-[#166534] inline-flex items-center gap-1">
                          View
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 80% Left-to-Right Slide-Over Lead Detail Overlay */}
      <AnimatePresence>
        {selectedLead && selectedProgress && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Lead details for ${selectedLead.restaurantName}`}
            className="fixed inset-0 z-50 flex justify-start"
          >
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => {
                if (!saveBusy && !convertBusy && !deleteBusy) setSelectedLeadId(null);
              }}
              className="fixed inset-0 bg-[#141413]/45 backdrop-blur-[2px]"
            />

            {/* 80% Left-to-Right Panel */}
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 320 }}
              className="relative z-10 w-[95vw] sm:w-[80vw] max-w-[1280px] h-[100dvh] bg-[#FAF9F7] border-r border-[#E5E5E0] shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Sticky Overlay Header */}
              <header className="shrink-0 bg-white border-b border-[#E5E5E0] px-5 sm:px-7 py-4 flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413] truncate">
                      {selectedLead.restaurantName}
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                        ONBOARDING_STAGE_MAP[selectedLead.stage]?.badgeClass
                      }`}
                    >
                      {ONBOARDING_STAGE_MAP[selectedLead.stage]?.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#575752]">
                    {selectedLead.ownerName} ·{' '}
                    <span className="font-mono font-medium text-[#141413]">
                      {selectedLead.phone}
                    </span>
                    {selectedLead.email ? ` · ${selectedLead.email}` : ''}
                  </p>
                  <p className="text-[11px] text-[#6B6B65]">
                    {selectedLead.city || 'City not specified'} · {selectedLead.serviceLayout}
                    {selectedLead.tables && selectedLead.tables !== 'N/A'
                      ? ` (${selectedLead.tables} tables)`
                      : ''}{' '}
                    · Source: {SOURCE_LABELS[selectedLead.source]}
                  </p>
                </div>

                {/* Quick Call, WhatsApp & Close Buttons */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                  <a
                    href={`tel:+91${selectedLead.phone}`}
                    className="min-h-[36px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-white text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#166534]" />
                    Call
                  </a>
                  <a
                    href={selectedProgressHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] hover:bg-[#DCFCE7] text-xs font-semibold text-[#166534] inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Share Tracker on WhatsApp</span>
                    <span className="sm:hidden">WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    disabled={saveBusy || convertBusy || deleteBusy}
                    onClick={() => setSelectedLeadId(null)}
                    aria-label="Close lead details"
                    className="min-h-[36px] min-w-[36px] rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] hover:bg-[#ECECE7] text-[#575752] hover:text-[#141413] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </header>

              {/* Scrollable Overlay Body */}
              <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5">
                <div className="bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-6 space-y-5">

              {saveNotice && (
                <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-xs font-medium text-[#166534] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {saveNotice}
                </div>
              )}
              {saveError && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]">
                  {saveError}
                </div>
              )}

              {/* Structured Lead Details & Configurable Admin Email */}
              <div className="rounded-2xl border border-[#E5E5E0] bg-[#FAF9F7] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#575752]">
                    Lead Details &amp; Admin Email Configuration
                  </h3>
                  <span className="text-[11px] text-[#6B6B65]">
                    Added{' '}
                    {new Date(selectedLead.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                  <div className="bg-white rounded-xl border border-[#ECECE7] px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                      Restaurant Name
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#141413] truncate">
                      {selectedLead.restaurantName}
                    </dd>
                  </div>
                  <div className="bg-white rounded-xl border border-[#ECECE7] px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                      Owner / Manager
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[#141413] truncate">
                      {selectedLead.ownerName}
                    </dd>
                  </div>
                  <div className="bg-white rounded-xl border border-[#ECECE7] px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                      Mobile / WhatsApp
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#141413]">
                      +91 {selectedLead.phone}
                    </dd>
                  </div>
                  <div className="bg-white rounded-xl border border-[#ECECE7] px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65] inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      Location / City
                    </dt>
                    <dd className="mt-0.5 font-medium text-[#141413] truncate">
                      {selectedLead.city || 'Not specified'}
                    </dd>
                  </div>
                  <div className="bg-white rounded-xl border border-[#ECECE7] px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                      Service Layout &amp; Tables
                    </dt>
                    <dd className="mt-0.5 font-medium text-[#141413] truncate">
                      {selectedLead.serviceLayout}
                      {selectedLead.tables && selectedLead.tables !== 'N/A'
                        ? ` · ${selectedLead.tables} tables`
                        : ''}
                    </dd>
                  </div>
                  <div className="bg-white rounded-xl border border-[#ECECE7] px-3 py-2.5">
                    <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65] inline-flex items-center gap-1">
                      <Mail className="w-3 h-3" />
                      Submitted Email ID
                    </dt>
                    <dd className="mt-0.5 font-mono text-[#141413] break-all">
                      {selectedLead.email || 'Not provided'}
                    </dd>
                  </div>
                </dl>

                {/* Configurable Admin Email & Direct UPI Input */}
                <div className="bg-white rounded-xl border border-[#166534]/30 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label
                      htmlFor="lead-configured-admin-email"
                      className="text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#166534]" />
                      Configured Admin Email &amp; Direct UPI ID (0% Fee)
                    </label>
                    <span className="text-[10px] font-medium text-[#166534]">
                      Auto-applied when provisioning outlet
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label
                        htmlFor="lead-configured-admin-email"
                        className="block text-[11px] font-medium text-[#575752] mb-1"
                      >
                        Admin Login Email
                      </label>
                      <input
                        id="lead-configured-admin-email"
                        type="email"
                        value={editConfiguredAdminEmail}
                        onChange={(e) => setEditConfiguredAdminEmail(e.target.value)}
                        placeholder="owner@restaurant.com"
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413] focus:border-[#166534] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lead-configured-upi-id"
                        className="block text-[11px] font-medium text-[#575752] mb-1 inline-flex items-center gap-1"
                      >
                        <QrCode className="w-3 h-3 text-[#166534]" />
                        Restaurant UPI ID (VPA)
                      </label>
                      <input
                        id="lead-configured-upi-id"
                        type="text"
                        value={editUpiId}
                        onChange={(e) => setEditUpiId(e.target.value)}
                        placeholder="cafe@okicici"
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] font-mono text-xs text-[#141413] focus:border-[#166534] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lead-configured-upi-payee"
                        className="block text-[11px] font-medium text-[#575752] mb-1"
                      >
                        UPI Payee Name
                      </label>
                      <input
                        id="lead-configured-upi-payee"
                        type="text"
                        value={editUpiPayeeName}
                        onChange={(e) => setEditUpiPayeeName(e.target.value)}
                        placeholder={selectedLead.restaurantName}
                        className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] focus:border-[#166534] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-[#6B6B65]">
                      Keep the submitted email or configure a custom admin email &amp; UPI VPA before
                      onboarding.
                    </p>
                    <button
                      type="button"
                      disabled={emailSaveBusy}
                      onClick={() => void handleSaveConfiguredEmail()}
                      className="min-h-[36px] px-3.5 rounded-lg bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {emailSaveBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      {emailSaveBusy ? 'Saving...' : 'Save Email & UPI'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Restaurant-Facing Live Tracker URL Box */}
              <div className="rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#166534]" />
                    Restaurant Self-Tracking Progress URL (PII-Free)
                  </p>
                  <span className="font-mono text-[11px] text-[#6B6B65]">
                    Code: {selectedLead.trackingCode}
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <code className="flex-1 text-xs font-mono bg-white border border-[#E5E5E0] rounded-lg px-3 py-2 text-[#141413] break-all">
                    {selectedTrackerUrl}
                  </code>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(`tracker-${selectedLead.id}`, selectedTrackerUrl)}
                      className="min-h-[36px] px-3 rounded-lg border border-[#E5E5E0] bg-white hover:bg-[#F2F2EE] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedKey === `tracker-${selectedLead.id}` ? (
                        <Check className="w-3.5 h-3.5 text-[#166534]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 text-[#6B6B65]" />
                      )}
                      {copiedKey === `tracker-${selectedLead.id}` ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOnboardingTracker(selectedLead.trackingCode)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#141413] hover:bg-[#2C2C2A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Preview
                    </button>
                  </div>
                </div>
              </div>

              {/* 5-Step Go-Live Checklist */}
              <div className="rounded-2xl border border-[#E5E5E0] p-4 space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#141413]">
                      5-Step Go-Live Readiness Checklist
                    </h3>
                    <p className="text-xs text-[#6B6B65]">
                      Updates sync immediately to the restaurant&apos;s live tracker page.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums text-sm font-bold text-[#166534]">
                      {selectedProgress.completed}/{selectedProgress.total} ({selectedProgress.percent}%)
                    </span>
                  </div>
                </div>

                <div className="h-2 rounded-full bg-[#ECECE7] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      selectedLead.stage === 'live' ? 'bg-[#166534]' : 'bg-[#EA580C]'
                    }`}
                    style={{ width: `${selectedProgress.percent}%` }}
                  />
                </div>

                {autoDetectedSignals && (
                  <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <p className="text-[11px] text-[#14532D]">
                      <Sparkles className="w-3.5 h-3.5 inline mr-1 -mt-0.5 text-[#166534]" />
                      Linked outlet signals: <strong>{autoDetectedSignals.dishCount}</strong> dishes ·{' '}
                      <strong>{autoDetectedSignals.staffCount}</strong> staff grants ·{' '}
                      <strong>{autoDetectedSignals.orderCount}</strong> orders
                    </p>
                    <button
                      type="button"
                      disabled={saveBusy}
                      onClick={() => void handleSyncAutoDetected()}
                      className="min-h-[30px] px-2.5 rounded-lg bg-[#166534] hover:bg-[#14532D] text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Auto-Check Detected
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  {ONBOARDING_CHECKLIST_STEPS.map((step, idx) => {
                    const checked = Boolean(selectedLead.checklist[step.key]);
                    return (
                      <label
                        key={step.key}
                        className={`flex items-start gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#F0FDF4]/70 border-[#BBF7D0]'
                            : 'bg-[#FAF9F7] border-[#ECECE7] hover:bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => void handleToggleChecklistStep(step.key)}
                          className="mt-0.5 h-4 w-4 rounded accent-[#166534] cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs sm:text-sm font-semibold ${
                              checked ? 'text-[#166534]' : 'text-[#141413]'
                            }`}
                          >
                            {idx + 1}. {step.title}
                          </p>
                          <p className="text-[11px] text-[#575752] mt-0.5">{step.adminHint}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Convert Lead to Live Outlet / Link Existing Outlet */}
              <div className="rounded-2xl border border-[#FED7AA] bg-[#FFF7ED]/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-sm font-semibold text-[#141413] inline-flex items-center gap-1.5">
                    <Store className="w-4 h-4 text-[#EA580C]" />
                    Link or Provision Live Outlet on kasaqr.in
                  </h3>
                  {linkedRestaurant && (
                    <span className="text-[11px] font-mono font-semibold text-[#166534]">
                      Linked: /{linkedRestaurant.username || linkedRestaurant.id}
                    </span>
                  )}
                </div>

                {linkedRestaurant ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="bg-white rounded-xl border border-[#E5E5E0] p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                          Live Storefront URL
                        </p>
                        <p className="font-mono text-[#141413] break-all mt-0.5">
                          {selectedLiveMenuUrl}
                        </p>
                      </div>
                      <div className="bg-white rounded-xl border border-[#E5E5E0] p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6B6B65]">
                          Admin &amp; Kitchen Login
                        </p>
                        <p className="font-mono text-[#141413] break-all mt-0.5">
                          {selectedAdminLoginUrl}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenRestaurantMenu(linkedRestaurant.id)}
                        className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E5E5E0] hover:border-[#166534] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        Open Live Menu
                        <ArrowRight className="w-3.5 h-3.5 text-[#166534]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenRestaurantAdmin(linkedRestaurant.id)}
                        className="min-h-[36px] px-3 rounded-lg bg-white border border-[#E5E5E0] hover:border-[#166534] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        Open Admin &amp; QR Studio
                        <ArrowRight className="w-3.5 h-3.5 text-[#166534]" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-semibold text-[#141413] mb-1">
                          Reserve Outlet URL Slug (https://kasaqr.in/&lt;slug&gt;/menu)
                        </label>
                        <input
                          type="text"
                          value={convertSlug}
                          onChange={(e) => setConvertSlug(e.target.value)}
                          placeholder="e.g. chaitawahouse"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-[#FED7AA] bg-white font-mono text-xs text-[#141413] focus:border-[#EA580C] focus:outline-none"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-[#141413] mb-1">
                          Kitchen Type
                        </label>
                        <select
                          value={convertDietaryType}
                          onChange={(e) =>
                            setConvertDietaryType(e.target.value as RestaurantDietaryType)
                          }
                          className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#FED7AA] bg-white text-xs font-medium text-[#141413]"
                        >
                          <option value="veg">Pure Veg</option>
                          <option value="non_veg">Non-Veg</option>
                          <option value="both">Both (Veg &amp; Non-Veg)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          disabled={convertBusy}
                          onClick={() => void handleConvertLeadToOutlet()}
                          className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          {convertBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                          {convertBusy ? 'Creating...' : 'Create Outlet'}
                        </button>
                      </div>
                    </div>

                    {onOpenAddRestaurantWithPrefill && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLeadId(null);
                          onOpenAddRestaurantWithPrefill({
                            name: selectedLead.restaurantName,
                            address: selectedLead.city,
                            phone: selectedLead.phone,
                            ownerName: selectedLead.ownerName,
                            ownerPhone: selectedLead.phone,
                            restaurantEmail: selectedLead.email,
                            adminEmail:
                              editConfiguredAdminEmail.trim() ||
                              selectedLead.configuredAdminEmail ||
                              selectedLead.email,
                            username: sanitizeUsername(convertSlug || selectedLead.restaurantName) || '',
                            venueMode: selectedLead.serviceLayout.toLowerCase().includes('street')
                              ? 'street_counter'
                              : 'hybrid',
                            dietaryType: convertDietaryType,
                            upiId: normalizeUpiId(editUpiId || selectedLead.upiId || ''),
                            upiPayeeName: (
                              editUpiPayeeName ||
                              selectedLead.upiPayeeName ||
                              ''
                            ).trim(),
                          });
                        }}
                        className="text-xs font-semibold text-[#166534] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        Or open full 2-step Onboard New Restaurant + Add Dishes overlay prefilled →
                      </button>
                    )}

                    {convertError && (
                      <p className="text-xs font-medium text-[#B91C1C]">{convertError}</p>
                    )}

                    <div className="pt-2 border-t border-[#FED7AA]/70">
                      <label className="block text-[11px] font-medium text-[#575752] mb-1">
                        Or link an already-created outlet:
                      </label>
                      <select
                        value={editLinkedRestroId}
                        onChange={(e) => setEditLinkedRestroId(e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-xl border border-[#E5E5E0] bg-white text-xs text-[#141413]"
                      >
                        <option value="">-- Not linked yet --</option>
                        {restaurants.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} (/{r.username || r.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* One-Click Go Live & WhatsApp Welcome Complete Block */}
              <div className="rounded-2xl border border-[#86EFAC] bg-[#F0FDF4] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#14532D] inline-flex items-center gap-1.5">
                      <Rocket className="w-4 h-4 text-[#166534]" />
                      Go-Live &amp; WhatsApp Welcome Confirmation
                    </h3>
                    <p className="text-xs text-[#166534]/90 mt-0.5">
                      {selectedLead.stage === 'live'
                        ? `Live on kasaqr.in! Send the welcome & onboarding-complete message on WhatsApp to ${selectedLead.ownerName}.`
                        : 'Once setup is verified, mark the cafe Live and send their Welcome & Onboarding Complete kit on WhatsApp.'}
                    </p>
                  </div>

                  {selectedLead.stage !== 'live' && (
                    <button
                      type="button"
                      disabled={saveBusy}
                      onClick={() => void handleMarkGoLive()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      Mark Cafe Live (100%)
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={selectedWelcomeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => void handleMarkWelcomeSent()}
                    className="min-h-[40px] px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Send &ldquo;Onboarding Complete &amp; Welcome&rdquo; on WhatsApp
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(`welcome-${selectedLead.id}`, selectedWelcomeMessage)
                    }
                    className="min-h-[40px] px-3.5 rounded-xl border border-[#86EFAC] bg-white hover:bg-[#ECFDF5] text-xs font-semibold text-[#166534] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedKey === `welcome-${selectedLead.id}` ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copiedKey === `welcome-${selectedLead.id}`
                      ? 'Copied Welcome Text'
                      : 'Copy WhatsApp Message'}
                  </button>

                  {selectedLead.welcomeSentAt && (
                    <span className="text-[11px] font-medium text-[#166534]">
                      Welcome triggered:{' '}
                      {new Date(selectedLead.welcomeSentAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>
              </div>

              {/* Telecaller CRM Controls & Public Owner Status Note */}
              <div className="space-y-3.5 pt-2 border-t border-[#ECECE7]">
                <h3 className="text-sm font-semibold text-[#141413]">
                  Telecaller Pipeline &amp; Notes
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#575752] mb-1">
                      Pipeline Stage
                    </label>
                    <select
                      value={editStage}
                      onChange={(e) => setEditStage(e.target.value as OnboardingStage)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#E5E5E0] bg-white text-xs font-medium text-[#141413]"
                    >
                      {ONBOARDING_STAGES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#575752] mb-1">
                      <UserCheck className="w-3 h-3 inline mr-1 -mt-0.5" />
                      Assigned Telecaller / Ops
                    </label>
                    <input
                      type="text"
                      value={editAssignedTo}
                      onChange={(e) => setEditAssignedTo(e.target.value)}
                      placeholder="e.g. Priya / Rahul"
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#E5E5E0] bg-white text-xs text-[#141413]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-[#575752] mb-1">
                      <Calendar className="w-3 h-3 inline mr-1 -mt-0.5" />
                      Next Follow-Up Date
                    </label>
                    <input
                      type="date"
                      value={editFollowUpDate}
                      onChange={(e) => setEditFollowUpDate(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-[#E5E5E0] bg-white text-xs text-[#141413]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#575752] mb-1">
                    Public Status Note (Shown on Restaurant&apos;s Onboarding Tracker)
                  </label>
                  <input
                    type="text"
                    maxLength={320}
                    value={editPublicNote}
                    onChange={(e) => setEditPublicNote(e.target.value)}
                    placeholder="e.g. Menu received! Digitizing 45 dishes now."
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#E5E5E0] bg-white text-xs text-[#141413]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#575752] mb-1">
                    Internal Telecaller &amp; Ops Notes (Private — Super Admin Only)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={editInternalNotes}
                    onChange={(e) => setEditInternalNotes(e.target.value)}
                    placeholder="Call summary, preferred callback time, menu PDF received on WhatsApp, QR standee count..."
                    className="w-full p-3 rounded-xl border border-[#E5E5E0] bg-white text-xs text-[#141413]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    disabled={saveBusy}
                    onClick={() => void handleSaveLeadDetails()}
                    className="min-h-[40px] px-5 rounded-xl bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {saveBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    {saveBusy ? 'Saving...' : 'Save Changes'}
                  </button>

                  {confirmDeleteId === selectedLead.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#991B1B] font-medium">Delete lead?</span>
                      <button
                        type="button"
                        disabled={deleteBusy}
                        onClick={() => void handleDeleteLead(selectedLead)}
                        className="min-h-[34px] px-3 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                      >
                        {deleteBusy ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-[#E5E5E0] text-xs font-medium text-[#575752] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedLead.id)}
                      className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete Lead
                    </button>
                  )}
                </div>
              </div>
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: Add Manual / Telecaller Lead */}
      {showAddLead && (
        <div
          className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add onboarding lead"
        >
          <div className="bg-white rounded-2xl border border-[#E5E5E0] w-full max-w-lg max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ECECE7]">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#141413]">
                  Add Onboarding Lead
                </h3>
                <p className="text-xs text-[#6B6B65]">
                  Generates a private CRM entry + live tracking URL on kasaqr.in/onboarding/…
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddLead(false)}
                className="w-9 h-9 rounded-lg hover:bg-[#FAF9F7] flex items-center justify-center text-[#575752] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateManualLead} noValidate className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Restaurant / Cafe Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newRestroName}
                    onChange={(e) => setNewRestroName(e.target.value)}
                    placeholder="e.g. Brew & Bites Cafe"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    City / Locality
                  </label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    placeholder="e.g. Indiranagar, Bengaluru"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Owner / Manager Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newOwnerName}
                    onChange={(e) => setNewOwnerName(e.target.value)}
                    placeholder="Full name"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    10-Digit Mobile (6–9) *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(normalizeIndianPhoneInput(e.target.value))}
                    placeholder="9876543210"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] font-mono text-xs sm:text-sm text-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Owner Email
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="owner@cafe.in"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Lead Source
                  </label>
                  <select
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value as OnboardingLeadSource)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-white text-xs sm:text-sm text-[#141413]"
                  >
                    <option value="telecaller">Telecaller Outbound</option>
                    <option value="manual">Manual / Walk-in</option>
                    <option value="homepage_form">Homepage Form</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Service Layout
                  </label>
                  <select
                    value={newLayout}
                    onChange={(e) => setNewLayout(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-white text-xs sm:text-sm text-[#141413]"
                  >
                    <option value="Dine-In Tables + Counter">Dine-In Tables + Counter</option>
                    <option value="Street Counter Queue Only">Street Counter Queue Only</option>
                    <option value="Takeaway Desk & Pickup">Takeaway Desk &amp; Pickup</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Tables (if Dine-In)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    disabled={!newLayout.includes('Dine-In')}
                    value={newTables}
                    onChange={(e) => setNewTables(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] font-mono text-xs sm:text-sm text-[#141413] disabled:bg-[#F2F2EE]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Assigned Telecaller
                  </label>
                  <input
                    type="text"
                    value={newAssignedTo}
                    onChange={(e) => setNewAssignedTo(e.target.value)}
                    placeholder="e.g. Priya"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={newFollowUp}
                    onChange={(e) => setNewFollowUp(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Restaurant UPI ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={newUpiId}
                    onChange={(e) => setNewUpiId(e.target.value)}
                    placeholder="e.g. owner@okicici"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] font-mono text-xs sm:text-sm text-[#141413]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    UPI Payee Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={newUpiPayeeName}
                    onChange={(e) => setNewUpiPayeeName(e.target.value)}
                    placeholder="e.g. Brew & Bites Cafe"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Initial Call Notes
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Optional telecaller notes..."
                  className="w-full p-3 rounded-xl border border-[#E5E5E0] text-xs sm:text-sm text-[#141413]"
                />
              </div>

              {addError && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]">
                  {addError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddLead(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E5E5E0] text-xs font-semibold text-[#575752] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addBusy}
                  className="min-h-[40px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {addBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  {addBusy ? 'Saving...' : 'Create Lead & Tracker'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Bulk Upload Leads (Sample Excel Sheet Download + Format Verification) */}
      {showBulkUpload && (
        <div
          className="fixed inset-0 z-50 bg-[#141413]/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Bulk upload onboarding leads"
        >
          <div className="bg-white rounded-2xl border border-[#E5E5E0] w-full max-w-xl max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ECECE7]">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#141413] flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-[#166534]" />
                  Bulk Upload Leads
                </h3>
                <p className="text-xs text-[#6B6B65]">
                  Download the sample Excel sheet, fill your leads, and upload (.xlsx, .xls, or
                  .csv).
                </p>
              </div>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setShowBulkUpload(false)}
                className="w-9 h-9 rounded-lg hover:bg-[#FAF9F7] flex items-center justify-center text-[#575752] cursor-pointer"
                aria-label="Close bulk upload modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Step 1: Download Sample Excel Sheet */}
            <div className="rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[#141413]">
                  1. Download Sample Excel Sheet
                </p>
                <p className="text-[11px] text-[#575752]">
                  Required columns:{' '}
                  <span className="font-mono text-[#141413]">
                    restaurantName, city, ownerName, phone, email
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={downloadSampleLeadsExcel}
                className="min-h-[38px] px-3.5 rounded-xl bg-white border border-[#166534] text-[#166534] hover:bg-[#F0FDF4] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Sample Excel
              </button>
            </div>

            {/* Step 2: Upload & Strict Format Verification */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#141413]">
                2. Upload Filled Excel or CSV File
              </p>
              <label className="block rounded-xl border-2 border-dashed border-[#D6D6CE] hover:border-[#166534] bg-[#FAF9F7] p-5 text-center transition-colors cursor-pointer">
                <input
                  ref={bulkFileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => void handleBulkFileChange(e)}
                  className="hidden"
                />
                <Upload className="w-6 h-6 text-[#166534] mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-[#141413]">
                  {bulkParsing
                    ? 'Verifying spreadsheet format...'
                    : 'Click to select .xlsx, .xls, or .csv file'}
                </p>
                <p className="text-[11px] text-[#6B6B65] mt-0.5">
                  Strict format check runs automatically before upload (max 200 leads per file).
                </p>
              </label>
            </div>

            {/* Validation Declined State: "Try again." */}
            {bulkResult && !bulkResult.ok && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-2"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[#B91C1C]">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{bulkResult.message}</span>
                </div>
                <p className="text-xs text-[#991B1B]">
                  Upload declined because the spreadsheet does not match the required format:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-[11px] text-[#991B1B]">
                  {bulkResult.details.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Validation Passed Preview */}
            {bulkResult && bulkResult.ok && (
              <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#14532D] inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#166534]" />
                    Format verified · {bulkResult.leads.length}{' '}
                    {bulkResult.leads.length === 1 ? 'lead' : 'leads'} ready to import
                  </p>
                  <span className="font-mono text-[11px] text-[#166534] truncate max-w-[180px]">
                    {bulkResult.fileName}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-lg border border-[#BBF7D0] bg-white">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[#F0FDF4]/70 border-b border-[#DCFCE7] text-[#166534]">
                        <th className="py-1.5 px-2.5">Restaurant</th>
                        <th className="py-1.5 px-2.5">Owner</th>
                        <th className="py-1.5 px-2.5">Phone</th>
                        <th className="py-1.5 px-2.5">City</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECECE7]">
                      {bulkResult.leads.slice(0, 5).map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-2.5 font-semibold text-[#141413]">
                            {row.restaurantName}
                          </td>
                          <td className="py-1.5 px-2.5 text-[#575752]">{row.ownerName}</td>
                          <td className="py-1.5 px-2.5 font-mono text-[#141413]">{row.phone}</td>
                          <td className="py-1.5 px-2.5 text-[#575752]">{row.city || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {bulkResult.leads.length > 5 && (
                  <p className="text-[11px] text-[#166534]">
                    + {bulkResult.leads.length - 5} more verified rows ready for import.
                  </p>
                )}
              </div>
            )}

            {bulkSubmitError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
              >
                {bulkSubmitError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#ECECE7]">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setShowBulkUpload(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#E5E5E0] text-xs font-semibold text-[#575752] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={bulkBusy || !bulkResult || !bulkResult.ok}
                onClick={() => void handleConfirmBulkUpload()}
                className="min-h-[40px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {bulkBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {bulkBusy
                  ? 'Uploading Leads...'
                  : bulkResult && bulkResult.ok
                    ? `Upload ${bulkResult.leads.length} Verified Leads`
                    : 'Upload Verified Leads'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
