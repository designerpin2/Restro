import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { auth } from '../firebase';
import type { AddDishInput } from '../hooks/useLiveOrders';
import type { PlateSizePricing, SpiceLevel } from '../types/order';
import { STANDARD_MENU_CATEGORIES } from './CategorySelectField';

interface ScannedDishDraft {
  tempId: string;
  selected: boolean;
  name: string;
  category: string;
  description: string;
  price: number;
  quarterPrice: string;
  halfPrice: string;
  fullPrice: string;
  isVeg: boolean;
  spiceLevel?: SpiceLevel;
  prepMinutes: number;
}

interface PreparedScanImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
}

interface MenuPamphletScannerProps {
  restaurantName: string;
  existingCategories?: string[];
  onImportDishes: (items: AddDishInput[]) => Promise<{ addedCount: number }>;
  tone?: 'light' | 'dark';
}

const MAX_SCAN_DIMENSION = 1800;
const MAX_SAFE_BASE64_CHARS = 2_600_000; // Stays comfortably under Vercel's 4.5 MB serverless limit

async function prepareImageForScan(file: File): Promise<PreparedScanImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl.startsWith('data:image/')) {
        reject(new Error('Please select a valid photo of your menu (JPG, PNG, WebP, or HEIC).'));
        return;
      }

      const img = new Image();
      img.onerror = () => {
        // Fallback: if browser cannot render to canvas (rare format), send original if small enough
        if (dataUrl.length <= MAX_SAFE_BASE64_CHARS) {
          resolve({
            base64: dataUrl,
            mimeType: file.type || 'image/jpeg',
            previewUrl: dataUrl,
          });
          return;
        }
        reject(new Error('Could not decode this photo format. Please try a JPG or PNG menu image.'));
      };
      img.onload = () => {
        const naturalW = img.naturalWidth || img.width || 1;
        const naturalH = img.naturalHeight || img.height || 1;
        const maxSide = Math.max(naturalW, naturalH);

        const encodeAt = (maxDim: number, quality: number): string | null => {
          const scale = Math.min(1, maxDim / maxSide);
          const targetW = Math.max(1, Math.round(naturalW * scale));
          const targetH = Math.max(1, Math.round(naturalH * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          // Fill white background so transparent PNG menus never turn black on JPEG export
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          return canvas.toDataURL('image/jpeg', quality);
        };

        // Step down only if needed so mobile 12MP photos stay sharp yet safe under serverless limits
        const attempts: [number, number][] = [
          [MAX_SCAN_DIMENSION, 0.86],
          [1500, 0.78],
          [1280, 0.7],
          [1024, 0.62],
        ];

        let encoded: string | null = null;
        for (const [dim, q] of attempts) {
          const candidate = encodeAt(dim, q);
          if (!candidate) break;
          encoded = candidate;
          if (candidate.length <= MAX_SAFE_BASE64_CHARS) {
            break;
          }
        }

        if (!encoded) {
          resolve({
            base64: dataUrl,
            mimeType: file.type || 'image/jpeg',
            previewUrl: dataUrl,
          });
          return;
        }

        resolve({
          base64: encoded,
          mimeType: 'image/jpeg',
          previewUrl: encoded,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const MenuPamphletScanner: React.FC<MenuPamphletScannerProps> = ({
  restaurantName,
  existingCategories = [],
  onImportDishes,
  tone = 'light',
}) => {
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [lastPreparedImage, setLastPreparedImage] = useState<PreparedScanImage | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<ScannedDishDraft[]>([]);

  const isDark = tone === 'dark';

  const categoryOptions = Array.from(
    new Set([...existingCategories, ...STANDARD_MENU_CATEGORIES, ...drafts.map((d) => d.category)])
  ).filter(Boolean);

  const runScanWithImage = async (prepared: PreparedScanImage) => {
    setScanError(null);
    setImportSuccess(null);
    setIsScanning(true);

    try {
      let idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        throw new Error('Please sign in as a verified Restaurant Admin or Super Admin to scan menus.');
      }

      const sendRequest = async (token: string) =>
        fetch('/api/scan-menu', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            imageBase64: prepared.base64,
            mimeType: prepared.mimeType,
            restaurantName,
          }),
        });

      let resp = await sendRequest(idToken);

      // If Firebase ID token just expired, refresh once and retry transparently
      if (resp.status === 401 && auth.currentUser) {
        try {
          idToken = await auth.currentUser.getIdToken(true);
          resp = await sendRequest(idToken);
        } catch {
          // Keep original 401 response
        }
      }

      const rawText = await resp.text();
      let data: {
        items?: {
          name: string;
          category: string;
          description: string;
          price: number;
          plateSizes?: PlateSizePricing;
          isVeg: boolean;
          spiceLevel?: SpiceLevel;
          prepMinutes: number;
        }[];
        error?: string;
      } = {};

      try {
        data = JSON.parse(rawText) as typeof data;
      } catch {
        data = {};
      }

      if (!resp.ok || !Array.isArray(data.items)) {
        if (data.error) {
          throw new Error(data.error);
        }
        if (resp.status === 413) {
          throw new Error('Menu photo was too large for upload. Please crop closer to the menu and try again.');
        }
        if (resp.status === 401 || resp.status === 403) {
          throw new Error('Your admin session expired. Please sign out and sign in again to scan menus.');
        }
        if (resp.status === 429) {
          throw new Error('AI scanner rate limit reached temporarily. Please wait a few seconds and tap Retry Scan.');
        }
        if (resp.status === 503 || resp.status === 504) {
          throw new Error('The AI menu scanner is temporarily busy or timed out. Please tap Retry Scan.');
        }
        throw new Error(
          `Menu scan request failed (HTTP ${resp.status}). Please tap Retry Scan or try again in a moment.`
        );
      }

      const mapped: ScannedDishDraft[] = data.items.map((item, idx) => ({
        tempId: `scan-${Date.now()}-${idx}`,
        selected: true,
        name: item.name,
        category: item.category || 'Specials',
        description: item.description || 'Freshly prepared to order in our hygienic kitchen.',
        price: Math.max(0, Math.round(Number(item.price) || 0)),
        quarterPrice: item.plateSizes?.quarter ? String(item.plateSizes.quarter) : '',
        halfPrice: item.plateSizes?.half ? String(item.plateSizes.half) : '',
        fullPrice: item.plateSizes?.full ? String(item.plateSizes.full) : '',
        isVeg: Boolean(item.isVeg),
        spiceLevel: item.spiceLevel,
        prepMinutes: item.prepMinutes || 10,
      }));

      setDrafts(mapped);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Menu scan failed. Please tap Retry Scan.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError(null);
    setImportSuccess(null);
    setIsScanning(true);

    try {
      const prepared = await prepareImageForScan(file);
      setPreviewUrl(prepared.previewUrl);
      setLastPreparedImage(prepared);
      await runScanWithImage(prepared);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Could not prepare this menu photo. Please try another image.'
      );
      setIsScanning(false);
    }
  };

  const updateDraft = (tempId: string, patch: Partial<ScannedDishDraft>) => {
    setDrafts((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row))
    );
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((row) => row.tempId !== tempId));
  };

  const selectedDrafts = drafts.filter(
    (d) => d.selected && d.name.trim() && d.price > 0
  );
  const missingPriceCount = drafts.filter(
    (d) => d.selected && d.name.trim() && d.price <= 0
  ).length;

  const handleBulkImport = async () => {
    if (selectedDrafts.length === 0) return;
    setScanError(null);
    setImportSuccess(null);
    setIsImporting(true);

    try {
      const payload: AddDishInput[] = selectedDrafts.map((d) => {
        const plateSizes: PlateSizePricing = {};
        const q = Number(d.quarterPrice);
        const h = Number(d.halfPrice);
        const f = Number(d.fullPrice);
        if (Number.isFinite(q) && q > 0) plateSizes.quarter = Math.round(q);
        if (Number.isFinite(h) && h > 0) plateSizes.half = Math.round(h);
        if (Number.isFinite(f) && f > 0) plateSizes.full = Math.round(f);

        return {
          name: d.name.trim(),
          category: d.category.trim() || 'Specials',
          description:
            d.description.trim() || 'Freshly prepared to order in our hygienic kitchen.',
          price: Math.max(1, Math.round(Number(d.price) || 0)),
          costPrice: Math.max(1, Math.round((Number(d.price) || 0) * 0.42)),
          prepMinutes: Math.max(3, Math.min(45, Math.round(d.prepMinutes || 10))),
          spiceLevel: d.spiceLevel,
          plateSizes: Object.keys(plateSizes).length > 0 ? plateSizes : undefined,
          isVeg: d.isVeg,
          image: '/assets/dishes/special.jpg',
          includeDesiGheeOption: false,
        };
      });

      const res = await onImportDishes(payload);
      setImportSuccess(
        `Added ${res.addedCount} ${res.addedCount === 1 ? 'dish' : 'dishes'} to ${restaurantName}'s live menu! You can customize photos, prices, or plate sizes anytime below.`
      );
      setDrafts([]);
      setPreviewUrl(null);
      setLastPreparedImage(null);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Failed to import scanned dishes.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 ${
        isDark
          ? 'border-amber-500/30 bg-gradient-to-br from-stone-900 via-stone-900 to-amber-950/20'
          : 'border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-amber-50/40'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <p
            className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${
              isDark ? 'text-amber-400' : 'text-emerald-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Smart Menu Pamphlet Scanner
          </p>
          <h3
            className={`mt-1 text-base sm:text-lg font-bold ${
              isDark ? 'text-white' : 'text-stone-900'
            }`}
          >
            Snap or Upload Printed Menu — Add All Dishes in One Go
          </h3>
          <p
            className={`mt-1 text-xs leading-relaxed ${
              isDark ? 'text-stone-400' : 'text-stone-600'
            }`}
          >
            Take a photo of your printed rate card or pamphlet for{' '}
            <strong className={isDark ? 'text-stone-200' : 'text-stone-900'}>
              {restaurantName}
            </strong>
            . Every dish, category, Veg/Non-Veg tag, and Half/Full price is extracted automatically — review and publish in one click, then edit individual items anytime.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            disabled={isScanning || isImporting}
            onClick={() => cameraInputRef.current?.click()}
            className={`min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer ${
              isDark
                ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                : 'bg-emerald-800 text-white hover:bg-emerald-900'
            }`}
          >
            {isScanning ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            {isScanning ? 'Reading Menu...' : 'Take Photo of Menu'}
          </button>

          <button
            type="button"
            disabled={isScanning || isImporting}
            onClick={() => uploadInputRef.current?.click()}
            className={`min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition disabled:opacity-50 cursor-pointer ${
              isDark
                ? 'border-stone-700 bg-stone-800 text-stone-100 hover:bg-stone-700'
                : 'border-stone-300 bg-white text-stone-800 hover:bg-stone-50'
            }`}
          >
            <Upload className="h-4 w-4" />
            Upload Pamphlet Image
          </button>

          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      {isScanning && (
        <div
          className={`mt-4 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
            isDark
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          <ScanLine className="h-5 w-5 shrink-0 animate-pulse" />
          <div>
            <p className="font-semibold">Scanning your menu pamphlet...</p>
            <p className="text-xs opacity-80">
              Detecting dish names, sections, prices, plate sizes, and Veg/Non-Veg items.
            </p>
          </div>
        </div>
      )}

      {scanError && (
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{scanError}</span>
          </div>
          {lastPreparedImage && !isScanning && (
            <button
              type="button"
              onClick={() => void runScanWithImage(lastPreparedImage)}
              className="min-h-[36px] shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-700 hover:bg-red-800 px-3 py-1.5 text-xs font-semibold text-white transition cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry Scan
            </button>
          )}
        </div>
      )}

      {importSuccess && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{importSuccess}</span>
        </div>
      )}

      {drafts.length > 0 && (
        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/30 pt-4">
            <div className="flex items-center gap-3">
              {previewUrl && (
                <img
                  src={previewUrl}
                  alt="Scanned menu pamphlet"
                  className="h-14 w-14 rounded-xl border border-stone-300/40 object-cover"
                />
              )}
              <div>
                <p
                  className={`text-sm font-bold ${
                    isDark ? 'text-white' : 'text-stone-900'
                  }`}
                >
                  Found {drafts.length} Dishes · {selectedDrafts.length} Ready to Add
                </p>
                <p
                  className={`text-xs ${
                    isDark ? 'text-stone-400' : 'text-stone-500'
                  }`}
                >
                  {missingPriceCount > 0
                    ? `${missingPriceCount} item(s) had unclear prices — fill in their ₹ price below to include them.`
                    : 'Review or tweak any name, category, Veg/Non-Veg flag, or price before adding.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  setDrafts([]);
                  setPreviewUrl(null);
                  setLastPreparedImage(null);
                }}
                className={`min-h-[42px] rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  isDark
                    ? 'border-stone-700 text-stone-300 hover:bg-stone-800'
                    : 'border-stone-300 text-stone-600 hover:bg-stone-100'
                }`}
              >
                Discard
              </button>
              <button
                type="button"
                disabled={isImporting || selectedDrafts.length === 0}
                onClick={handleBulkImport}
                className={`min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-sm transition disabled:opacity-50 cursor-pointer ${
                  isDark
                    ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                    : 'bg-emerald-800 text-white hover:bg-emerald-900'
                }`}
              >
                {isImporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                {isImporting
                  ? 'Adding to Menu...'
                  : `Add All ${selectedDrafts.length} Dishes to Live Menu`}
              </button>
            </div>
          </div>

          <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
            {drafts.map((row) => (
              <div
                key={row.tempId}
                className={`grid grid-cols-1 gap-2 rounded-xl border p-3 sm:grid-cols-12 sm:items-center ${
                  row.selected
                    ? row.price <= 0
                      ? isDark
                        ? 'border-amber-500/60 bg-amber-950/20'
                        : 'border-amber-300 bg-amber-50/50'
                      : isDark
                        ? 'border-stone-700 bg-stone-950/90'
                        : 'border-stone-200 bg-white'
                    : isDark
                      ? 'border-stone-800 bg-stone-950/40 opacity-50'
                      : 'border-stone-200/60 bg-stone-50 opacity-50'
                }`}
              >
                <div className="flex items-center gap-2 sm:col-span-4">
                  <input
                    type="checkbox"
                    checked={row.selected}
                    onChange={(e) =>
                      updateDraft(row.tempId, { selected: e.target.checked })
                    }
                    className="h-4 w-4 shrink-0 rounded accent-emerald-700"
                  />
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) =>
                      updateDraft(row.tempId, { name: e.target.value })
                    }
                    className={`w-full min-h-[38px] rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${
                      isDark
                        ? 'border-stone-700 bg-stone-900 text-white'
                        : 'border-stone-200 bg-stone-50 text-stone-900'
                    }`}
                  />
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={row.category}
                    onChange={(e) =>
                      updateDraft(row.tempId, { category: e.target.value })
                    }
                    className={`w-full min-h-[38px] rounded-lg border px-2 py-1.5 text-xs outline-none ${
                      isDark
                        ? 'border-stone-700 bg-stone-900 text-stone-200'
                        : 'border-stone-200 bg-stone-50 text-stone-800'
                    }`}
                  >
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 sm:contents">
                  <div className="flex items-center gap-1.5 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => updateDraft(row.tempId, { isVeg: !row.isVeg })}
                      className={`min-h-[36px] inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer ${
                        row.isVeg
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700'
                          : 'border-red-500/40 bg-red-500/10 text-red-700'
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${
                          row.isVeg ? 'bg-emerald-600' : 'bg-red-600'
                        }`}
                      />
                      {row.isVeg ? 'Veg' : 'Non-Veg'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 sm:col-span-2">
                    <span
                      className={`text-xs font-semibold ${
                        isDark ? 'text-stone-400' : 'text-stone-500'
                      }`}
                    >
                      ₹
                    </span>
                    <input
                      type="number"
                      min={0}
                      placeholder="Price"
                      value={row.price || ''}
                      onChange={(e) =>
                        updateDraft(row.tempId, {
                          price: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={`w-20 min-h-[36px] rounded-lg border px-2 py-1.5 text-xs font-bold outline-none ${
                        row.price <= 0
                          ? 'border-amber-500 bg-amber-50 text-amber-950'
                          : isDark
                            ? 'border-stone-700 bg-stone-900 text-white'
                            : 'border-stone-200 bg-stone-50 text-stone-900'
                      }`}
                    />
                    {(row.halfPrice || row.fullPrice || row.quarterPrice) && (
                      <span
                        className={`text-[10px] font-medium ${
                          isDark ? 'text-amber-300' : 'text-emerald-700'
                        }`}
                        title={`Q:${row.quarterPrice || '-'} H:${row.halfPrice || '-'} F:${row.fullPrice || '-'}`}
                      >
                        Sizes
                      </span>
                    )}
                  </div>

                  <div className="flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => removeDraft(row.tempId)}
                      title="Remove from import"
                      className={`min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg p-1.5 transition cursor-pointer ${
                        isDark
                          ? 'text-stone-500 hover:bg-stone-800 hover:text-red-400'
                          : 'text-stone-400 hover:bg-red-50 hover:text-red-600'
                      }`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
