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
import { db, handleFirestoreError, OperationType, sanitizeStorySlug } from '../firebase';
import { compressImageFileToLimit } from '../utils/promoBannerCanvas';
import type { StoryArticle, StoryStatus } from '../types/order';

export interface SaveStoryInput {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  authorName: string;
  coverImage: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string[];
  readTimeMinutes?: number;
  status: StoryStatus;
}

const storyMediaCache = new Map<string, string>();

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
      else reject(new Error('Could not read story cover image.'));
    };
    reader.onerror = () => reject(new Error('Could not read story cover image.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeCoverImageRef(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  if (s.startsWith('storyMedia:')) return s.slice(0, 128);
  if (s.startsWith('/assets/') || s.startsWith('/src/assets/')) return s.slice(0, 480);
  if (s.startsWith('https://')) return s.slice(0, 480);
  return '';
}

function estimateReadMinutes(content: string): number {
  const plainText = content
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = plainText ? plainText.split(' ').filter(Boolean).length : 0;
  return Math.max(1, Math.min(120, Math.round(words / 200) || 1));
}

function normalizeStoryDoc(docId: string, raw: Record<string, unknown>): StoryArticle {
  const rawKeywords = Array.isArray(raw.seoKeywords) ? raw.seoKeywords : [];
  return {
    id: String(raw.id ?? docId),
    slug: sanitizeStorySlug(String(raw.slug ?? docId)) || docId,
    title: String(raw.title ?? 'Untitled Story').slice(0, 160),
    excerpt: String(raw.excerpt ?? '').slice(0, 400),
    content: String(raw.content ?? '').slice(0, 25000),
    category: String(raw.category ?? 'QR Ordering Guides').slice(0, 60),
    authorName: String(raw.authorName ?? 'KasaQR Editorial').slice(0, 80),
    coverImage: sanitizeCoverImageRef(raw.coverImage),
    seoTitle: typeof raw.seoTitle === 'string' && raw.seoTitle.trim() ? raw.seoTitle.trim() : undefined,
    seoDescription:
      typeof raw.seoDescription === 'string' && raw.seoDescription.trim()
        ? raw.seoDescription.trim()
        : undefined,
    seoKeywords: rawKeywords
      .map((k) => String(k ?? '').trim())
      .filter(Boolean)
      .slice(0, 30),
    readTimeMinutes:
      typeof raw.readTimeMinutes === 'number' && raw.readTimeMinutes >= 1
        ? Math.round(raw.readTimeMinutes)
        : estimateReadMinutes(String(raw.content ?? '')),
    status: raw.status === 'published' ? 'published' : 'draft',
    publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : undefined,
    createdAt: toIso(raw.createdAt),
    updatedAt: toIso(raw.updatedAt),
  };
}

export function useStories(options?: { includeDrafts?: boolean }) {
  const includeDrafts = options?.includeDrafts === true;
  const [rawStories, setRawStories] = useState<StoryArticle[]>([]);
  const [resolvedMedia, setResolvedMedia] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const storiesRef = collection(db, 'stories');
    const q = includeDrafts
      ? query(storiesRef)
      : query(storiesRef, where('status', '==', 'published'));

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs
          .map((d) => normalizeStoryDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => {
            const aDate = a.publishedAt || a.updatedAt;
            const bDate = b.publishedAt || b.updatedAt;
            return bDate.localeCompare(aDate);
          });
        setRawStories(items);
        setLoading(false);
      },
      (error) => {
        console.warn('Could not listen to stories:', error);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [includeDrafts]);

  // Hydrate storyMedia:<mediaId> references
  useEffect(() => {
    if (rawStories.length === 0) return;

    const needed = rawStories
      .map((s) => s.coverImage)
      .filter((img) => img.startsWith('storyMedia:'))
      .filter((img) => !storyMediaCache.has(img));

    if (needed.length === 0) {
      const updates: Record<string, string> = {};
      rawStories.forEach((s) => {
        if (s.coverImage.startsWith('storyMedia:')) {
          const cached = storyMediaCache.get(s.coverImage);
          if (cached) updates[s.coverImage] = cached;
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
        const mediaId = imageRef.slice('storyMedia:'.length);
        if (!mediaId) return;
        try {
          const snap = await getDoc(doc(db, 'storyMedia', mediaId));
          if (snap.exists()) {
            const dataUrl = String((snap.data() as { dataUrl?: string }).dataUrl ?? '');
            if (dataUrl.startsWith('data:image/')) {
              storyMediaCache.set(imageRef, dataUrl);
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
  }, [rawStories]);

  const stories = useMemo(() => {
    return rawStories.map((story) => {
      if (story.coverImage.startsWith('storyMedia:')) {
        const hydrated = resolvedMedia[story.coverImage] ?? storyMediaCache.get(story.coverImage);
        return {
          ...story,
          coverImage: hydrated || story.coverImage,
        };
      }
      return story;
    });
  }, [rawStories, resolvedMedia]);

  const rawById = useMemo(() => {
    const map = new Map<string, StoryArticle>();
    rawStories.forEach((s) => map.set(s.id, s));
    return map;
  }, [rawStories]);

  const uploadStoryCover = useCallback(
    async (file: File): Promise<{ imageRef: string; previewDataUrl: string }> => {
      const compressed = await compressImageFileToLimit(file, 460 * 1024, 1280);
      const dataUrl = await readFileAsDataUrl(compressed);
      const mimeType =
        compressed.type === 'image/png' ||
        compressed.type === 'image/webp' ||
        compressed.type === 'image/gif'
          ? compressed.type
          : 'image/jpeg';

      const mediaId = `story-img-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const mediaPath = `storyMedia/${mediaId}`;

      try {
        await setDoc(doc(db, 'storyMedia', mediaId), {
          id: mediaId,
          dataUrl,
          mimeType,
          sizeBytes: compressed.size,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, mediaPath);
      }

      const imageRef = `storyMedia:${mediaId}`;
      storyMediaCache.set(imageRef, dataUrl);
      setResolvedMedia((prev) => ({ ...prev, [imageRef]: dataUrl }));
      return { imageRef, previewDataUrl: dataUrl };
    },
    []
  );

  const createStory = useCallback(
    async (input: SaveStoryInput): Promise<string> => {
      const cleanSlug = sanitizeStorySlug(input.slug || input.title);
      if (cleanSlug.length < 2) {
        throw new Error('Please provide a valid URL slug (at least 2 letters/numbers).');
      }

      const duplicate = rawStories.find((s) => s.slug === cleanSlug);
      if (duplicate) {
        throw new Error(`The URL slug "/stories/${cleanSlug}" is already used by "${duplicate.title}".`);
      }

      const storyId = `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const docPath = `stories/${storyId}`;
      const content = input.content.trim().slice(0, 25000);
      const readTime =
        typeof input.readTimeMinutes === 'number' && input.readTimeMinutes >= 1
          ? Math.min(120, Math.round(input.readTimeMinutes))
          : estimateReadMinutes(content);

      const payload: Record<string, unknown> = {
        id: storyId,
        slug: cleanSlug,
        title: input.title.trim().slice(0, 160),
        excerpt: input.excerpt.trim().slice(0, 400),
        content,
        category: input.category.trim().slice(0, 60) || 'QR Ordering Guides',
        authorName: input.authorName.trim().slice(0, 80) || 'KasaQR Editorial',
        coverImage: sanitizeCoverImageRef(input.coverImage),
        readTimeMinutes: readTime,
        status: input.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (input.seoTitle?.trim()) payload.seoTitle = input.seoTitle.trim().slice(0, 160);
      if (input.seoDescription?.trim()) {
        payload.seoDescription = input.seoDescription.trim().slice(0, 320);
      }
      if (input.seoKeywords && input.seoKeywords.length > 0) {
        payload.seoKeywords = input.seoKeywords
          .map((k) => k.trim())
          .filter(Boolean)
          .slice(0, 30);
      }
      if (input.status === 'published') {
        payload.publishedAt = new Date().toISOString();
      }

      try {
        await setDoc(doc(db, 'stories', storyId), payload);
        return storyId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      }
    },
    [rawStories]
  );

  const updateStory = useCallback(
    async (storyId: string, input: Partial<SaveStoryInput>): Promise<void> => {
      const existing = rawById.get(storyId);
      const docPath = `stories/${storyId}`;
      const patch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (input.slug !== undefined) {
        const cleanSlug = sanitizeStorySlug(input.slug);
        if (cleanSlug.length < 2) {
          throw new Error('URL slug must be at least 2 characters.');
        }
        const duplicate = rawStories.find((s) => s.slug === cleanSlug && s.id !== storyId);
        if (duplicate) {
          throw new Error(`Slug "/stories/${cleanSlug}" is already in use.`);
        }
        patch.slug = cleanSlug;
      }

      if (input.title !== undefined) patch.title = input.title.trim().slice(0, 160);
      if (input.excerpt !== undefined) patch.excerpt = input.excerpt.trim().slice(0, 400);
      if (input.content !== undefined) {
        const cleanContent = input.content.trim().slice(0, 25000);
        patch.content = cleanContent;
        if (input.readTimeMinutes === undefined) {
          patch.readTimeMinutes = estimateReadMinutes(cleanContent);
        }
      }
      if (input.category !== undefined) {
        patch.category = input.category.trim().slice(0, 60) || 'QR Ordering Guides';
      }
      if (input.authorName !== undefined) {
        patch.authorName = input.authorName.trim().slice(0, 80) || 'KasaQR Editorial';
      }
      if (input.coverImage !== undefined) {
        patch.coverImage = sanitizeCoverImageRef(input.coverImage);
      }
      if (input.readTimeMinutes !== undefined) {
        patch.readTimeMinutes = Math.max(1, Math.min(120, Math.round(input.readTimeMinutes)));
      }
      if (input.seoTitle !== undefined) {
        patch.seoTitle = input.seoTitle.trim()
          ? input.seoTitle.trim().slice(0, 160)
          : deleteField();
      }
      if (input.seoDescription !== undefined) {
        patch.seoDescription = input.seoDescription.trim()
          ? input.seoDescription.trim().slice(0, 320)
          : deleteField();
      }
      if (input.seoKeywords !== undefined) {
        const cleaned = input.seoKeywords
          .map((k) => k.trim())
          .filter(Boolean)
          .slice(0, 30);
        patch.seoKeywords = cleaned.length > 0 ? cleaned : deleteField();
      }
      if (input.status !== undefined) {
        patch.status = input.status;
        if (input.status === 'published' && !existing?.publishedAt) {
          patch.publishedAt = new Date().toISOString();
        }
      }

      try {
        await updateDoc(doc(db, 'stories', storyId), patch);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      }
    },
    [rawById, rawStories]
  );

  const deleteStory = useCallback(async (storyId: string): Promise<void> => {
    const docPath = `stories/${storyId}`;
    try {
      await deleteDoc(doc(db, 'stories', storyId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, docPath);
    }
  }, []);

  return {
    stories,
    rawStories,
    rawById,
    loading,
    uploadStoryCover,
    createStory,
    updateStory,
    deleteStory,
  };
}
