import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { compressImageFileToLimit } from '../utils/promoBannerCanvas';
import type { DailySpecialBanner, SpecialBannerType } from '../types/order';

export interface SaveSpecialBannerInput {
  type: SpecialBannerType;
  badge: string;
  title: string;
  subtitle: string;
  price?: number | null;
  originalPrice?: number | null;
  ctaLabel?: string;
  promoTag?: string;
  linkedDishId?: string;
  linkedDishIds?: string[];
  image: string;
  isActive: boolean;
  sortOrder?: number;
}

const mediaDataUrlCache = new Map<string, string>();

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.trim()) return val;
  if (val && typeof val === 'object' && 'seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read banner image file.'));
    };
    reader.onerror = () => reject(new Error('Could not read banner image file.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeBannerImageRef(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.startsWith('dishMedia:')) return s.slice(0, 128);
  if (s.startsWith('/assets/') || s.startsWith('/src/assets/')) return s.slice(0, 480);
  if (s.startsWith('https://')) return s.slice(0, 480);
  return '';
}

function sanitizeLinkedDishIds(rawIds: unknown, legacySingle?: unknown): string[] {
  const unique = new Set<string>();
  if (Array.isArray(rawIds)) {
    rawIds.forEach((id) => {
      const cleaned = String(id ?? '').trim().slice(0, 128);
      if (cleaned) unique.add(cleaned);
    });
  }
  if (unique.size === 0 && typeof legacySingle === 'string' && legacySingle.trim()) {
    unique.add(legacySingle.trim().slice(0, 128));
  }
  return Array.from(unique).slice(0, 12);
}

function normalizeBannerDoc(
  docId: string,
  restaurantId: string,
  raw: Record<string, unknown>
): DailySpecialBanner {
  const rawType = String(raw.type ?? 'daily_special');
  const type: SpecialBannerType =
    rawType === 'chef_recommendation' ||
    rawType === 'combo_offer' ||
    rawType === 'seasonal'
      ? rawType
      : 'daily_special';

  const linkedDishIds = sanitizeLinkedDishIds(raw.linkedDishIds, raw.linkedDishId);

  return {
    id: String(raw.id ?? docId),
    restaurantId: String(raw.restaurantId ?? restaurantId),
    type,
    badge: String(raw.badge ?? "Today's Special").slice(0, 40),
    title: String(raw.title ?? 'Daily Special').slice(0, 90),
    subtitle: String(raw.subtitle ?? '').slice(0, 180),
    price: typeof raw.price === 'number' && raw.price >= 0 ? raw.price : undefined,
    originalPrice:
      typeof raw.originalPrice === 'number' && raw.originalPrice >= 0
        ? raw.originalPrice
        : undefined,
    ctaLabel: typeof raw.ctaLabel === 'string' && raw.ctaLabel.trim() ? raw.ctaLabel.trim() : undefined,
    promoTag:
      typeof raw.promoTag === 'string' && raw.promoTag.trim()
        ? raw.promoTag.trim().slice(0, 24)
        : undefined,
    linkedDishId: linkedDishIds[0],
    linkedDishIds,
    image: sanitizeBannerImageRef(raw.image),
    isActive: raw.isActive !== false,
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : 0,
    createdAt: toIso(raw.createdAt),
    updatedAt: toIso(raw.updatedAt),
  };
}

export function useDailySpecials(
  restaurantId: string | null | undefined,
  options?: { includeInactive?: boolean }
) {
  const includeInactive = options?.includeInactive === true;
  const [rawSpecials, setRawSpecials] = useState<DailySpecialBanner[]>([]);
  const [resolvedMedia, setResolvedMedia] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!restaurantId) {
      setRawSpecials([]);
      return;
    }

    setLoading(true);
    const specialsRef = collection(db, 'restaurants', restaurantId, 'specials');
    const q = includeInactive
      ? query(specialsRef, where('restaurantId', '==', restaurantId))
      : query(
          specialsRef,
          where('restaurantId', '==', restaurantId),
          where('isActive', '==', true)
        );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs
          .map((d) =>
            normalizeBannerDoc(d.id, restaurantId, d.data() as Record<string, unknown>)
          )
          .sort((a, b) => {
            if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
            return b.updatedAt.localeCompare(a.updatedAt);
          });
        setRawSpecials(items);
        setLoading(false);
      },
      (error) => {
        console.warn('Could not listen to daily specials:', error);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [restaurantId, includeInactive]);

  // Hydrate dishMedia:<mediaId> references into previewable dataUrls
  useEffect(() => {
    if (!restaurantId || rawSpecials.length === 0) return;

    const needed = rawSpecials
      .map((s) => s.image)
      .filter((img) => img.startsWith('dishMedia:'))
      .filter((img) => !mediaDataUrlCache.has(`${restaurantId}:${img}`));

    if (needed.length === 0) {
      // Sync cached values if any aren't in local state yet
      const updates: Record<string, string> = {};
      rawSpecials.forEach((s) => {
        if (s.image.startsWith('dishMedia:')) {
          const cached = mediaDataUrlCache.get(`${restaurantId}:${s.image}`);
          if (cached) updates[s.image] = cached;
        }
      });
      if (Object.keys(updates).length > 0) {
        setResolvedMedia((prev) => ({ ...prev, ...updates }));
      }
      return;
    }

    let cancelled = false;
    void Promise.all(
      needed.map(async (imageRef) => {
        const mediaId = imageRef.slice('dishMedia:'.length);
        if (!mediaId) return;
        try {
          const snap = await getDoc(doc(db, 'restaurants', restaurantId, 'dishMedia', mediaId));
          if (snap.exists()) {
            const dataUrl = String((snap.data() as { dataUrl?: string }).dataUrl ?? '');
            if (dataUrl.startsWith('data:image/')) {
              mediaDataUrlCache.set(`${restaurantId}:${imageRef}`, dataUrl);
              if (!cancelled) {
                setResolvedMedia((prev) => ({ ...prev, [imageRef]: dataUrl }));
              }
            }
          }
        } catch {
          // Ignore single broken media ref
        }
      })
    );

    return () => {
      cancelled = true;
    };
  }, [restaurantId, rawSpecials]);

  const specials = useMemo(() => {
    return rawSpecials.map((item) => {
      if (item.image.startsWith('dishMedia:')) {
        const cacheKey = `${restaurantId ?? ''}:${item.image}`;
        const hydrated = resolvedMedia[item.image] ?? mediaDataUrlCache.get(cacheKey);
        return {
          ...item,
          image: hydrated || item.image,
        };
      }
      return item;
    });
  }, [rawSpecials, resolvedMedia, restaurantId]);

  const rawById = useMemo(() => {
    const map = new Map<string, DailySpecialBanner>();
    rawSpecials.forEach((s) => map.set(s.id, s));
    return map;
  }, [rawSpecials]);

  const uploadBannerImage = useCallback(
    async (
      targetRestaurantId: string,
      file: File
    ): Promise<{ imageRef: string; previewDataUrl: string }> => {
      const compressed = await compressImageFileToLimit(file, 460 * 1024, 1280);
      const dataUrl = await readFileAsDataUrl(compressed);
      const mimeType =
        compressed.type === 'image/png' ||
        compressed.type === 'image/webp' ||
        compressed.type === 'image/gif'
          ? compressed.type
          : 'image/jpeg';

      const mediaId = `promo-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const mediaPath = `restaurants/${targetRestaurantId}/dishMedia/${mediaId}`;

      try {
        await setDoc(doc(db, 'restaurants', targetRestaurantId, 'dishMedia', mediaId), {
          id: mediaId,
          restaurantId: targetRestaurantId,
          dataUrl,
          mimeType,
          sizeBytes: compressed.size,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, mediaPath);
      }

      const imageRef = `dishMedia:${mediaId}`;
      mediaDataUrlCache.set(`${targetRestaurantId}:${imageRef}`, dataUrl);
      setResolvedMedia((prev) => ({ ...prev, [imageRef]: dataUrl }));
      return { imageRef, previewDataUrl: dataUrl };
    },
    []
  );

  const createSpecial = useCallback(
    async (targetRestaurantId: string, input: SaveSpecialBannerInput): Promise<string> => {
      const specialId = `sp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const docPath = `restaurants/${targetRestaurantId}/specials/${specialId}`;

      const payload: Record<string, unknown> = {
        id: specialId,
        restaurantId: targetRestaurantId,
        type: input.type,
        badge: input.badge.trim().slice(0, 40) || "Today's Special",
        title: input.title.trim().slice(0, 90),
        subtitle: input.subtitle.trim().slice(0, 180),
        image: sanitizeBannerImageRef(input.image),
        isActive: input.isActive,
        sortOrder:
          typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
            ? Math.max(0, Math.min(1000, Math.round(input.sortOrder)))
            : rawSpecials.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (typeof input.price === 'number' && Number.isFinite(input.price) && input.price > 0) {
        payload.price = Math.round(input.price * 100) / 100;
      }
      if (
        typeof input.originalPrice === 'number' &&
        Number.isFinite(input.originalPrice) &&
        input.originalPrice > 0
      ) {
        payload.originalPrice = Math.round(input.originalPrice * 100) / 100;
      }
      if (input.ctaLabel?.trim()) {
        payload.ctaLabel = input.ctaLabel.trim().slice(0, 36);
      }
      if (input.promoTag?.trim()) {
        payload.promoTag = input.promoTag.trim().slice(0, 24);
      }
      const cleanLinkedIds = sanitizeLinkedDishIds(input.linkedDishIds, input.linkedDishId);
      if (cleanLinkedIds.length > 0) {
        payload.linkedDishIds = cleanLinkedIds;
        payload.linkedDishId = cleanLinkedIds[0];
      }

      try {
        await setDoc(doc(db, 'restaurants', targetRestaurantId, 'specials', specialId), payload);
        return specialId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }
    },
    [rawSpecials.length]
  );

  const updateSpecial = useCallback(
    async (
      targetRestaurantId: string,
      specialId: string,
      input: Partial<SaveSpecialBannerInput>
    ): Promise<void> => {
      const docPath = `restaurants/${targetRestaurantId}/specials/${specialId}`;
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (input.type !== undefined) patch.type = input.type;
      if (input.badge !== undefined) {
        patch.badge = input.badge.trim().slice(0, 40) || "Today's Special";
      }
      if (input.title !== undefined) patch.title = input.title.trim().slice(0, 90);
      if (input.subtitle !== undefined) patch.subtitle = input.subtitle.trim().slice(0, 180);
      if (input.image !== undefined) patch.image = sanitizeBannerImageRef(input.image);
      if (input.isActive !== undefined) patch.isActive = Boolean(input.isActive);
      if (input.sortOrder !== undefined) {
        patch.sortOrder = Math.max(0, Math.min(1000, Math.round(input.sortOrder)));
      }

      if (input.price !== undefined) {
        patch.price =
          typeof input.price === 'number' && Number.isFinite(input.price) && input.price > 0
            ? Math.round(input.price * 100) / 100
            : deleteField();
      }
      if (input.originalPrice !== undefined) {
        patch.originalPrice =
          typeof input.originalPrice === 'number' &&
          Number.isFinite(input.originalPrice) &&
          input.originalPrice > 0
            ? Math.round(input.originalPrice * 100) / 100
            : deleteField();
      }
      if (input.ctaLabel !== undefined) {
        patch.ctaLabel = input.ctaLabel.trim()
          ? input.ctaLabel.trim().slice(0, 36)
          : deleteField();
      }
      if (input.promoTag !== undefined) {
        patch.promoTag = input.promoTag.trim()
          ? input.promoTag.trim().slice(0, 24)
          : deleteField();
      }
      if (input.linkedDishIds !== undefined || input.linkedDishId !== undefined) {
        const cleanLinkedIds = sanitizeLinkedDishIds(input.linkedDishIds, input.linkedDishId);
        if (cleanLinkedIds.length > 0) {
          patch.linkedDishIds = cleanLinkedIds;
          patch.linkedDishId = cleanLinkedIds[0];
        } else {
          patch.linkedDishIds = deleteField();
          patch.linkedDishId = deleteField();
        }
      }

      try {
        await updateDoc(doc(db, 'restaurants', targetRestaurantId, 'specials', specialId), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    },
    []
  );

  const deleteSpecial = useCallback(
    async (targetRestaurantId: string, specialId: string): Promise<void> => {
      const docPath = `restaurants/${targetRestaurantId}/specials/${specialId}`;
      try {
        await deleteDoc(doc(db, 'restaurants', targetRestaurantId, 'specials', specialId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    },
    []
  );

  return {
    specials,
    rawSpecials,
    rawById,
    loading,
    uploadBannerImage,
    createSpecial,
    updateSpecial,
    deleteSpecial,
  };
}
