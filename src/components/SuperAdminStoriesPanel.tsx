import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Plus,
  Pencil,
  Trash2,
  Upload,
  Loader2,
  Globe,
  FileText,
  Copy,
  Check,
  ExternalLink,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  ImagePlus,
} from 'lucide-react';
import { getStoryPublicUrl, sanitizeStorySlug } from '../firebase';
import { useStories } from '../hooks/useStories';
import { extractPlainTextFromHtml, RichTextEditor } from './RichTextEditor';
import type { StoryArticle, StoryStatus } from '../types/order';

interface SuperAdminStoriesPanelProps {
  onOpenStoryPublic?: (slug: string) => void;
  onOpenStoriesIndex?: () => void;
}

const STORY_CATEGORIES = [
  'QR Ordering Guides',
  'Cafe Growth',
  'Kitchen Operations',
  'Zero Commission Playbook',
  'Restaurant Technology',
  'Customer Stories',
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Converts legacy plain-text / markdown stories to clean HTML when loaded into
 * the RichTextEditor so paragraph breaks and headings are preserved.
 */
function ensureEditorHtml(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/<(p|div|h1|h2|h3|h4|ul|ol|li|blockquote|br|strong|em|u|s|a|hr)\b/i.test(trimmed)) {
    return trimmed;
  }

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inList = false;

  const formatInline = (line: string) =>
    escapeHtml(line).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      continue;
    }

    if (line.startsWith('### ')) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      htmlParts.push(`<h3>${formatInline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      htmlParts.push(`<h2>${formatInline(line.slice(3))}</h2>`);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      htmlParts.push(`<li>${formatInline(line.slice(2))}</li>`);
    } else {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      htmlParts.push(`<p>${formatInline(line)}</p>`);
    }
  }

  if (inList) htmlParts.push('</ul>');
  return htmlParts.join('');
}

export const SuperAdminStoriesPanel: React.FC<SuperAdminStoriesPanelProps> = ({
  onOpenStoryPublic,
  onOpenStoriesIndex,
}) => {
  const {
    stories,
    rawById,
    loading,
    uploadStoryCover,
    createStory,
    updateStory,
    deleteStory,
  } = useStories({ includeDrafts: true });

  // Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [category, setCategory] = useState(STORY_CATEGORIES[0]);
  const [authorName, setAuthorName] = useState('KasaQR Editorial');
  const [excerpt, setExcerpt] = useState('');
  const [content, setContent] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [seoKeywordsStr, setSeoKeywordsStr] = useState('');
  const [status, setStatus] = useState<StoryStatus>('published');

  // Featured image upload state
  const [storedCoverRef, setStoredCoverRef] = useState('');
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');

  // List filter & UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StoryStatus>('all');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StoryArticle | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorFormRef = useRef<HTMLFormElement | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setSlug('');
    setSlugManuallyEdited(false);
    setCategory(STORY_CATEGORIES[0]);
    setAuthorName('KasaQR Editorial');
    setExcerpt('');
    setContent('');
    setSeoTitle('');
    setSeoDescription('');
    setSeoKeywordsStr('');
    setStatus('published');
    setStoredCoverRef('');
    setCoverPreviewUrl('');
    setError(null);
  };

  const handleTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    if (!slugManuallyEdited) {
      setSlug(sanitizeStorySlug(nextTitle));
    }
  };

  const handleUploadCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setNotice(null);
    setUploadingCover(true);
    try {
      const { imageRef, previewDataUrl } = await uploadStoryCover(file);
      setStoredCoverRef(imageRef);
      setCoverPreviewUrl(previewDataUrl);
      setNotice('Featured image uploaded and optimized.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload featured image.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleRemoveCover = () => {
    setStoredCoverRef('');
    setCoverPreviewUrl('');
  };

  const handleSaveStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanSlug = sanitizeStorySlug(slug || title);
    const plainBodyText = extractPlainTextFromHtml(content);

    if (title.trim().length < 3) {
      setError('Story title must be at least 3 characters.');
      return;
    }
    if (cleanSlug.length < 2) {
      setError('Please enter a valid URL slug (letters, numbers, hyphens).');
      return;
    }
    if (excerpt.trim().length < 5) {
      setError('Please add a short story summary / excerpt (at least 5 characters).');
      return;
    }
    if (plainBodyText.length < 10) {
      setError('Please write article content (at least 10 characters).');
      return;
    }
    if (content.trim().length > 25000) {
      setError('Article content exceeds the maximum length (25,000 characters).');
      return;
    }

    setSaving(true);
    try {
      const keywords = seoKeywordsStr
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);

      const input = {
        slug: cleanSlug,
        title: title.trim(),
        excerpt: excerpt.trim(),
        content: content.trim(),
        category: category.trim() || STORY_CATEGORIES[0],
        authorName: authorName.trim() || 'KasaQR Editorial',
        coverImage: storedCoverRef,
        seoTitle: seoTitle.trim() || title.trim(),
        seoDescription: seoDescription.trim() || excerpt.trim(),
        seoKeywords: keywords,
        status,
      };

      if (editingId) {
        await updateStory(editingId, input);
        setNotice(`Updated story "${title.trim()}" at /stories/${cleanSlug}.`);
      } else {
        await createStory(input);
        setNotice(
          status === 'published'
            ? `Published story live at ${getStoryPublicUrl(cleanSlug)}`
            : `Saved draft "${title.trim()}".`
        );
      }

      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save story.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (story: StoryArticle) => {
    const raw = rawById.get(story.id);
    setEditingId(story.id);
    setTitle(story.title);
    setSlug(story.slug);
    setSlugManuallyEdited(true);
    setCategory(story.category);
    setAuthorName(story.authorName);
    setExcerpt(story.excerpt);
    setContent(ensureEditorHtml(story.content));
    setSeoTitle(story.seoTitle ?? '');
    setSeoDescription(story.seoDescription ?? '');
    setSeoKeywordsStr((story.seoKeywords ?? []).join(', '));
    setStatus(story.status);
    setStoredCoverRef(raw?.coverImage ?? story.coverImage);
    setCoverPreviewUrl(
      story.coverImage && !story.coverImage.startsWith('storyMedia:') ? story.coverImage : ''
    );
    setError(null);
    setNotice(null);
    editorFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleStatus = async (story: StoryArticle) => {
    setBusyId(story.id);
    setError(null);
    try {
      const nextStatus: StoryStatus = story.status === 'published' ? 'draft' : 'published';
      await updateStory(story.id, { status: nextStatus });
      setNotice(
        nextStatus === 'published'
          ? `Published "${story.title}" live on kasaqr.in/stories/${story.slug}.`
          : `Moved "${story.title}" back to Drafts.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update story status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setBusyId(pendingDelete.id);
    setError(null);
    try {
      await deleteStory(pendingDelete.id);
      if (editingId === pendingDelete.id) resetForm();
      setNotice(`Deleted story "${pendingDelete.title}".`);
      setPendingDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete story.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyStoryUrl = async (storySlug: string) => {
    const url = getStoryPublicUrl(storySlug);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(storySlug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const filteredStories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stories.filter((s) => {
      const matchStatus = statusFilter === 'all' || s.status === statusFilter;
      const matchQuery =
        !q ||
        s.title.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [stories, searchQuery, statusFilter]);

  const publishedCount = stories.filter((s) => s.status === 'published').length;
  const draftCount = stories.length - publishedCount;
  const previewSlug = sanitizeStorySlug(slug || title) || 'your-story-url';
  const wordCount = useMemo(() => {
    const plain = extractPlainTextFromHtml(content);
    return plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  }, [content]);

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534]">
            <BookOpen className="w-4 h-4" />
            <span>SEO Blog CMS · kasaqr.in/stories</span>
          </div>
          <h2 className="mt-1 font-display text-xl sm:text-2xl font-semibold text-[#141413]">
            KasaQR Stories &amp; SEO Articles
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#575752] max-w-2xl">
            Publish SEO-rich stories, restaurant playbooks, and product guides directly to{' '}
            <span className="font-mono font-semibold text-[#141413]">kasaqr.in/stories</span> with
            custom URL slugs, rich text formatting, meta tags, and Schema.org BlogPosting structured
            data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="px-3.5 py-2 rounded-xl bg-[#FAF9F7] border border-[#E5E5E0] text-right">
            <p className="text-[11px] text-[#6B6B65]">Published / Drafts</p>
            <p className="font-mono text-sm font-semibold text-[#141413]">
              <span className="text-[#166534]">{publishedCount} live</span> · {draftCount} drafts
            </p>
          </div>

          {onOpenStoriesIndex && (
            <button
              type="button"
              onClick={onOpenStoriesIndex}
              className="min-h-[42px] px-4 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#FAF9F7] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open /stories
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-xs sm:text-sm text-[#166534] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs sm:text-sm text-[#991B1B] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Story Editor Form */}
        <form
          ref={editorFormRef}
          onSubmit={handleSaveStory}
          className="xl:col-span-7 bg-white rounded-2xl border border-[#E5E5E0] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#ECECE7]">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#141413]">
                {editingId ? 'Edit Story Article' : 'Write & Publish New Story'}
              </h3>
              <p className="text-xs text-[#6B6B65] mt-0.5">
                Public URL:{' '}
                <span className="font-mono text-[#166534]">
                  https://kasaqr.in/stories/{previewSlug}
                </span>
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[36px] px-3 rounded-lg border border-[#E5E5E0] text-xs font-semibold text-[#575752] hover:bg-[#FAF9F7] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Edit
              </button>
            )}
          </div>

          {/* Title & Custom URL Slug */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Article Title (H1) *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="How Indian Cafes Double Table Turnover with 0% Commission QR Ordering"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                  Story URL Slug * (kasaqr.in/stories/...)
                </label>
                <div className="flex items-center rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] overflow-hidden focus-within:bg-white focus-within:border-[#166534]">
                  <span className="px-2.5 text-xs font-mono text-[#6B6B65] bg-[#F2F2EE] py-2.5 border-r border-[#E5E5E0]">
                    /stories/
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setSlug(
                        e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]+/g, '-')
                          .replace(/--+/g, '-')
                      );
                    }}
                    placeholder="qr-menu-for-indian-cafes"
                    className="flex-1 min-h-[40px] px-2.5 bg-transparent font-mono text-xs text-[#141413] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                >
                  {STORY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                  Author Name
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="KasaQR Editorial"
                  className="w-full min-h-[42px] px-3.5 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                  Publish Status
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StoryStatus)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                >
                  <option value="published">Published (Live on kasaqr.in/stories)</option>
                  <option value="draft">Draft (Hidden from public)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#3F3F3B] mb-1.5">
                Short Excerpt / Card Summary *
              </label>
              <textarea
                rows={2}
                required
                maxLength={400}
                value={excerpt}
                onChange={(e) => setExcerpt(e.target.value)}
                placeholder="A concise 1–2 sentence hook shown on the Stories directory and search results."
                className="w-full p-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-sm text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            {/* Full Rich Text Editor for Article Body */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#3F3F3B]">
                  Article Body (Full Rich Text Editor) *
                </label>
                <span className="text-[11px] font-mono text-[#6B6B65]">
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
              </div>
              <RichTextEditor
                value={content}
                onChange={setContent}
                placeholder="Write and format your story here. Use the toolbar above for headings, alignment (left, center, right, justify), lists, quotes, bold, italics, and links..."
              />
            </div>
          </div>

          {/* Manual Featured Image Upload Section */}
          <div className="rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#141413]">
                  Blog Featured Image (Recommended 1200×630)
                </p>
                <p className="text-[11px] text-[#6B6B65]">
                  Upload your article&apos;s featured cover image for the Stories grid and social
                  share cards.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={uploadingCover}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[36px] px-3.5 rounded-lg border border-[#D6D6CF] bg-white hover:bg-[#F2F2EE] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {uploadingCover ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingCover
                    ? 'Uploading...'
                    : coverPreviewUrl
                      ? 'Replace Image'
                      : 'Upload Featured Image'}
                </button>
                {coverPreviewUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveCover}
                    className="min-h-[36px] px-3 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-xs font-semibold text-[#B91C1C] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleUploadCoverFile}
                  className="hidden"
                />
              </div>
            </div>

            {coverPreviewUrl ? (
              <div className="rounded-xl overflow-hidden border border-[#E5E5E0] aspect-[1200/630] bg-[#141413]">
                <img
                  src={coverPreviewUrl}
                  alt="Blog featured image preview"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <button
                type="button"
                disabled={uploadingCover}
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed border-[#D6D6CF] bg-white hover:border-[#166534] hover:bg-[#F0FDF4]/40 transition-colors p-6 flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer disabled:opacity-50"
              >
                <ImagePlus className="w-6 h-6 text-[#6B6B65]" />
                <span className="text-xs font-semibold text-[#141413]">
                  Click to upload featured image
                </span>
                <span className="text-[11px] text-[#6B6B65]">
                  JPG, PNG, or WebP · Automatically compressed for fast page loads
                </span>
              </button>
            )}
          </div>

          {/* SEO Settings & Search Engine Snippet Preview */}
          <div className="rounded-xl border border-[#E5E5E0] p-4 space-y-3.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#575752]">
              Search Engine Optimization (SEO) Metadata
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#3F3F3B] mb-1">
                  SEO Meta Title (max 65 chars ideal)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder={title || 'Defaults to article title'}
                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#3F3F3B] mb-1">
                  SEO Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={seoKeywordsStr}
                  onChange={(e) => setSeoKeywordsStr(e.target.value)}
                  placeholder="QR ordering, cafe menu India, 0% commission POS"
                  className="w-full min-h-[38px] px-3 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#3F3F3B] mb-1">
                SEO Meta Description (max 155 chars ideal)
              </label>
              <textarea
                rows={2}
                maxLength={320}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                placeholder={excerpt || 'Defaults to article excerpt'}
                className="w-full p-2.5 rounded-lg border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            {/* Live Google Search Snippet Preview */}
            <div className="rounded-lg bg-[#FAF9F7] border border-[#ECECE7] p-3 space-y-0.5">
              <p className="text-[11px] text-[#166534] font-mono truncate">
                https://kasaqr.in/stories/{previewSlug}
              </p>
              <p className="text-sm font-semibold text-[#1D4ED8] truncate">
                {(seoTitle.trim() || title.trim() || 'Your Story Title') + ' | KasaQR Stories'}
              </p>
              <p className="text-xs text-[#575752] line-clamp-2">
                {seoDescription.trim() ||
                  excerpt.trim() ||
                  'Your search description preview will appear here.'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving Story...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  {editingId
                    ? 'Save Story Changes'
                    : status === 'published'
                      ? 'Publish Story Live'
                      : 'Save as Draft'}
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right Column: Published & Draft Stories Directory */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-[#E5E5E0] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#141413]">
              All Stories ({stories.length})
            </h3>
            {loading && <Loader2 className="w-4 h-4 animate-spin text-[#6B6B65]" />}
          </div>

          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B6B65] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search stories by title, slug, category..."
                className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[#E5E5E0] bg-[#FAF9F7] text-xs text-[#141413] focus:bg-white focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F2F2EE]">
              {(['all', 'published', 'draft'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`min-h-[32px] rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    statusFilter === tab
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575752] hover:text-[#141413]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filteredStories.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D6D6CF] bg-[#FAF9F7] p-6 text-center">
              <FileText className="w-6 h-6 text-[#9A9A92] mx-auto mb-2" />
              <p className="text-xs font-semibold text-[#141413]">No stories match your filter</p>
              <p className="text-[11px] text-[#6B6B65] mt-1">
                Write your first SEO story in the editor on the left to publish on
                kasaqr.in/stories.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[820px] overflow-y-auto pr-1">
              {filteredStories.map((story) => (
                <div
                  key={story.id}
                  className="rounded-xl border border-[#E5E5E0] p-3.5 space-y-2.5 bg-white"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-14 rounded-lg overflow-hidden border border-[#E5E5E0] bg-[#141413] shrink-0">
                      {story.coverImage && !story.coverImage.startsWith('storyMedia:') ? (
                        <img
                          src={story.coverImage}
                          alt={story.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-[#A8A29E]">
                          No Image
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            story.status === 'published'
                              ? 'bg-[#F0FDF4] text-[#166534]'
                              : 'bg-[#F2F2EE] text-[#575752]'
                          }`}
                        >
                          {story.status === 'published' ? 'Published' : 'Draft'}
                        </span>
                        <span className="text-[10px] font-medium text-[#6B6B65]">
                          {story.category} · {story.readTimeMinutes} min read
                        </span>
                      </div>

                      <h4 className="mt-1 text-xs sm:text-sm font-semibold text-[#141413] line-clamp-2">
                        {story.title}
                      </h4>
                      <p className="mt-0.5 font-mono text-[10px] text-[#166534] truncate">
                        /stories/{story.slug}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#F0F0EC] flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyStoryUrl(story.slug)}
                        className="min-h-[28px] px-2 rounded-lg border border-[#E5E5E0] text-[11px] font-medium text-[#575752] hover:bg-[#FAF9F7] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedSlug === story.slug ? (
                          <>
                            <Check className="w-3 h-3 text-[#166534]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy URL
                          </>
                        )}
                      </button>

                      {story.status === 'published' && onOpenStoryPublic && (
                        <button
                          type="button"
                          onClick={() => onOpenStoryPublic(story.slug)}
                          className="min-h-[28px] px-2 rounded-lg border border-[#E5E5E0] text-[11px] font-medium text-[#166534] hover:bg-[#F0FDF4] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Globe className="w-3 h-3" />
                          View
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyId === story.id}
                        onClick={() => void handleToggleStatus(story)}
                        className="min-h-[28px] px-2 rounded-lg border border-[#E5E5E0] text-[11px] font-semibold text-[#3F3F3B] hover:bg-[#FAF9F7] cursor-pointer"
                      >
                        {story.status === 'published' ? 'Unpublish' : 'Publish'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(story)}
                        className="min-h-[28px] px-2 rounded-lg border border-[#E5E5E0] text-[11px] font-semibold text-[#141413] hover:bg-[#FAF9F7] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => setPendingDelete(story)}
                        title="Delete story"
                        className="min-h-[28px] px-2 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] inline-flex items-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#E5E5E0] max-w-md w-full p-5 sm:p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-[#141413]">Delete Story?</h3>
            <p className="text-xs sm:text-sm text-[#575752]">
              Permanently remove{' '}
              <span className="font-semibold text-[#141413]">&ldquo;{pendingDelete.title}&rdquo;</span>{' '}
              from <span className="font-mono">/stories/{pendingDelete.slug}</span>? This cannot be
              undone.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="min-h-[40px] px-4 rounded-xl border border-[#E5E5E0] text-xs font-semibold text-[#3F3F3B] hover:bg-[#FAF9F7] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === pendingDelete.id}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {busyId === pendingDelete.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Delete Story
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
