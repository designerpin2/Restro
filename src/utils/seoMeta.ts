import { LIVE_APP_URL } from '../firebase';

export interface PageSeoConfig {
  title: string;
  description: string;
  canonicalUrl: string;
  keywords?: string[];
  ogType?: 'website' | 'article';
  ogImage?: string;
  jsonLd?: Record<string, unknown> | null;
}

const DEFAULT_TITLE = 'QR Menu Ordering for Restaurants & cafes, 0% Commission | KasaQR';
const DEFAULT_DESCRIPTION =
  'KasaQR is commission-free QR ordering for Indian cafes and counters. Guests scan, order, and pay. Live kitchen display and printable QR packs in 15 minutes.';
const DEFAULT_OG_IMAGE = `${LIVE_APP_URL}/og-image.png`;
const DYNAMIC_JSONLD_ID = 'kasaqr-dynamic-jsonld';

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, unknown> | null | undefined) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(DYNAMIC_JSONLD_ID);
  if (!data) {
    existing?.remove();
    return;
  }
  const script = existing ?? document.createElement('script');
  script.id = DYNAMIC_JSONLD_ID;
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(data);
  if (!existing) {
    document.head.appendChild(script);
  }
}

export function applyPageSeo(config: PageSeoConfig) {
  if (typeof document === 'undefined') return;
  document.title = config.title;
  upsertMeta('meta[name="description"]', { name: 'description' }, config.description);
  if (config.keywords && config.keywords.length > 0) {
    upsertMeta('meta[name="keywords"]', { name: 'keywords' }, config.keywords.join(', '));
  }
  upsertCanonical(config.canonicalUrl);

  const imageUrl =
    config.ogImage && config.ogImage.startsWith('https://')
      ? config.ogImage
      : DEFAULT_OG_IMAGE;

  upsertMeta('meta[property="og:title"]', { property: 'og:title' }, config.title);
  upsertMeta('meta[property="og:description"]', { property: 'og:description' }, config.description);
  upsertMeta('meta[property="og:url"]', { property: 'og:url' }, config.canonicalUrl);
  upsertMeta('meta[property="og:type"]', { property: 'og:type' }, config.ogType ?? 'website');
  upsertMeta('meta[property="og:image"]', { property: 'og:image' }, imageUrl);

  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, config.title);
  upsertMeta(
    'meta[name="twitter:description"]',
    { name: 'twitter:description' },
    config.description
  );
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, imageUrl);

  upsertJsonLd(config.jsonLd ?? null);
}

export function resetDefaultSeo() {
  applyPageSeo({
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    canonicalUrl: `${LIVE_APP_URL}/`,
    ogType: 'website',
    ogImage: DEFAULT_OG_IMAGE,
    jsonLd: null,
  });
}
