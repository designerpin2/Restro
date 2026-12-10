import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Loader2,
  Share2,
  Tag,
  User,
} from 'lucide-react';
import { getStoryPublicUrl, LIVE_APP_URL } from '../firebase';
import { useStories } from '../hooks/useStories';
import { applyPageSeo, resetDefaultSeo } from '../utils/seoMeta';
import { KasaQrLogo } from './KasaQrLogo';

interface StoryDetailViewProps {
  slug: string;
  onGoHome: () => void;
  onBackToStories: () => void;
  onOpenStory: (slug: string) => void;
}

function formatStoryDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

/** Renders inline **bold** segments safely without raw HTML injection */
function renderInlineEmphasis(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#141413]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function getAlignmentClass(el: HTMLElement): string {
  const align = (
    el.style.textAlign ||
    el.getAttribute('align') ||
    ''
  )
    .trim()
    .toLowerCase();
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  if (align === 'justify') return 'text-justify';
  if (align === 'left') return 'text-left';
  return '';
}

function sanitizeHref(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function convertDomNodeToReact(node: Node, key: string): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  // Strictly skip dangerous or non-content elements
  if (
    tag === 'script' ||
    tag === 'style' ||
    tag === 'iframe' ||
    tag === 'object' ||
    tag === 'embed' ||
    tag === 'form' ||
    tag === 'input'
  ) {
    return null;
  }

  const children = Array.from(el.childNodes).map((child, idx) =>
    convertDomNodeToReact(child, `${key}-${idx}`)
  );
  const alignClass = getAlignmentClass(el);

  switch (tag) {
    case 'br':
      return <br key={key} />;
    case 'hr':
      return <hr key={key} className="my-6 border-[#E5E5E0]" />;
    case 'h1':
    case 'h2':
      return (
        <h2
          key={key}
          className={`font-display text-2xl sm:text-3xl font-semibold text-[#141413] pt-4 pb-1 ${alignClass}`}
        >
          {children}
        </h2>
      );
    case 'h3':
      return (
        <h3
          key={key}
          className={`font-display text-xl sm:text-2xl font-semibold text-[#141413] pt-3 pb-1 ${alignClass}`}
        >
          {children}
        </h3>
      );
    case 'h4':
      return (
        <h4
          key={key}
          className={`font-display text-lg font-semibold text-[#141413] pt-2 pb-1 ${alignClass}`}
        >
          {children}
        </h4>
      );
    case 'p':
      return (
        <p
          key={key}
          className={`text-base sm:text-[17px] text-[#2E2E2B] leading-[1.8] ${alignClass}`}
        >
          {children}
        </p>
      );
    case 'div':
      return (
        <div
          key={key}
          className={`text-base sm:text-[17px] text-[#2E2E2B] leading-[1.8] ${alignClass}`}
        >
          {children}
        </div>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          className={`border-l-4 border-[#EA580C] bg-[#FFF7ED]/60 px-4 py-3 rounded-r-xl text-[#575752] italic my-3 ${alignClass}`}
        >
          {children}
        </blockquote>
      );
    case 'ul':
      return (
        <ul
          key={key}
          className={`list-disc pl-6 space-y-2 text-[#2E2E2B] leading-relaxed ${alignClass}`}
        >
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol
          key={key}
          className={`list-decimal pl-6 space-y-2 text-[#2E2E2B] leading-relaxed ${alignClass}`}
        >
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} className={alignClass}>
          {children}
        </li>
      );
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold text-[#141413]">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
    case 'u':
      return (
        <u key={key} className="underline underline-offset-2">
          {children}
        </u>
      );
    case 's':
    case 'strike':
    case 'del':
      return (
        <s key={key} className="line-through text-[#6B6B65]">
          {children}
        </s>
      );
    case 'a': {
      const safeUrl = sanitizeHref(el.getAttribute('href'));
      if (!safeUrl) {
        return <React.Fragment key={key}>{children}</React.Fragment>;
      }
      return (
        <a
          key={key}
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#166534] font-medium underline underline-offset-2 hover:text-[#14532D]"
        >
          {children}
        </a>
      );
    }
    case 'span':
      return (
        <span key={key} className={alignClass}>
          {children}
        </span>
      );
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

/** Safe structured HTML & Markdown renderer using React elements only (zero dangerouslySetInnerHTML) */
function StoryArticleBody({ content }: { content: string }) {
  const hasHtmlMarkup = /<(p|div|h[1-4]|ul|ol|li|blockquote|strong|b|em|i|u|br|hr|a|span)\b/i.test(
    content
  );

  const renderedNodes = useMemo(() => {
    if (hasHtmlMarkup && typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(content, 'text/html');
      return Array.from(doc.body.childNodes).map((node, idx) =>
        convertDomNodeToReact(node, `node-${idx}`)
      );
    }

    const lines = content.replace(/\r\n/g, '\n').split('\n');
    const out: React.ReactNode[] = [];
    let listItems: string[] = [];
    let keyIdx = 0;

    const flushList = () => {
      if (listItems.length === 0) return;
      out.push(
        <ul
          key={`ul-${keyIdx++}`}
          className="list-disc pl-6 space-y-2 text-[#2E2E2B] leading-relaxed"
        >
          {listItems.map((item, i) => (
            <li key={i}>{renderInlineEmphasis(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushList();
        continue;
      }

      if (line.startsWith('### ')) {
        flushList();
        out.push(
          <h3
            key={`h3-${keyIdx++}`}
            className="font-display text-xl sm:text-2xl font-semibold text-[#141413] pt-4"
          >
            {renderInlineEmphasis(line.slice(4))}
          </h3>
        );
      } else if (line.startsWith('## ')) {
        flushList();
        out.push(
          <h2
            key={`h2-${keyIdx++}`}
            className="font-display text-2xl sm:text-3xl font-semibold text-[#141413] pt-6"
          >
            {renderInlineEmphasis(line.slice(3))}
          </h2>
        );
      } else if (line.startsWith('# ')) {
        flushList();
        out.push(
          <h2
            key={`h1-${keyIdx++}`}
            className="font-display text-2xl sm:text-3xl font-semibold text-[#141413] pt-6"
          >
            {renderInlineEmphasis(line.slice(2))}
          </h2>
        );
      } else if (line.startsWith('> ')) {
        flushList();
        out.push(
          <blockquote
            key={`bq-${keyIdx++}`}
            className="border-l-4 border-[#EA580C] bg-[#FFF7ED]/60 px-4 py-3 rounded-r-xl text-[#575752] italic"
          >
            {renderInlineEmphasis(line.slice(2))}
          </blockquote>
        );
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        listItems.push(line.slice(2).trim());
      } else {
        flushList();
        out.push(
          <p key={`p-${keyIdx++}`} className="text-base sm:text-[17px] text-[#2E2E2B] leading-[1.8]">
            {renderInlineEmphasis(line)}
          </p>
        );
      }
    }
    flushList();
    return out;
  }, [content, hasHtmlMarkup]);

  return <div className="space-y-4">{renderedNodes}</div>;
}

export const StoryDetailView: React.FC<StoryDetailViewProps> = ({
  slug,
  onGoHome,
  onBackToStories,
  onOpenStory,
}) => {
  const { stories, loading } = useStories({ includeDrafts: false });
  const [copiedLink, setCopiedLink] = useState(false);

  const story = useMemo(
    () => stories.find((s) => s.slug.toLowerCase() === slug.toLowerCase()) ?? null,
    [stories, slug]
  );

  const relatedStories = useMemo(() => {
    if (!story) return [];
    return stories.filter((s) => s.id !== story.id).slice(0, 3);
  }, [stories, story]);

  useEffect(() => {
    if (!story) return;
    const canonicalUrl = getStoryPublicUrl(story.slug);
    const metaTitle = `${story.seoTitle || story.title} | KasaQR Stories`;
    const metaDesc = story.seoDescription || story.excerpt;

    applyPageSeo({
      title: metaTitle,
      description: metaDesc,
      canonicalUrl,
      keywords: story.seoKeywords,
      ogType: 'article',
      ogImage: story.coverImage.startsWith('https://')
        ? story.coverImage
        : `${LIVE_APP_URL}/og-image.png`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: story.title,
        description: metaDesc,
        url: canonicalUrl,
        datePublished: story.publishedAt || story.createdAt,
        dateModified: story.updatedAt,
        author: {
          '@type': 'Person',
          name: story.authorName,
        },
        publisher: {
          '@type': 'Organization',
          name: 'KasaQR',
          url: LIVE_APP_URL,
          logo: {
            '@type': 'ImageObject',
            url: `${LIVE_APP_URL}/og-image.png`,
          },
        },
        articleSection: story.category,
        keywords: (story.seoKeywords ?? []).join(', '),
      },
    });

    return () => resetDefaultSeo();
  }, [story]);

  const handleCopyShareLink = async () => {
    const shareUrl = getStoryPublicUrl(slug);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#141413] flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#FAF9F7]/92 backdrop-blur-md border-b border-[#E5E5E0]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 cursor-pointer"
            aria-label="KasaQR Home"
          >
            <KasaQrLogo size="md" />
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToStories}
              className="text-xs sm:text-sm font-semibold text-[#166534] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              All Stories
            </button>
            <button
              type="button"
              onClick={() => void handleCopyShareLink()}
              className="min-h-[36px] px-3 rounded-xl border border-[#E5E5E0] bg-white hover:bg-[#F2F2EE] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#166534]" />
                  Link Copied
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-[#6B6B65]">
            <Loader2 className="w-7 h-7 animate-spin text-[#166534]" />
            <p className="text-sm font-medium">Loading story...</p>
          </div>
        ) : !story ? (
          <div className="bg-white rounded-3xl border border-[#E5E5E0] p-10 sm:p-14 text-center space-y-4">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#141413]">
              Story Not Found
            </h1>
            <p className="text-sm text-[#575752] max-w-md mx-auto">
              We couldn&apos;t find a published story at{' '}
              <span className="font-mono text-[#141413]">/stories/{slug}</span>. It may have been
              moved or unpublished.
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onBackToStories}
                className="min-h-[42px] px-5 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Browse All Stories
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className="min-h-[42px] px-5 rounded-xl border border-[#E5E5E0] bg-white text-sm font-semibold text-[#141413] cursor-pointer"
              >
                Go to Homepage
              </button>
            </div>
          </div>
        ) : (
          <article className="space-y-8">
            {/* Breadcrumb & Meta */}
            <div className="space-y-4">
              <nav
                aria-label="Breadcrumb"
                className="flex flex-wrap items-center gap-2 text-xs text-[#6B6B65]"
              >
                <button
                  type="button"
                  onClick={onGoHome}
                  className="hover:text-[#141413] cursor-pointer"
                >
                  Home
                </button>
                <span>/</span>
                <button
                  type="button"
                  onClick={onBackToStories}
                  className="hover:text-[#141413] cursor-pointer"
                >
                  Stories
                </button>
                <span>/</span>
                <span className="font-semibold text-[#C2410C]">{story.category}</span>
              </nav>

              <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#141413] leading-[1.12] tracking-tight">
                {story.title}
              </h1>

              <p className="text-base sm:text-lg text-[#575752] leading-relaxed">
                {story.excerpt}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-[#575752]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#141413]">
                  <User className="w-3.5 h-3.5 text-[#166534]" />
                  {story.authorName}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#8E8E87]" />
                  {formatStoryDate(story.publishedAt || story.createdAt)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#8E8E87]" />
                  {story.readTimeMinutes} min read
                </span>
              </div>
            </div>

            {/* Cover Artwork */}
            {story.coverImage && !story.coverImage.startsWith('storyMedia:') && (
              <div className="rounded-3xl overflow-hidden border border-[#E5E5E0] aspect-[1200/630] bg-[#141413]">
                <img
                  src={story.coverImage}
                  alt={story.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* Main Article Body */}
            <div className="bg-white rounded-3xl border border-[#E5E5E0] p-6 sm:p-10">
              <StoryArticleBody content={story.content} />

              {story.seoKeywords && story.seoKeywords.length > 0 && (
                <div className="mt-8 pt-6 border-t border-[#ECECE7] flex flex-wrap items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-[#8E8E87] mr-1" />
                  {story.seoKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2.5 py-1 rounded-lg bg-[#FAF9F7] border border-[#E5E5E0] text-xs font-medium text-[#575752]"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* KasaQR Conversion Callout */}
            <div className="rounded-3xl bg-[#141413] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FDBA74]">
                  0% Commission QR Table &amp; Counter Ordering
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-semibold">
                  Launch KasaQR at your cafe or restaurant in 15 minutes
                </h2>
                <p className="text-xs sm:text-sm text-white/75 max-w-xl">
                  Get printable table QR code standees, live Kitchen Display System (KDS), and daily
                  Profit &amp; Loss tracking on kasaqr.in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onGoHome();
                  window.setTimeout(() => {
                    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
                  }, 120);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                Get Started Free
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Related Stories */}
            {relatedStories.length > 0 && (
              <section className="pt-4 space-y-4">
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#141413]">
                  More KasaQR Stories
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {relatedStories.map((rel) => (
                    <article
                      key={rel.id}
                      onClick={() => {
                        onOpenStory(rel.slug);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="cursor-pointer bg-white rounded-2xl border border-[#E5E5E0] p-4 hover:border-[#166534]/50 transition-colors flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-bold text-[#C2410C]">{rel.category}</span>
                        <h3 className="font-display text-base font-semibold text-[#141413] line-clamp-2">
                          {rel.title}
                        </h3>
                      </div>
                      <span className="text-xs font-semibold text-[#166534] inline-flex items-center gap-1">
                        Read Story
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </article>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E5E5E0] bg-white mt-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B6B65]">
          <div className="flex items-center gap-3">
            <KasaQrLogo size="sm" />
            <span>· kasaqr.in</span>
          </div>
          <p>
            Design and maintained by{' '}
            <a
              href="https://mahishika.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#141413] underline underline-offset-2 hover:text-[#166534]"
            >
              @mahishika.digital
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
};
