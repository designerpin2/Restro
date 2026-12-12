# Engineering Rules, Standards & AI Boundaries — KasaQR (`https://kasaqr.in`)

This document governs how code is written, maintained, reviewed, and extended across KasaQR (`https://kasaqr.in`). All contributors and AI coding assistants must follow these rules strictly.

---

## 1. What We Do (Mandatory Standards)

1. **Canonical Domain Everywhere (`https://kasaqr.in`)**:
   - Every public link, canonical URL, OpenGraph URL, QR poster URL, sitemap entry, and documentation reference must use `https://kasaqr.in`.
   - Legacy domains (`kasaqr.vercel.app`, `restro-pink-chi.vercel.app`, `resto-public-chi.vercel.app`) are auto-upgraded via `sanitizeHttpUrl()` in `src/firebase.ts` and must never be reintroduced in UI or metadata.
2. **Mobile-First, Zero-Friction UX**:
   - Design for Indian mobile browsers first (touch targets `≥ 44px`, `16px` mobile inputs to prevent iOS Safari zoom, `overflow-x: clip`, no horizontal scroll).
   - Never add login walls to public customer ordering (`https://kasaqr.in/<slug>/menu`).
3. **Strict Form & Phone Validation**:
   - All phone inputs (Homepage onboarding, Checkout Drawer, Order mutations) must use `src/utils/validation.ts` enforcing 10-digit Indian mobile numbers starting with `6`, `7`, `8`, or `9` (`^[6-9]\d{9}$`).
4. **PII Isolation & Verified Role Enforcement**:
   - Keep raw customer phone numbers exclusively in `/orderContacts/{orderId}` and private restaurant emails in `/restaurants/{id}/private/settings`.
   - Keep onboarding lead PII (owner phone, email, private telecaller notes) strictly inside Super-Admin-only `/onboardingLeads/{leadId}`, and expose ONLY PII-free progress fields in `/onboardingTrackers/{trackingCode}` (public `get` by unguessable code only; no public `list`).
   - Never expose raw phone numbers in `/orders/{orderId}` (store masked phone + SHA-256 `phoneHash` only).
   - Require verified Firebase Auth (`email_verified == true`) for all Restaurant Admin, Kitchen, and Super Admin mutations.
   - Always preserve **Dual Lead Capture** on the homepage onboarding form: keep the live Google Apps Script telecaller webhook running in parallel (`Promise.allSettled`) with Firestore `/onboardingLeads` + `/onboardingTrackers` writes.
5. **Lightweight Firestore Documents**:
   - Store uploaded dish images, promo banners, and story covers in dedicated media collections (`/restaurants/{id}/dishMedia/{mediaId}`, `/storyMedia/{mediaId}`) with client-side compression (`≤ 460–500 KB`) instead of embedding raw megabyte data URLs inside menu or story list documents.
6. **Memory & Documentation Hygiene**:
   - Update `Memory.md` on every feature change, bug fix, or architectural update so file status and project history stay current.
7. **Verification Before Shipping**:
   - Always run TypeScript type-checking (`npm run lint` / `tsc --noEmit`) and production build (`npm run build` / `vite build`) before concluding any code change.

---

## 2. What We Are Going To Do (Upcoming Planned Practices)

1. **Dedicated Security Audit & Hardening Pass (Next Priority)**:
   - Audit all `/api/*` endpoints and `server.ts` routes for auth enforcement, input validation, rate limiting, and removal/decommissioning of unused legacy endpoints (`api/generate-promo.ts`, legacy in-memory REST routes in `server.ts`).
   - Audit `RichTextEditor.tsx` and `StoryDetailView.tsx` HTML allowlist sanitization against XSS edge cases and untrusted `href` protocols (`javascript:`, `data:`).
   - Run and expand `firestore.rules.test.ts` covering all newly added collections (`specials`, `stories`, `storyMedia`) and multi-dish promo orders.
   - Add HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) in `vercel.json`.
2. **Real Payment Verification & Kitchen Hardware**:
   - Integrate verified UPI/Card gateway callbacks (Razorpay / Cashfree) before releasing paid orders to KDS.
   - Add thermal ESC/POS KOT printing and WhatsApp Business Cloud API notifications.
3. **Automated Sitemap Generation**:
   - Dynamically include published `https://kasaqr.in/stories/<slug>` URLs and active outlet URLs in sitemap generation for faster Google & Bing indexing.

---

## 3. What We Avoid (Strict Prohibitions)

1. **No Unsolicited AI Features or Copy Generators**:
   - Do **NOT** add AI Story Writers ("AI SEO Story Assistant"), AI Promo Studios, AI Brand Cover Generators, or generic chatbots/assistants. Our in-house writers write Stories manually and upload featured artwork directly; Restaurant Admins upload promo banners directly.
2. **No `window.fetch` on `data:` URLs**:
   - Never pass `data:image/...` strings to `fetch()` (browser extensions intercept `window.fetch` and throw `TypeError: Failed to fetch`). Always use pure in-memory `atob` → `Uint8Array` → `Blob` decoding (`dataUrlToFile` in `src/utils/promoBannerCanvas.ts`).
3. **No Analytics Trackers in Dev/Preview Environments**:
   - Never fire Google Tag Manager or Microsoft Clarity scripts on `localhost` or preview hosts (`*.run.app`). Only inject them when `location.hostname` is `kasaqr.in` or `www.kasaqr.in`.
4. **No Inline Styles, Separate CSS Files, or Unsafe DOM Injection**:
   - Use Tailwind CSS v4 utility classes (`src/index.css` only). Avoid inline `style={{}}` except where strictly required for dynamic print/positioning values.
   - Avoid `window.alert`, `window.confirm`, `window.prompt`, or `window.open` (breaks iframe & mobile UX); use accessible in-app modals, inline confirmation controls, and native `<a href="https://wa.me/..." target="_blank" rel="noopener noreferrer">` links for WhatsApp dispatches.
   - Never render untrusted user HTML via raw un-sanitized `dangerouslySetInnerHTML`.
5. **No Editable Status Dropdowns in Order History**:
   - Restaurant Admin **Order History** (`/<slug>/admin/order-history`) must remain strictly read-only; live ticket transitions belong exclusively in the Kitchen Display System (KDS).
6. **No Hardcoded Secrets or Client API Key Prompts**:
   - Never commit `.env`, API keys, or service account credentials. Keep `GEMINI_API_KEY` server-side in `process.env` only. Never build UI modals asking users to paste API keys.
7. **No Direct `package.json` Overwrites or Unvetted Dependency Bloat**:
   - Do not install heavy external packages when clean native Web APIs or existing libraries suffice.

---

## 4. Approved Libraries & Dependency Policy

| Library | Approved Use | Avoid Replacing With |
| :--- | :--- | :--- |
| `react` (`19.x`) & `react-dom` | Core UI & state hooks | Class components or external state frameworks (Redux/MobX) unless complexity demands it |
| `tailwindcss` v4 (`@tailwindcss/vite`) | All layout, spacing, color, and print styling | Styled-components, Sass, CSS Modules, or Bootstrap |
| `firebase` (`13.x`) | Firebase Auth & Cloud Firestore (Enterprise) | Client-side raw REST calls to Firestore or custom local auth |
| `lucide-react` | All UI icons | Mixing multiple icon packs (FontAwesome, Material Icons) |
| `motion` | Subtle transitions & modal/drawer animations | Heavy animation suites (GSAP/Lottie) |
| `qrcode.react` | High-contrast scannable SVG/Canvas QR posters | External QR image APIs (`api.qrserver.com`) that fail offline |
| `express` / `tsx` | Local dev server (`server.ts`) & shared handlers | Mounting Express inside `vite.config.ts` |
| `@google/genai` | Server-side `/api/scan-menu` pamphlet OCR only | Calling Gemini SDK directly from browser code |

---

## 5. Error Handling Standards

1. **Global React Resilience (`ErrorBoundary.tsx`)**:
   - Wrap the root `<App />` in `ErrorBoundary` so unexpected render exceptions show a clean recovery screen instead of a white page.
2. **Firestore Error Diagnostics (`handleFirestoreError` in `src/firebase.ts`)**:
   - Every Firestore write/read failure logs structured JSON (`operationType`, `path`, sanitized `authInfo`, error message) to aid rule debugging without exposing raw secrets to end users.
   - Optimistic UI mutations (such as KDS ticket status changes) automatically retry once with a refreshed Firebase ID token (`getIdToken(true)`) on auth expiration and surface dismissible inline error banners on persistent failure.
3. **Network & `fetch` Hardening**:
   - Always check `navigator.onLine === false` before firing non-essential background fetches or form webhooks.
   - Always attach an `AbortController` timeout and abort in `useEffect` cleanup (see `syncClock` in `useLiveOrders.ts`).
   - Never chain a second redundant same-origin `fetch('/')` inside a `catch` block when the first same-origin `fetch('/api/time')` already threw a network error.
4. **Browser Extension Noise Suppression**:
   - Both `index.html` and `src/main.tsx` filter `error` and `unhandledrejection` events whose filename or stack originates in `chrome-extension://` so third-party browser extensions (e.g., adblockers, analytics extensions) cannot crash or pollute KasaQR runtime telemetry.
5. **User-Facing Validation Messages**:
   - Validation errors (e.g., invalid 10-digit Indian mobile number, duplicate story slug, image >500 KB) must appear inline next to the field in clear, actionable plain English.

---

## 6. Boundaries for AI (Coding Agents & Runtime AI Features)

### 6.1 Runtime AI Boundaries (Inside the Product)
- **Allowed**: Server-side Printed Menu Pamphlet Scanner (`/api/scan-menu`) — strictly opt-in for authenticated Restaurant Admins & Super Admins, verified via Firebase ID token before calling Gemini Vision with server-side `GEMINI_API_KEY`.
- **Forbidden**: AI blog/story writers, AI promo banner designers, AI brand cover generators, customer-facing chatbots, or automated AI order modifications. All marketing copy, Stories articles, and promotional banners are authored and uploaded by humans.

### 6.2 AI Coding Assistant Boundaries (During Development)
- **Must Follow**:
  - Read existing files before editing; make surgical edits rather than rewriting unrelated working modules.
  - Keep `https://kasaqr.in` as the sole production domain across code, SEO metadata, and docs.
  - Preserve all existing working features (Google Apps Script onboarding webhook, Bing verification, Stories RichTextEditor, Daily Specials multi-dish + OfferReviewModal + Order History promo tags, 10-digit Indian phone validation) when adding new capabilities.
  - Update `Memory.md` whenever files are added, modified, or retired.
  - Never deploy or alter Firestore rules without verifying field whitelists and role guards.
- **Must Never Do**:
  - Never invent mock/fake backend data for real integrations (Google Apps Script webhook, Firebase Auth, Firestore).
  - Never send test submissions to the live Google Apps Script webhook URL (`https://script.google.com/macros/s/...`) during development or testing.
  - Never expose internal platform IDs, raw secrets, or AI branding inside the KasaQR user interface.
  - Never start long-running dev server processes manually in shell commands (`npm run dev`, `node server.ts`).
