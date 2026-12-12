import { useCallback, useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  getRestaurantLoginUrl,
  getRestaurantPublicUrl,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  OnboardingChecklist,
  OnboardingLead,
  OnboardingLeadSource,
  OnboardingStage,
  OnboardingTracker,
  Restaurant,
} from '../types/order';
import {
  DEFAULT_ONBOARDING_CHECKLIST,
  generateTrackingCode,
} from '../utils/onboarding';
import {
  getUpiIdError,
  isValidIndianMobile,
  normalizeIndianPhoneInput,
  normalizeUpiId,
} from '../utils/validation';

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function normalizeChecklist(raw: unknown): OnboardingChecklist {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<OnboardingChecklist>;
  return {
    outletCreated: Boolean(c.outletCreated),
    menuUploaded: Boolean(c.menuUploaded),
    staffInvited: Boolean(c.staffInvited),
    testOrderVerified: Boolean(c.testOrderVerified),
    qrPackShared: Boolean(c.qrPackShared),
  };
}

function parseLeadDoc(id: string, data: Record<string, unknown>): OnboardingLead {
  return {
    id,
    trackingCode: String(data.trackingCode ?? ''),
    restaurantName: String(data.restaurantName ?? ''),
    city: String(data.city ?? ''),
    serviceLayout: String(data.serviceLayout ?? 'Cafe & Tables'),
    tables: String(data.tables ?? ''),
    ownerName: String(data.ownerName ?? ''),
    phone: String(data.phone ?? ''),
    email: String(data.email ?? ''),
    configuredAdminEmail:
      typeof data.configuredAdminEmail === 'string' ? data.configuredAdminEmail : '',
    upiId: typeof data.upiId === 'string' ? data.upiId : '',
    upiPayeeName: typeof data.upiPayeeName === 'string' ? data.upiPayeeName : '',
    source: (data.source as OnboardingLeadSource) || 'homepage_form',
    stage: (data.stage as OnboardingStage) || 'new_lead',
    assignedTo: String(data.assignedTo ?? ''),
    followUpDate: String(data.followUpDate ?? ''),
    internalNotes: String(data.internalNotes ?? ''),
    publicNote: String(data.publicNote ?? ''),
    linkedRestaurantId: String(data.linkedRestaurantId ?? ''),
    linkedRestaurantSlug: String(data.linkedRestaurantSlug ?? ''),
    checklist: normalizeChecklist(data.checklist),
    welcomeSentAt: data.welcomeSentAt ? String(data.welcomeSentAt) : undefined,
    wentLiveAt: data.wentLiveAt ? String(data.wentLiveAt) : undefined,
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

function parseTrackerDoc(trackingCode: string, data: Record<string, unknown>): OnboardingTracker {
  return {
    trackingCode,
    leadId: String(data.leadId ?? ''),
    restaurantName: String(data.restaurantName ?? ''),
    city: String(data.city ?? ''),
    serviceLayout: String(data.serviceLayout ?? 'Cafe & Tables'),
    tables: String(data.tables ?? ''),
    stage: (data.stage as OnboardingStage) || 'new_lead',
    linkedRestaurantId: String(data.linkedRestaurantId ?? ''),
    linkedRestaurantSlug: String(data.linkedRestaurantSlug ?? ''),
    liveMenuUrl: String(data.liveMenuUrl ?? ''),
    adminLoginUrl: String(data.adminLoginUrl ?? ''),
    checklist: normalizeChecklist(data.checklist),
    publicNote: String(data.publicNote ?? ''),
    wentLiveAt: data.wentLiveAt ? String(data.wentLiveAt) : undefined,
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export interface SubmitPublicLeadInput {
  restaurantName: string;
  city: string;
  serviceLayout: string;
  tables: string;
  ownerName: string;
  phone: string;
  email: string;
}

/**
 * Atomically saves an incoming homepage onboarding lead to /onboardingLeads/{leadId}
 * AND its PII-free public progress document to /onboardingTrackers/{trackingCode}.
 * Runs in parallel alongside the existing Google Apps Script webhook.
 */
export async function submitPublicOnboardingLead(
  input: SubmitPublicLeadInput
): Promise<{ leadId: string; trackingCode: string }> {
  const cleanPhone = normalizeIndianPhoneInput(input.phone);
  if (!isValidIndianMobile(cleanPhone)) {
    throw new Error('Mobile number must be 10 digits starting with 6, 7, 8, or 9.');
  }

  const restaurantName = input.restaurantName.trim().slice(0, 120);
  const ownerName = input.ownerName.trim().slice(0, 100);
  const city = input.city.trim().slice(0, 120);
  const serviceLayout = input.serviceLayout.trim().slice(0, 48) || 'Cafe & Tables';
  const tables = input.tables.trim().slice(0, 24);
  const email = input.email.trim().toLowerCase().slice(0, 160);

  const leadId = `lead-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const trackingCode = generateTrackingCode(restaurantName);

  const batch = writeBatch(db);
  const leadRef = doc(db, 'onboardingLeads', leadId);
  const trackerRef = doc(db, 'onboardingTrackers', trackingCode);

  const nowTs = serverTimestamp();

  batch.set(leadRef, {
    id: leadId,
    trackingCode,
    restaurantName,
    city,
    serviceLayout,
    tables,
    ownerName,
    phone: cleanPhone,
    email,
    source: 'homepage_form',
    stage: 'new_lead',
    assignedTo: '',
    followUpDate: '',
    internalNotes: '',
    publicNote: 'We received your request! Our onboarding team will reach out shortly to collect your menu.',
    linkedRestaurantId: '',
    linkedRestaurantSlug: '',
    checklist: { ...DEFAULT_ONBOARDING_CHECKLIST },
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  batch.set(trackerRef, {
    trackingCode,
    leadId,
    restaurantName,
    city,
    serviceLayout,
    tables,
    stage: 'new_lead',
    linkedRestaurantId: '',
    linkedRestaurantSlug: '',
    liveMenuUrl: '',
    adminLoginUrl: '',
    checklist: { ...DEFAULT_ONBOARDING_CHECKLIST },
    publicNote: 'We received your request! Our onboarding team will reach out shortly to collect your menu.',
    createdAt: nowTs,
    updatedAt: nowTs,
  });

  try {
    await batch.commit();
    return { leadId, trackingCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `onboardingLeads/${leadId}`);
  }
}

export interface CreateManualLeadInput {
  restaurantName: string;
  city: string;
  serviceLayout: string;
  tables: string;
  ownerName: string;
  phone: string;
  email: string;
  configuredAdminEmail?: string;
  upiId?: string;
  upiPayeeName?: string;
  source?: OnboardingLeadSource;
  assignedTo?: string;
  followUpDate?: string;
  internalNotes?: string;
  publicNote?: string;
}

export interface UpdateOnboardingLeadInput {
  restaurantName?: string;
  city?: string;
  serviceLayout?: string;
  tables?: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  configuredAdminEmail?: string;
  upiId?: string;
  upiPayeeName?: string;
  source?: OnboardingLeadSource;
  stage?: OnboardingStage;
  assignedTo?: string;
  followUpDate?: string;
  internalNotes?: string;
  publicNote?: string;
  linkedRestaurantId?: string;
  linkedRestaurantSlug?: string;
  checklist?: OnboardingChecklist;
  welcomeSentAt?: string;
  wentLiveAt?: string;
}

/**
 * Super Admin hook for managing /onboardingLeads and keeping /onboardingTrackers synchronized.
 */
export function useSuperAdminOnboarding(enabled: boolean) {
  const [leads, setLeads] = useState<OnboardingLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) {
      setLeads([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(
      collection(db, 'onboardingLeads'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => parseLeadDoc(d.id, d.data() as Record<string, unknown>));
        setLeads(rows);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setLoading(false);
        setError(err.message || 'Could not load onboarding leads.');
      }
    );

    return () => unsubscribe();
  }, [enabled]);

  const createManualLead = useCallback(async (input: CreateManualLeadInput): Promise<OnboardingLead> => {
    const cleanPhone = normalizeIndianPhoneInput(input.phone);
    if (!isValidIndianMobile(cleanPhone)) {
      throw new Error('Mobile number must be 10 digits starting with 6, 7, 8, or 9.');
    }

    const restaurantName = input.restaurantName.trim().slice(0, 120);
    const ownerName = input.ownerName.trim().slice(0, 100);
    if (restaurantName.length < 2) throw new Error('Please enter a valid restaurant or cafe name.');
    if (ownerName.length < 2) throw new Error('Please enter the owner or manager name.');

    const city = input.city.trim().slice(0, 120);
    const serviceLayout = input.serviceLayout.trim().slice(0, 48) || 'Cafe & Tables';
    const tables = input.tables.trim().slice(0, 24);
    const email = input.email.trim().toLowerCase().slice(0, 160);
    const configuredAdminEmail = (input.configuredAdminEmail ?? email).trim().toLowerCase().slice(0, 160);
    const upiId = input.upiId ? normalizeUpiId(input.upiId).slice(0, 160) : '';
    if (upiId) {
      const upiErr = getUpiIdError(upiId);
      if (upiErr) throw new Error(upiErr);
    }
    const upiPayeeName = (input.upiPayeeName ?? '').trim().slice(0, 100);
    const source: OnboardingLeadSource = input.source ?? 'telecaller';
    const assignedTo = (input.assignedTo ?? '').trim().slice(0, 80);
    const followUpDate = (input.followUpDate ?? '').trim().slice(0, 32);
    const internalNotes = (input.internalNotes ?? '').trim().slice(0, 2000);
    const publicNote =
      (input.publicNote ?? '').trim().slice(0, 320) ||
      'Your KasaQR onboarding has started. Track every setup milestone live here.';

    const leadId = `lead-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const trackingCode = generateTrackingCode(restaurantName);
    const nowTs = serverTimestamp();

    const batch = writeBatch(db);
    batch.set(doc(db, 'onboardingLeads', leadId), {
      id: leadId,
      trackingCode,
      restaurantName,
      city,
      serviceLayout,
      tables,
      ownerName,
      phone: cleanPhone,
      email,
      configuredAdminEmail,
      upiId,
      upiPayeeName,
      source,
      stage: 'new_lead',
      assignedTo,
      followUpDate,
      internalNotes,
      publicNote,
      linkedRestaurantId: '',
      linkedRestaurantSlug: '',
      checklist: { ...DEFAULT_ONBOARDING_CHECKLIST },
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    batch.set(doc(db, 'onboardingTrackers', trackingCode), {
      trackingCode,
      leadId,
      restaurantName,
      city,
      serviceLayout,
      tables,
      stage: 'new_lead',
      linkedRestaurantId: '',
      linkedRestaurantSlug: '',
      liveMenuUrl: '',
      adminLoginUrl: '',
      checklist: { ...DEFAULT_ONBOARDING_CHECKLIST },
      publicNote,
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `onboardingLeads/${leadId}`);
    }

    const nowIso = new Date().toISOString();
    return {
      id: leadId,
      trackingCode,
      restaurantName,
      city,
      serviceLayout,
      tables,
      ownerName,
      phone: cleanPhone,
      email,
      configuredAdminEmail,
      upiId,
      upiPayeeName,
      source,
      stage: 'new_lead',
      assignedTo,
      followUpDate,
      internalNotes,
      publicNote,
      linkedRestaurantId: '',
      linkedRestaurantSlug: '',
      checklist: { ...DEFAULT_ONBOARDING_CHECKLIST },
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }, []);

  const bulkCreateLeads = useCallback(async (items: CreateManualLeadInput[]): Promise<number> => {
    if (!items.length) return 0;
    const CHUNK_SIZE = 100; // 100 leads = 200 Firestore batch operations (well under 500 limit)
    let createdCount = 0;

    for (let start = 0; start < items.length; start += CHUNK_SIZE) {
      const chunk = items.slice(start, start + CHUNK_SIZE);
      const batch = writeBatch(db);
      const nowTs = serverTimestamp();

      chunk.forEach((input, idx) => {
        const cleanPhone = normalizeIndianPhoneInput(input.phone);
        if (!isValidIndianMobile(cleanPhone)) {
          throw new Error(`Invalid phone number in row ${start + idx + 2}.`);
        }
        const restaurantName = input.restaurantName.trim().slice(0, 120);
        const ownerName = input.ownerName.trim().slice(0, 100);
        const city = input.city.trim().slice(0, 120);
        const serviceLayout = input.serviceLayout.trim().slice(0, 48) || 'Cafe & Tables';
        const tables = input.tables.trim().slice(0, 24);
        const email = input.email.trim().toLowerCase().slice(0, 160);
        const configuredAdminEmail = (input.configuredAdminEmail ?? email)
          .trim()
          .toLowerCase()
          .slice(0, 160);
        const upiId = input.upiId ? normalizeUpiId(input.upiId).slice(0, 160) : '';
        if (upiId) {
          const upiErr = getUpiIdError(upiId);
          if (upiErr) throw new Error(upiErr);
        }
        const upiPayeeName = (input.upiPayeeName ?? '').trim().slice(0, 100);
        const source: OnboardingLeadSource = input.source ?? 'telecaller';
        const assignedTo = (input.assignedTo ?? '').trim().slice(0, 80);
        const followUpDate = (input.followUpDate ?? '').trim().slice(0, 32);
        const internalNotes = (input.internalNotes ?? '').trim().slice(0, 2000);
        const publicNote =
          (input.publicNote ?? '').trim().slice(0, 320) ||
          'Your KasaQR onboarding has started. Track every setup milestone live here.';

        const uniquePart = `${(Date.now() + idx).toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const leadId = `lead-${uniquePart}`;
        const trackingCode = generateTrackingCode(`${restaurantName}-${idx}`);

        batch.set(doc(db, 'onboardingLeads', leadId), {
          id: leadId,
          trackingCode,
          restaurantName,
          city,
          serviceLayout,
          tables,
          ownerName,
          phone: cleanPhone,
          email,
          configuredAdminEmail,
          upiId,
          upiPayeeName,
          source,
          stage: 'new_lead',
          assignedTo,
          followUpDate,
          internalNotes,
          publicNote,
          linkedRestaurantId: '',
          linkedRestaurantSlug: '',
          checklist: { ...DEFAULT_ONBOARDING_CHECKLIST },
          createdAt: nowTs,
          updatedAt: nowTs,
        });

        batch.set(doc(db, 'onboardingTrackers', trackingCode), {
          trackingCode,
          leadId,
          restaurantName,
          city,
          serviceLayout,
          tables,
          stage: 'new_lead',
          linkedRestaurantId: '',
          linkedRestaurantSlug: '',
          liveMenuUrl: '',
          adminLoginUrl: '',
          checklist: { ...DEFAULT_ONBOARDING_CHECKLIST },
          publicNote,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      });

      try {
        await batch.commit();
        createdCount += chunk.length;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'onboardingLeads/bulk');
      }
    }

    return createdCount;
  }, []);

  const updateLead = useCallback(
    async (
      currentLead: OnboardingLead,
      patch: UpdateOnboardingLeadInput,
      linkedRestaurant?: Restaurant | null
    ): Promise<void> => {
      const nextPhone =
        patch.phone !== undefined ? normalizeIndianPhoneInput(patch.phone) : currentLead.phone;
      if (!isValidIndianMobile(nextPhone)) {
        throw new Error('Mobile number must be 10 digits starting with 6, 7, 8, or 9.');
      }

      const nextStage: OnboardingStage = patch.stage ?? currentLead.stage;
      const nextChecklist: OnboardingChecklist = patch.checklist ?? currentLead.checklist;
      const nextLinkedId =
        patch.linkedRestaurantId !== undefined
          ? patch.linkedRestaurantId.trim().slice(0, 128)
          : currentLead.linkedRestaurantId;
      const nextLinkedSlug =
        patch.linkedRestaurantSlug !== undefined
          ? patch.linkedRestaurantSlug.trim().slice(0, 48)
          : currentLead.linkedRestaurantSlug;

      const nextRestaurantName = (patch.restaurantName ?? currentLead.restaurantName)
        .trim()
        .slice(0, 120);
      const nextCity = (patch.city ?? currentLead.city).trim().slice(0, 120);
      const nextServiceLayout = (patch.serviceLayout ?? currentLead.serviceLayout)
        .trim()
        .slice(0, 48);
      const nextTables = (patch.tables ?? currentLead.tables).trim().slice(0, 24);
      const nextOwnerName = (patch.ownerName ?? currentLead.ownerName).trim().slice(0, 100);
      const nextEmail = (patch.email ?? currentLead.email).trim().toLowerCase().slice(0, 160);
      const nextConfiguredAdminEmail = (
        patch.configuredAdminEmail !== undefined
          ? patch.configuredAdminEmail
          : currentLead.configuredAdminEmail ?? ''
      )
        .trim()
        .toLowerCase()
        .slice(0, 160);
      const nextUpiIdRaw =
        patch.upiId !== undefined ? patch.upiId : currentLead.upiId ?? '';
      const nextUpiId = nextUpiIdRaw ? normalizeUpiId(nextUpiIdRaw).slice(0, 160) : '';
      if (nextUpiId) {
        const upiErr = getUpiIdError(nextUpiId);
        if (upiErr) throw new Error(upiErr);
      }
      const nextUpiPayeeName = (
        patch.upiPayeeName !== undefined
          ? patch.upiPayeeName
          : currentLead.upiPayeeName ?? ''
      )
        .trim()
        .slice(0, 100);
      const nextSource = patch.source ?? currentLead.source;
      const nextAssignedTo = (patch.assignedTo ?? currentLead.assignedTo).trim().slice(0, 80);
      const nextFollowUpDate = (patch.followUpDate ?? currentLead.followUpDate).trim().slice(0, 32);
      const nextInternalNotes = (patch.internalNotes ?? currentLead.internalNotes)
        .trim()
        .slice(0, 2000);
      const nextPublicNote = (patch.publicNote ?? currentLead.publicNote).trim().slice(0, 320);

      const nextWentLiveAt =
        patch.wentLiveAt !== undefined
          ? patch.wentLiveAt
          : nextStage === 'live' && !currentLead.wentLiveAt
            ? new Date().toISOString()
            : currentLead.wentLiveAt;
      const nextWelcomeSentAt =
        patch.welcomeSentAt !== undefined ? patch.welcomeSentAt : currentLead.welcomeSentAt;

      const liveMenuUrl = linkedRestaurant
        ? getRestaurantPublicUrl(
            linkedRestaurant.customUrl,
            linkedRestaurant.id,
            linkedRestaurant.username
          )
        : nextLinkedSlug || nextLinkedId
          ? getRestaurantPublicUrl(undefined, nextLinkedId || nextLinkedSlug, nextLinkedSlug)
          : '';
      const adminLoginUrl = linkedRestaurant
        ? getRestaurantLoginUrl(
            linkedRestaurant.customUrl,
            linkedRestaurant.id,
            linkedRestaurant.username
          )
        : nextLinkedSlug || nextLinkedId
          ? getRestaurantLoginUrl(undefined, nextLinkedId || nextLinkedSlug, nextLinkedSlug)
          : '';

      const nowTs = serverTimestamp();
      const batch = writeBatch(db);

      const leadUpdate: Record<string, unknown> = {
        restaurantName: nextRestaurantName,
        city: nextCity,
        serviceLayout: nextServiceLayout,
        tables: nextTables,
        ownerName: nextOwnerName,
        phone: nextPhone,
        email: nextEmail,
        configuredAdminEmail: nextConfiguredAdminEmail,
        upiId: nextUpiId,
        upiPayeeName: nextUpiPayeeName,
        source: nextSource,
        stage: nextStage,
        assignedTo: nextAssignedTo,
        followUpDate: nextFollowUpDate,
        internalNotes: nextInternalNotes,
        publicNote: nextPublicNote,
        linkedRestaurantId: nextLinkedId,
        linkedRestaurantSlug: nextLinkedSlug,
        checklist: nextChecklist,
        updatedAt: nowTs,
      };
      if (nextWelcomeSentAt) leadUpdate.welcomeSentAt = nextWelcomeSentAt;
      if (nextWentLiveAt) leadUpdate.wentLiveAt = nextWentLiveAt;

      batch.update(doc(db, 'onboardingLeads', currentLead.id), leadUpdate);

      const trackerUpdate: Record<string, unknown> = {
        restaurantName: nextRestaurantName,
        city: nextCity,
        serviceLayout: nextServiceLayout,
        tables: nextTables,
        stage: nextStage,
        linkedRestaurantId: nextLinkedId,
        linkedRestaurantSlug: nextLinkedSlug,
        liveMenuUrl,
        adminLoginUrl,
        checklist: nextChecklist,
        publicNote: nextPublicNote,
        updatedAt: nowTs,
      };
      if (nextWentLiveAt) trackerUpdate.wentLiveAt = nextWentLiveAt;

      batch.update(doc(db, 'onboardingTrackers', currentLead.trackingCode), trackerUpdate);

      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `onboardingLeads/${currentLead.id}`);
      }
    },
    []
  );

  const deleteLead = useCallback(async (lead: OnboardingLead): Promise<void> => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'onboardingLeads', lead.id));
    batch.delete(doc(db, 'onboardingTrackers', lead.trackingCode));
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `onboardingLeads/${lead.id}`);
    }
  }, []);

  return {
    leads,
    loading,
    error,
    createManualLead,
    bulkCreateLeads,
    updateLead,
    deleteLead,
  };
}

/**
 * Public PII-free live onboarding tracker listener for https://kasaqr.in/onboarding/{trackingCode}.
 */
export function usePublicOnboardingTracker(trackingCode: string | null) {
  const [tracker, setTracker] = useState<OnboardingTracker | null>(null);
  const [loading, setLoading] = useState(Boolean(trackingCode));
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    const cleanCode = (trackingCode ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '');
    if (!cleanCode) {
      setTracker(null);
      setLoading(false);
      setNotFound(false);
      return;
    }

    setLoading(true);
    setNotFound(false);

    const ref = doc(db, 'onboardingTrackers', cleanCode);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        if (!snap.exists()) {
          setTracker(null);
          setNotFound(true);
          setLoading(false);
          return;
        }
        setTracker(parseTrackerDoc(snap.id, snap.data() as Record<string, unknown>));
        setNotFound(false);
        setLoading(false);
      },
      () => {
        setTracker(null);
        setNotFound(true);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [trackingCode]);

  return { tracker, loading, notFound };
}

/**
 * Outlet-scoped onboarding tracker listener for Restaurant Admin banner (shows progress until live).
 */
export function useRestaurantOnboardingTracker(restaurantId: string | null, enabled: boolean) {
  const [tracker, setTracker] = useState<OnboardingTracker | null>(null);

  useEffect(() => {
    if (!enabled || !restaurantId) {
      setTracker(null);
      return;
    }

    const q = query(
      collection(db, 'onboardingTrackers'),
      where('linkedRestaurantId', '==', restaurantId),
      limit(1)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setTracker(null);
          return;
        }
        const first = snap.docs[0];
        setTracker(parseTrackerDoc(first.id, first.data() as Record<string, unknown>));
      },
      () => {
        setTracker(null);
      }
    );

    return () => unsubscribe();
  }, [restaurantId, enabled]);

  return tracker;
}
