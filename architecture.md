# System Architecture — KasaQR (`https://kasaqr.in`)

This document defines the application flows, system architecture, repository folder & file structure, and technology stack powering **KasaQR** at `https://kasaqr.in`.

---

## 1. High-Level System Architecture

```
+----------------------------------------------------------------------------------+
|                             CLIENT LAYER (React 19 SPA)                          |
|  Hosted on Vercel (https://kasaqr.in)  ·  Vite 8 Bundle  ·  Tailwind CSS v4      |
|                                                                                  |
|  +------------------+  +-------------------+  +---------------+  +------------+  |
|  | Public Marketing |  | Outlet Storefront |  | Kitchen (KDS) |  | Admin / SA |  |
|  | /  &  /stories   |  | /<slug>/menu      |  | /<slug>/      |  | /admin &   |  |
|  |                  |  | /<slug>/track     |  | kitchen       |  | /super-    |  |
|  +--------+---------+  +---------+---------+  +-------+-------+  | admin      |  |
|           |                      |                    |          +-----+------+  |
|           +----------------------+--------------------+----------------+         |
|                                  |                                               |
|            +---------------------+----------------------+                        |
|            | Custom State Hooks (Firestore Realtime)    |                        |
|            |  - useLiveOrders.ts                        |                        |
|            |  - useDailySpecials.ts                     |                        |
|            |  - useStories.ts                           |                        |
|            |  - useOnboarding.ts                        |                        |
|            +-----+-------------------------------+------+                        |
+------------------|-------------------------------|-------------------------------+
                   |                               |
     Firestore Long-Polling (XHR)           HTTPS REST / Webhook
     & Firebase Auth SDK                           |
                   |                               +-------------------------------+
                   v                               v                               v
+-----------------------------------+  +------------------------+   +-----------------------------+
|         FIREBASE PLATFORM         |  |   SERVERLESS / NODE    |   |    EXTERNAL INTEGRATIONS    |
|  Project: fine-surfer-f8spf       |  |   (Vercel /api/* &     |   |                             |
|                                   |  |    Express server.ts)  |   | - Google Apps Script        |
|  - Firebase Authentication        |  |                        |   |   Onboarding Webhook        |
|    (Email/Pass, Email Link,       |  | - GET  /api/time       |   | - Google Tag Manager &      |
|     Google OAuth)                 |  | - POST /api/scan-menu  |   |   Microsoft Clarity         |
|  - Cloud Firestore (Enterprise)   |  |   (Gemini Vision proxy)|   |   (prod kasaqr.in only)     |
|    with hardened firestore.rules  |  | - POST /api/contact    |   | - Bing Webmaster            |
|    & PII-isolated collections     |  | - POST /api/generate-  |   |   (/BingSiteAuth.xml)       |
|                                   |  |   promo (legacy/admin) |   |                             |
+-----------------------------------+  +------------------------+   +-----------------------------+
```

---

## 2. Core Application Flows (AppFlow)

### 2.1 Public Marketing & Onboarding Flow (`https://kasaqr.in/`)
1. Visitor lands on `https://kasaqr.in/`. `routes.ts` resolves root `/` (without `?restaurant`/`?table`/`?mode`) to `HomePage`.
2. `seoMeta.ts` applies homepage SEO metadata; `index.html` provides canonical tags, OpenGraph/Twitter preview (`https://kasaqr.in/og-image.png`), JSON-LD (`SoftwareApplication` + `FAQPage`), and Bing verification meta tag.
3. Visitor fills **"Get Started in 15 Minutes"** form:
   - `validation.ts` validates the 10-digit Indian mobile number (`^[6-9]\d{9}$`, strips `+91`/`0` paste prefixes) plus outlet name, owner name, and email.
   - Offline check runs before invoking `fetch`.
   - Submits in parallel (`Promise.allSettled`):
     1. `POST` (`mode: 'no-cors'`, `Content-Type: 'text/plain'`) to the Google Apps Script webhook URL for the telecaller/operations spreadsheet.
     2. `submitPublicOnboardingLead()` atomic `writeBatch` creating `/onboardingLeads/{leadId}` (private CRM record) and `/onboardingTrackers/{trackingCode}` (PII-free live progress tracker).
   - Renders confirmation summary with copyable text AND the restaurant's unique live tracking link (`https://kasaqr.in/onboarding/<trackingCode>`).
4. **Super Admin Onboarding Execution (`/super-admin/onboarding` & Global 80% Add Restaurant Overlay)**:
   - Super Admin reviews full lead details (restaurant, owner, phone, location, layout/tables, submitted email, and editable `configuredAdminEmail`), updates telecaller notes/stages, checks off the 5-step Go-Live checklist, converts a lead into a live outlet (with `Pure Veg` / `Non-Veg` / `Both` dietary type) on `https://kasaqr.in/<slug>/menu`, and taps **Mark Live + Send Welcome on WhatsApp** (`https://wa.me/91...`).
   - Clicking the top-right **Add Restaurant** CTA from any Super Admin page opens `SuperAdminAddRestaurantOverlay` (80% width, left-to-right slide-over) with a 2-step onboarding wizard (**Step 1: Onboard New Restaurant** → **Step 2: Add Dish to the Menu**).
   - Every stage/checklist/public-note change atomically syncs `/onboardingTrackers/{trackingCode}` so the owner sees live updates at `https://kasaqr.in/onboarding/<trackingCode>` (revealing the **Your Outlet is Live** section at 100% with new-tab **Open Menu** and **Staff Login** links) and inside `RestroAdminView`.
5. Visitor can browse `/stories` → `/stories/<slug>` (`StoriesIndexView` → `StoryDetailView`) or inspect any live partner outlet menu.

### 2.2 Guest QR Ordering & Offer Review Flow (`https://kasaqr.in/<slug>/menu`)
1. Guest scans a table or counter QR code (`https://kasaqr.in/<slug>/menu?table=4` or `?mode=street` / `?mode=takeaway`).
2. `parseLocationRoute()` extracts `restaurantSlug`, `fulfillment`, and `table`. `useLiveOrders` streams the outlet document from Firestore; `useDailySpecials` streams active promo banners and hydrates `dishMedia:<id>` images.
3. **Standard Ordering Path**:
   - Guest taps a dish → `MenuItemModal` opens for plate size, spice level, Desi Ghee, modifiers, and notes → adds to local cart state.
4. **Daily Special / Promo Offer Path**:
   - Prominent hero promo card renders in the top-right corner of the storefront hero.
   - Guest clicks CTA (e.g., `Order Now`) → `OfferReviewModal` opens, displaying the admin-configured offer details, pricing, promo badge (`Offer`, `Combo`, `B1G1`), and all linked dishes (`linkedDishIds`, 1–12 items).
   - Guest reviews quantities and adds the promo items to the cart (stamped with `promoTag` and `promoBannerId`) or jumps straight to Checkout.
5. **Checkout & Atomic Order Creation (`CheckoutDrawer` → `useLiveOrders.placeOrder`)**:
   - Validates 10-digit Indian mobile (`isValidIndianMobile`), guest name, and table/fulfillment details.
   - Computes SHA-256 `phoneHash` and masked phone (`******1234`) in-browser via Web Crypto API.
   - Runs a Firestore transaction/batch:
     1. Atomically increments `/counters/global.nextToken`.
     2. Writes PII-free order doc to `/orders/{orderId}` (`status: 'placed'`, `createdAt: serverTimestamp()`).
     3. Writes raw phone doc atomically to `/orderContacts/{orderId}` (enforced by `existsAfter` in `firestore.rules`).
   - Saves order ID into `localStorage` (`kasa_my_order_ids`) and navigates to `/<slug>/track`.

### 2.3 90-Second Cancel Window & Kitchen Display Flow (`/<slug>/kitchen`)
1. `useLiveOrders` synchronizes a UTC clock offset via `GET /api/time` on mount (throttled to every 5 minutes on tab wake-up, with AbortController & offline guard).
2. For the first **90 seconds** after `createdAt`:
   - Guest sees a live countdown on `LiveOrderTracker` and can self-cancel (`status: 'cancelled'`).
   - Kitchen sees a lock indicator on the ticket (`orderTiming.ts`).
3. Once verified outlet staff sign in at `/<slug>/login`, `KitchenDisplayView` unlocks:
   - Live tickets progress through `placed` → `preparing` → `ready` → `completed`.
   - New orders trigger a Web Audio chime (`sound.ts`).
   - Marking **Ready** triggers a guest ping (`screen` / WhatsApp / SMS); `LiveOrderTracker` alerts the guest in real time.
   - Completed column displays today's total count, retains the 4 latest tickets on screen, and auto-hides older completed tickets after 2 minutes while preserving 100% in Admin Order History.

### 2.4 Restaurant Admin & Super Admin Flows
1. **Authentication**: Firebase Auth (Email+Password, Email Link, Google OAuth) verifies `email_verified == true`. `useLiveOrders` resolves role & outlet scope by checking bootstrapped owners, `/admins/{uid}`, `/adminEmails/{email}`, and `/restaurants/{id}/private/settings`.
2. **Media Uploads**: Dish photos, Daily Special banners, and Story featured images are resized & compressed in-browser (`promoBannerCanvas.ts` using pure in-memory `atob` → `Uint8Array` → `Blob`, zero `window.fetch` calls) to ≤460 KB and stored in `/restaurants/{id}/dishMedia/{mediaId}` or `/storyMedia/{mediaId}` so primary list documents stay fast and well under Firestore's 1 MB document limit.
3. **Stories CMS**: Super Admin creates/edits articles in `/super-admin/stories` with `RichTextEditor`, manual featured image upload, and SEO fields; published articles immediately appear on `https://kasaqr.in/stories/<slug>`.

---

## 3. Folder & File Structure

```text
/
├── index.html                        # Entry HTML: SEO meta, JSON-LD, Bing meta, prod-only GTM/Clarity, extension error guards
├── vercel.json                       # Vercel SPA rewrites excluding /api, /assets, /BingSiteAuth.xml, /robots.txt, /sitemap.xml
├── vite.config.ts                    # Vite 8 + React + Tailwind v4 plugin + src/assets build copy hook
├── package.json                      # Dependencies & scripts (dev: tsx server.ts, build: vite build, lint: tsc --noEmit)
├── tsconfig.json                     # TypeScript compiler configuration
├── eslint.config.js                  # ESLint configuration (including @firebase/eslint-plugin-security-rules)
├── firebase-applet-config.json       # Firebase client config (projectId, authDomain, firestoreDatabaseId)
├── firebase-blueprint.json           # Firestore schema blueprint
├── firestore.rules                   # Deployed default-deny Firestore security rules
├── firestore.rules.test.ts           # Security rule unit tests
├── server.ts                         # Express + Vite middleware dev server & API endpoints (/api/time, /api/scan-menu, etc.)
├── metadata.json                     # App metadata & capabilities
├── PRD.md                            # Legacy PRD v1.0 (archived baseline)
├── PRD_v2.md                         # Current PRD v2.0 (https://kasaqr.in)
├── architecture.md                   # System architecture, AppFlow, folder map & tech stack (this file)
├── rules.md                          # Engineering rules, libraries, error handling & AI boundaries
├── phases.md                         # 4-phase project roadmap & current phase tracker
├── design.md                         # Visual design system, brand/color/font tokens & typography hierarchy
├── Memory.md                         # Living project memory, changelog & file-by-file status log
├── security_spec.md                  # Firestore security invariants & adversarial test matrix
│
├── api/                              # Vercel Serverless Functions (production parity with server.ts)
│   ├── time.ts                       # GET  /api/time — authoritative UTC server timestamp
│   ├── scan-menu.ts                  # POST /api/scan-menu — Gemini Vision menu pamphlet OCR proxy
│   ├── contact.ts                    # POST /api/contact — legacy contact endpoint
│   └── generate-promo.ts             # POST /api/generate-promo — legacy promo API endpoint (unused in current UI)
│
├── server/                           # Shared server-side request handlers imported by server.ts & api/*
│   ├── scanMenuHandler.ts            # Firebase ID token verification + Gemini Vision extraction logic
│   ├── contactHandler.ts             # Contact form payload validation & mail dispatch helper
│   └── generatePromoHandler.ts       # Legacy server promo generation handler
│
├── public/                           # Static public assets served at root on https://kasaqr.in
│   ├── BingSiteAuth.xml              # Bing Webmaster verification XML
│   ├── robots.txt                    # Search engine crawl directives
│   ├── sitemap.xml                   # XML sitemap for https://kasaqr.in
│   ├── favicon.ico / favicon.png     # Browser tab favicons
│   ├── og-image.png                  # 1200x630 OpenGraph / Twitter social preview card
│   └── assets/aistudio/              # Brand logos, favicon PNG, social preview, and uploaded static assets
│
└── src/
    ├── main.tsx                      # React root mount, ErrorBoundary wrapper, chrome-extension error/rejection guards
    ├── App.tsx                       # Central router shell, state orchestration, portal switching & SEO sync
    ├── index.css                     # Tailwind v4 @import, @theme fonts, mobile 16px input guard, print CSS
    ├── firebase.ts                   # Firebase App/Auth/Firestore init (forceLongPolling), URL helpers (LIVE_APP_URL=https://kasaqr.in)
    │
    ├── types/
    │   └── order.ts                  # Core TypeScript domain models (Restaurant, MenuItem, CartItem, Order, DailySpecialBanner, StoryArticle, etc.)
    │
    ├── data/
    │   ├── menu.ts                   # Default menu categories & seed menu items
    │   └── seedData.ts               # Initial sample outlet/restaurant seed templates
    │
    ├── hooks/
    │   ├── useLiveOrders.ts          # Master Firestore realtime store (restaurants, orders, auth, clock sync, CRUD mutations)
    │   ├── useDailySpecials.ts       # Realtime Daily Specials CRUD + dishMedia compression/hydration
    │   ├── useStories.ts             # Realtime Stories CMS CRUD + storyMedia compression/hydration
    │   └── useOnboarding.ts          # Dual lead capture batch writer, Super Admin onboarding CRM CRUD, public & outlet tracker listeners
    │
    ├── utils/
    │   ├── routes.ts                 # Clean URL parser & builder (/, /stories, /onboarding/<code>, /<slug>/menu, /admin, /super-admin)
    │   ├── onboarding.ts             # Pipeline stages, 5-step Go-Live checklist, stalled detection, tracking code & WhatsApp Welcome builders
    │   ├── validation.ts             # Strict Indian 10-digit mobile validator (^[6-9]\d{9}$), UPI VPA validator & input normalizers
    │   ├── upi.ts                    # NPCI exact-amount upi://pay QR URI generator & payment status label helper
    │   ├── leadBulkImport.ts         # Sample .xlsx template generator & strict Excel/CSV lead format validator ("Try again.")
    │   ├── seoMeta.ts                # Runtime <title>, meta, canonical, OG/Twitter & JSON-LD updater
    │   ├── orderTiming.ts            # Server-clock-adjusted 90s cancel window & elapsed timer calculations
    │   ├── promoBannerCanvas.ts      # In-memory dataUrlToFile (no fetch) & client image compression helper
    │   ├── salesReport.ts            # Period aggregation, P&L calculation, top dishes & CSV export
    │   ├── restaurantDeletion.ts     # 30-day soft-delete countdown & lifecycle helpers
    │   ├── format.ts                 # INR currency formatting, date/time formatting & phone masking
    │   └── sound.ts                  # Web Audio API chimes for Kitchen alerts & Guest Ready pings
    │
    └── components/
        ├── HomePage.tsx              # Public marketing homepage + dual-capture Google Sheet & Firestore onboarding form
        ├── KasaQrLogo.tsx            # Official KasaQR brand logo component (light/dark tones, sm/md/lg)
        ├── PublicOnboardingTrackerView.tsx # Public PII-free live onboarding progress page (https://kasaqr.in/onboarding/<code>)
        ├── CustomerMenuView.tsx      # Public outlet storefront + top-right Daily Specials hero showcase
        ├── OfferReviewModal.tsx      # Customer pop-up to review Daily Special / Combo / B1G1 offers before ordering
        ├── MenuItemModal.tsx         # Dish customization modal (plate size, spice, Desi Ghee, modifiers)
        ├── CheckoutDrawer.tsx        # Slide-over cart, fulfillment selector, Indian mobile validation & order submit
        ├── LiveOrderTracker.tsx      # Real-time order status tracker, 90s cancel button & phone-hash history
        ├── OrderItemListInline.tsx   # Shared line-item renderer with inline promo tags (Offer/Combo/B1G1)
        ├── DietIcon.tsx              # Indian FSSAI-style Veg / Non-Veg square-dot icon
        ├── PublicKitchenShowcase.tsx # Read-only kitchen showcase shown to unauthenticated guests
        ├── KitchenDisplayView.tsx    # Authenticated 4-column Kitchen Display System (KDS)
        ├── RestroAdminLoginView.tsx  # Outlet-scoped staff login screen
        ├── RestroAdminView.tsx       # 7-tab Restaurant Admin dashboard + live onboarding progress banner
        ├── DailySpecialsManager.tsx  # Promo & Chef Recommendations CRUD (multi-dish linking, promoTag, manual upload)
        ├── MenuCategoriesManager.tsx # Outlet category CRUD modal/manager
        ├── CategorySelectField.tsx   # Structured category selector input
        ├── DishImageUploadField.tsx  # Validated ≤500 KB dish image uploader
        ├── MenuPamphletScanner.tsx   # Opt-in AI printed menu pamphlet scanner (/api/scan-menu)
        ├── SalesReportPanel.tsx      # Interactive sales analytics & CSV download
        ├── QrPitchStudio.tsx         # Printable bulk Table QR (1–100) & Counter standee poster studio
        ├── SuperAdminLoginView.tsx   # Platform Super Admin login screen
        ├── SuperAdminView.tsx        # 8-tab Super Admin console with responsive mobile bar & global Add Restaurant CTA
        ├── SuperAdminAddRestaurantOverlay.tsx # Global 80% left-to-right 2-step outlet onboarding + Map Dishes overlay
        ├── SuperAdminOnboardingPanel.tsx  # Phase 1 Onboarding & Leads Hub (Grid/Table/List <table>, 80% overlay, Bulk Upload, WhatsApp Welcome)
        ├── SuperAdminRestaurantDrawer.tsx # Outlet details drawer (username, customUrl, emails, UPI, mode)
        ├── SuperAdminRestaurantViews.tsx  # Outlet cards/table views with direct https://kasaqr.in links
        ├── SuperAdminDishCatalogPanel.tsx # Cross-outlet dish publisher
        ├── SuperAdminStoriesPanel.tsx     # Super Admin Stories CMS (RichTextEditor + manual cover upload)
        ├── RichTextEditor.tsx        # Full WYSIWYG rich-text editor (headings, alignment, lists, quotes, links)
        ├── StoriesIndexView.tsx      # Public /stories blog index page
        ├── StoryDetailView.tsx       # Public /stories/<slug> reader page with safe HTML rendering
        └── ErrorBoundary.tsx         # Global React runtime error fallback UI
```

---

## 4. Technology Stack

| Layer | Technology | Version / Notes |
| :--- | :--- | :--- |
| **UI Framework** | React + React DOM | `19.0.1` (functional components & hooks) |
| **Language** | TypeScript | `7.0.2` (strict typechecking via `tsc --noEmit`) |
| **Build Tool & Bundler** | Vite | `8.3.0` (`@vitejs/plugin-react` `6.1.1`) |
| **Styling** | Tailwind CSS v4 | `4.3.3` via `@tailwindcss/vite` (`@import "tailwindcss";`) |
| **Icons & Motion** | `lucide-react`, `motion` | `0.546.0` / `12.23.24` (60% & 80% slide-over drawers, KDS transitions) |
| **QR Code Generation** | `qrcode.react` | `4.2.0` (SVG/Canvas crisp print Table QRs & dynamic exact-amount UPI QRs) |
| **Spreadsheet Import/Export** | `xlsx` | Client-side `.xlsx` sample sheet generation & strict `.xlsx`/`.xls`/`.csv` bulk lead parsing |
| **Database & Auth** | Firebase JS SDK (`firebase`) | `13.4.0` (Auth + Cloud Firestore Enterprise with `experimentalForceLongPolling: true`, `useFetchStreams: false`) |
| **Backend / Dev Server** | Express + `tsx` + `ws` | `express 4.21.2`, `tsx 4.21.0` (port 3000 in dev; Vercel Serverless Functions in `api/*` for production) |
| **AI Menu OCR (Opt-in)** | `@google/genai` | `3.7.0` (server-side only in `/api/scan-menu` with `GEMINI_API_KEY`) |
| **Onboarding Webhook** | Google Apps Script | `POST` (`no-cors`, `text/plain`) to live spreadsheet webhook |
| **Hosting & DNS** | Vercel | Production domain `https://kasaqr.in` with SPA rewrites (`vercel.json`) |
| **SEO & Analytics** | GTM, Microsoft Clarity, Bing Webmaster | GTM (`GTM-5W4J5BSG`) & Clarity (`zqoouercwi`) loaded strictly on `kasaqr.in`; Bing verified via `/BingSiteAuth.xml` |
