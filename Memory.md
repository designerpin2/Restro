# Project Memory & Living File Registry — KasaQR (`https://kasaqr.in`)

> **Maintenance Rule:** Update this `Memory.md` file on **every prompt** that introduces a feature, modifies behavior, fixes a bug, changes a route/schema, or adds/removes a file. Always record the live domain as `https://kasaqr.in`.

---

## 1. Current Project Snapshot

- **Product:** KasaQR — Commission-Free QR Menu Ordering, Live Kitchen Display & Stories Platform
- **Production Domain:** `https://kasaqr.in` (Vercel hosting with `vercel.json` SPA rewrites)
- **Firebase Project:** `fine-surfer-f8spf`
- **Firestore Database ID:** `ai-studio-kasaqrcafecounte-37afcee3-527a-43d2-bafd-28cf291357a8`
- **Bootstrapped Super Admins:** `designerpin2@gmail.com`, `mahishika.digital@gmail.com`
- **Onboarding Webhook (Dual Capture):** `https://script.google.com/macros/s/AKfycbxIhfiTvKaCudB8aJoGNnG833fl7I6V692QsMpe-G8aF7t-Whot0u7Y7ZjzXGbUwVOp/exec` (runs in parallel with Firestore `/onboardingLeads` + `/onboardingTrackers`)
- **Active Roadmap Phase:** **Super Admin Business Plan — Phase 1 Completed (Ready for User Review & Testing)** → **Phase 2 (Subscriptions & Plans) Up Next** (Security Vulnerability Audit scheduled in Phase 3).
- **Build & Typecheck Health:** `npm run build` (`vite build`) and `npm run lint` (`tsc --noEmit`) verified after Phase 1 implementation.

---

## 2. Chronological Memory Log (What We Have Done)

### 2026-12-12 — Fixed `auth/unauthorized-continue-uri` During Restaurant & Super Admin Login
- Exported `FIREBASE_AUTH_DOMAIN` (`fine-surfer-f8spf.firebaseapp.com`) from `src/firebase.ts`.
- Added automatic 3-tier `auth/unauthorized-continue-uri` fallback in `src/hooks/useLiveOrders.ts` (`window.location.origin` → canonical `https://kasaqr.in` → Firebase default `fine-surfer-f8spf.firebaseapp.com`):
  - `sendEmailVerification` (register, unverified sign-in, and resend) tries the current origin first, falls back to `https://kasaqr.in/<slug>/login` (confirmed authorized), and finally falls back to bare `sendEmailVerification(user)` so verification never fails on unlisted hostnames (`www.kasaqr.in`, `*.vercel.app`, `localhost`, or new preview URLs).
  - `sendSignInLinkToEmail` (Email OTP login) cascades from the current origin → `https://kasaqr.in/<slug>/login` → `https://${FIREBASE_AUTH_DOMAIN}/`, while `completeEmailOtpSignIn` extracts `oobCode` from direct or nested action links so pasting the email link signs in immediately.
- Updated `RestroAdminLoginView.tsx` and `SuperAdminLoginView.tsx` to display clear copy-paste instructions on fallback OTP links and map `auth/unauthorized-continue-uri` with a direct link to Firebase Authorized Domains settings.

### 2026-12-12 — Direct UPI ID (0% Fee), 60% Left-to-Right Hamburger Drawer, Pure Veg Fix, Map Dishes Tab & Leads Grid/Table/List + Bulk Upload
- **Phase 1 Add-On — Direct UPI ID Payments (0% Fee)**:
  - Added `upiId` & `upiPayeeName` on `Restaurant`, `VenueSettings`, and `OnboardingLead` (`src/types/order.ts`, `firebase-blueprint.json`, `firestore.rules`, `useLiveOrders.ts`, `useOnboarding.ts`), plus `PaymentStatus = 'paid' | 'pending_verification' | 'pay_at_counter'`, `upiRefLast4`, and `paymentVerifiedAt` on `Order`.
  - Created `src/utils/upi.ts` (NPCI `upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...` deep-link builder & payment status labels) and UPI VPA validation helpers in `src/utils/validation.ts`.
  - Upgraded `CheckoutDrawer.tsx` to render a live dynamic exact-amount UPI QR (`QRCodeSVG`), mobile UPI app deep-link, copyable VPA, and optional last-4-digit UTR input (`"I've Paid · Send to Kitchen"`).
  - Added 1-click **`Confirm Paid`** action (`confirmOrderPayment` in `useLiveOrders.ts` + dedicated `firestore.rules` update path) in `KitchenDisplayView.tsx` and `RestroAdminView.tsx` (Order History), plus a **Direct UPI Collection (0% Fee)** settings card in `RestroAdminView.tsx`, `SuperAdminAddRestaurantOverlay.tsx`, and `SuperAdminOnboardingPanel.tsx`.
  - Updated `LiveOrderTracker.tsx` to show `Payment Confirmed`, `UPI · Awaiting Kitchen Verification` (+ `UTR ••••XXXX`), or `Pay at counter`.
- **Responsive Hamburger Menu (60% Left-to-Right) & Responsive Sweep**:
  - Placed a Hamburger Menu button directly beside `<KasaQrLogo />` in both `App.tsx` and `HomePage.tsx` opening a **60% width (`w-[60vw]`) left-to-right slide-over navigation drawer** with contextual Super Admin, Restaurant Admin, and Kitchen navigation.
  - Fixed responsive overflow and layout spacing across `SuperAdminView.tsx`, `RestroAdminView.tsx`, `CustomerMenuView.tsx`, and `SuperAdminOnboardingPanel.tsx`.
- **Add Restaurant Step 2 — `"Map Dishes to Restaurant"` Tab**:
  - Added a 3rd tab **`Map Dishes to Restaurant`** alongside `Add Dish Manually` and `Scan Printed Menu Card` in `SuperAdminAddRestaurantOverlay.tsx`, enabling search, source-outlet/category/dietary filtering, Pure Veg enforcement, and bulk mapping of existing dishes onto the active outlet.
- **Pure Veg Menu Fix**:
  - Fixed `CustomerMenuView.tsx` so outlets configured with `dietaryType: 'veg'` completely hide the **Non-Veg** filter option (rendering a `100% Pure Veg Menu` badge) and exclude non-veg dishes from the catalog.
- **Onboarding & Leads Views, 80% Left-to-Right Overlay & Excel/CSV Bulk Upload**:
  - Created `src/utils/leadBulkImport.ts` using `xlsx` (`downloadSampleLeadsExcel()` + strict `parseAndValidateLeadsSpreadsheet()` returning `"Try again."` on invalid format) and added chunked atomic `bulkCreateLeads` in `useOnboarding.ts`.
  - Added a **`Bulk Upload`** button right beside `Add Telecaller / Walk-in Lead` in `SuperAdminOnboardingPanel.tsx` with sample `.xlsx` download, upload validation (declining bad formats with `"Try again."`), and preview import.
  - Added **Grid**, **Table**, and **List (semantic `<table>`)** views on `SuperAdminOnboardingPanel.tsx`; clicking any lead opens its full command panel inside an **80% width left-to-right slide-over overlay**.
- Linted (`npx eslint firestore.rules`) and deployed updated `firestore.rules` via `DeployRules`.

### 2026-12-12 — KDS Live-Order Enter/Exit Transitions, New-Order Pulse & Dark-Surface White Logo
- Updated `src/components/KasaQrLogo.tsx` to render the official transparent white KasaQR logo (`/assets/aistudio/KasaQR_white_logo_78394a91.png`) directly whenever `tone="dark"` is used (Homepage Espresso Footer, Super Admin Login, and dark KDS header bar), removing the old white rounded pill wrapper.
- Added smooth CSS transition utility (`.kds-ticket-card`) and arrival pulse keyframes (`.kds-ticket-new-pulse`, `.kds-queue-kpi-pulse`, `.kds-live-dot-ring`) with `@media (prefers-reduced-motion: reduce)` guards in `src/index.css`.
- Upgraded `src/components/KitchenDisplayView.tsx` with `AnimatePresence mode="popLayout"` + `motion.article` (`layout="position"`) enter/exit and reflow transitions across all 4 KDS columns, live new-order detection (auto-expiring 14s pulse highlight + `"NEW"` pulsing dot indicator without pulsing historical orders on mount/outlet switch), and a pulsing `1. Incoming Queue` KPI highlight on arrival.
- Updated `design.md` and `Memory.md` with the new dark-surface logo asset and KDS motion tokens.

### 2026-12-12 — Phase 1 Onboarding UX Refinements, Global 80% 2-Step Onboarding Overlay & Dietary Type
- Built **`src/components/SuperAdminAddRestaurantOverlay.tsx`**: global **80% width left-to-right slide-over overlay** accessible from the top-right **"Add Restaurant"** CTA on **any** Super Admin page (without switching tabs) and removed the inline onboarding form from the `restaurants` tab in `SuperAdminView.tsx`.
- Added **2-step onboarding flow** inside the overlay: **Step 1 · Onboard New Restaurant** (with **Kitchen Dietary Type**: `Pure Veg`, `Non-Veg`, or `Both`) automatically transitions to **Step 2 · Add Dish to the Menu** (manual single-dish entry + `MenuPamphletScanner` bulk import + live outlet menu list).
- Upgraded `src/components/SuperAdminOnboardingPanel.tsx` with a structured **Lead Details & Admin Email Configuration** card (restaurant name, owner, mobile, location/city, service layout & tables, submitted email ID, and editable **`configuredAdminEmail`** saved to Firestore and auto-used when creating outlets), plus a `dietaryType` selector and prefilled trigger into the 80% overlay.
- Updated `src/components/PublicOnboardingTrackerView.tsx` so the **"Your Outlet is Live on kasaqr.in!"** section appears once onboarding reaches **100%** (or `live`), with both primary CTAs (**Open Menu** and **Staff Login**) opening in a **new tab** (`target="_blank" rel="noopener noreferrer"`).
- Added helper note below the Admin Email Address input in `src/components/HomePage.tsx` (`"We'll send all your onboarding details, admin login access, and live QR links to this email address."`).
- Added `dietaryType` (`'veg' | 'non_veg' | 'both'`) to `Restaurant` and `configuredAdminEmail` to `OnboardingLead` across `src/types/order.ts`, `src/hooks/useLiveOrders.ts`, `src/hooks/useOnboarding.ts`, `firebase-blueprint.json`, and `firestore.rules` (ESLint verified & deployed via `DeployRules`).

### 2026-12-12 — Super Admin Business Plan Phase 1: Onboarding Pipeline, Dual Lead Capture & Live Tracker
- Implemented **Dual Lead Capture** in `src/components/HomePage.tsx`: every "Get Started in 15 Minutes" submission runs the Google Apps Script webhook (for telecallers) AND an atomic Firestore write (`submitPublicOnboardingLead`) in parallel via `Promise.allSettled`, immediately showing the owner's live progress link (`https://kasaqr.in/onboarding/<trackingCode>`).
- Added PII-isolated Firestore collections `/onboardingLeads/{leadId}` (Super Admin only read/update/delete; atomic public create) and `/onboardingTrackers/{trackingCode}` (zero-PII public `get` by unguessable code + own-outlet admin read) in `firebase-blueprint.json` and `firestore.rules`, linted cleanly with ESLint and deployed via `DeployRules`.
- Created `src/utils/onboarding.ts` (pipeline stages, 5-step Go-Live checklist, stalled >24h helper, tracking code generator, slug suggester, and WhatsApp Welcome/Progress message builders) and `src/hooks/useOnboarding.ts` (realtime Super Admin lead CRUD + public/outlet tracker listeners).
- Built `src/components/SuperAdminOnboardingPanel.tsx` and mounted it as the primary `Onboarding & Leads` tab (`/super-admin/onboarding`) in `SuperAdminView.tsx` (hiding generic order KPIs while on the onboarding tab): 5 KPI cards, search + stage/stalled filters, manual Telecaller/Walk-in lead modal, 5-step interactive Go-Live checklist with Auto-Check Detected, 1-click Create Outlet from Lead, telecaller CRM fields + public owner status note, and **Mark Cafe Live + Send "Onboarding Complete & Welcome" on WhatsApp** (`<a href="https://wa.me/91...">` + copy fallback).
- Built `src/components/PublicOnboardingTrackerView.tsx` for `https://kasaqr.in/onboarding/<trackingCode>`, added an in-dashboard onboarding progress banner inside `src/components/RestroAdminView.tsx`, and wired `/onboarding/<trackingCode>` routing across `src/utils/routes.ts`, `src/firebase.ts`, and `src/App.tsx`.
- Updated all 6 project documentation files (`PRD_v2.md`, `architecture.md`, `rules.md`, `phases.md`, `design.md`, `Memory.md`) to reflect Phase 1 completion and the 4-phase Super Admin business roadmap on `https://kasaqr.in`.

### 2026-12-12 — Documentation Suite v2 Created
- Created `/PRD_v2.md` superseding `PRD.md` v1 with all `https://kasaqr.in` updates, Stories CMS, Daily Specials offer-review flow, onboarding webhook, Indian phone validation, and updated Firestore collections.
- Created `/architecture.md` detailing AppFlow diagrams, full folder/file tree, and tech stack.
- Created `/rules.md` documenting What We Do, What We Are Going To Do, What We Avoid, Approved Libraries, Error Handling Standards, and AI Boundaries.
- Created `/phases.md` organizing the project into 4 phases and confirming completion of Phases 1 & 2 with Phase 3 (Security Audit) next.
- Created `/design.md` documenting brand assets, dual theme system, hex color tokens, font tokens (`Fraunces`, `Poppins`, `JetBrains Mono`), typography hierarchy, and print CSS tokens.
- Created `/Memory.md` (this file) to track completed work and live file status on every prompt.

### 2026-12-12 — Fixed `TypeError: Failed to fetch` Runtime Error
- Replaced `fetch(dataUrl)` inside `src/utils/promoBannerCanvas.ts` (`dataUrlToFile`) with pure in-memory `atob` → `Uint8Array<ArrayBuffer>` → `Blob` decoding so browser extensions intercepting `window.fetch` cannot break promo/story image compression.
- Hardened `syncClock` in `src/hooks/useLiveOrders.ts` with `navigator.onLine` guard, 5s `AbortController` timeout + unmount cleanup, 5-minute `visibilitychange` throttle, and removed the redundant failing fallback `fetch('/', { method: 'HEAD' })`.
- Gated Google Tag Manager (`GTM-5W4J5BSG`) and Microsoft Clarity (`zqoouercwi`) in `index.html` to run only on `kasaqr.in` / `www.kasaqr.in` so preview/local testing never triggers blocked-tracker fetch errors.
- Added `unhandledrejection` suppression for `chrome-extension://` stacks in both `index.html` and `src/main.tsx`.
- Added offline guard (`navigator.onLine === false`) before the onboarding webhook `fetch` in `src/components/HomePage.tsx`.

### 2026-12-12 — Daily Specials Multi-Dish Offer Review & Indian Mobile Validation
- Upgraded Daily Specials & Promos (`DailySpecialsManager.tsx`, `useDailySpecials.ts`, `firestore.rules`) to support linking **1–12 dishes** (`linkedDishIds`) and custom **`promoTag`** (`Offer`, `Combo`, `B1G1`, or custom).
- Created `src/components/OfferReviewModal.tsx` so clicking a promo banner CTA (`Order Now`) opens a rich Offer Review pop-up showing full promo details and linked dishes before sending the order to checkout/kitchen.
- Added inline promo tags (`Offer`/`Combo`/`B1G1`) beside order item names in `OrderItemListInline.tsx`, Admin Order History (`RestroAdminView.tsx`), Sales Reports (`SalesReportPanel.tsx`), Kitchen Display (`KitchenDisplayView.tsx`), `CheckoutDrawer.tsx`, and `LiveOrderTracker.tsx`.
- Created `src/utils/validation.ts` enforcing strict 10-digit Indian mobile numbers (`^[6-9]\d{9}$`, stripping `+91`/`0` paste prefixes) across `HomePage.tsx`, `CheckoutDrawer.tsx`, and `useLiveOrders.ts`.
- Deployed updated `firestore.rules` to Firebase.

### 2026-12-12 — Homepage Onboarding Webhook, Bing Auth, Stories RichTextEditor & AI Cleanup
- Connected Homepage "Get Started in 15 Minutes" form (`HomePage.tsx`) to Google Apps Script webhook (`POST`, `mode: 'no-cors'`, `Content-Type: 'text/plain'`), removed `"Delivered directly to our Super Admin inbox."`, and updated CTA text to **`Request onboarding`**.
- Installed Bing Webmaster verification file at `/public/BingSiteAuth.xml`, added `<meta name="msvalidate.01" ...>` to `index.html`, and whitelisted `BingSiteAuth.xml` in `vercel.json`.
- Built `src/components/RichTextEditor.tsx` with full text alignment, headings, lists, blockquotes, links, and formatting controls for Super Admin Stories articles.
- Removed AI SEO Story Assistant, Brand Cover Generator, and AI Promo Studio per user preference (human writers & manual image uploads); hid top KPI cards on Super Admin `stories` tab.

### Earlier Milestones (Consolidated)
- **Domain Migration to `https://kasaqr.in`**: Migrated from `https://restro-pink-chi.vercel.app` → `https://kasaqr.vercel.app` → `https://kasaqr.in` across `src/firebase.ts`, `index.html`, `seoMeta.ts`, `public/robots.txt`, `public/sitemap.xml`, and all outlet/QR URL generators.
- **Brand Assets Update**: Integrated custom KasaQR logo (`KasaQrLogo.tsx` on Homepage & Admin portals), favicon, and 1200×630 social preview image (`og-image.png`).
- **Footer Attribution Link**: Linked `@mahishika.digital` in the footer to `https://mahishika.com` opening in a new tab.
- **Stories / Blog System**: Launched `/stories` and `/stories/<slug>` backed by Firestore `/stories` and `/storyMedia`.
- **Core KasaQR Platform (Phase 1)**: Multi-restaurant QR ordering, 4-column KDS, 90s cancel window, P&L, Sales Reports, Menu/Category CRUD, Dish Media, Pamphlet Scanner, Staff Teams, and Printable QR Sticker Studio.

---

## 3. Active File-by-File Status Map (What Is Working & What Each File Does)

### Root & Configuration
| File | Status | Responsibility |
| :--- | :--- | :--- |
| `index.html` | **Active / Working** | Main HTML shell: `https://kasaqr.in` SEO meta, JSON-LD, Bing meta tag, favicon, OG/Twitter tags, prod-only GTM & Clarity, `chrome-extension://` error/rejection filters. |
| `vercel.json` | **Active / Working** | Production SPA rewrite rules preserving `/api/*`, `/assets/*`, `/BingSiteAuth.xml`, `/robots.txt`, `/sitemap.xml`, favicons, and `og-image.png`. |
| `vite.config.ts` | **Active / Working** | Vite 8 + React + Tailwind v4 build config and `src/assets` copy hook. |
| `package.json` | **Active / Working** | Dependencies & npm scripts (`dev`, `build`, `lint`, `start`). |
| `server.ts` | **Active / Working** | Express + Vite middleware dev server on port 3000 (`GET /api/time`, `POST /api/scan-menu`, plus legacy routes queued for Phase 3 audit). |
| `firestore.rules` | **Active / Deployed** | Hardened default-deny Firestore security rules covering outlets, orders, PII isolation, specials, stories, and media. |
| `firebase-applet-config.json` | **Active / Working** | Firebase web app configuration pointing to `fine-surfer-f8spf`. |
| `PRD_v2.md`, `architecture.md`, `rules.md`, `phases.md`, `design.md`, `Memory.md` | **Active / Current** | Up-to-date v2 documentation suite referencing `https://kasaqr.in`. |
| `PRD.md`, `security_spec.md` | **Legacy / Reference** | v1 PRD baseline and initial Firestore security specification (to be updated in Phase 3 security audit). |

### Serverless & Server Handlers (`/api` & `/server`)
| File | Status | Responsibility |
| :--- | :--- | :--- |
| `api/time.ts` | **Active / Working** | Vercel serverless `GET /api/time` returning `{ serverNowMs }` UTC clock. |
| `api/scan-menu.ts` & `server/scanMenuHandler.ts` | **Active / Working** | Verified-admin Gemini Vision proxy for printed menu pamphlet OCR (`GEMINI_API_KEY` server-side). |
| `api/contact.ts` & `server/contactHandler.ts` | **Legacy (Audit in Phase 3)** | Previous contact endpoint superseded on homepage by Google Apps Script webhook. |
| `api/generate-promo.ts` & `server/generatePromoHandler.ts` | **Unused / Legacy (Audit in Phase 3)** | Legacy AI promo endpoint no longer called by UI after AI Promo Studio removal; scheduled for Phase 3 cleanup. |

### Core Application & Hooks (`/src`)
| File | Status | Responsibility |
| :--- | :--- | :--- |
| `src/main.tsx` | **Active / Working** | React 19 mount, `ErrorBoundary`, and `chrome-extension://` `error`/`unhandledrejection` filters. |
| `src/App.tsx` | **Active / Working** | Central SPA router & portal orchestrator connecting Homepage, Stories, Storefront Menu, Tracker, KDS, Restaurant Admin, and Super Admin. |
| `src/index.css` | **Active / Working** | Tailwind v4 `@import`, `@theme` font tokens, focus ring, mobile 16px input guard, KDS live-order transitions & arrival pulse keyframes (`prefers-reduced-motion` safe), and `@media print` QR poster CSS. |
| `src/firebase.ts` | **Active / Working** | Firebase Auth/Firestore init (`experimentalForceLongPolling: true`, `useFetchStreams: false`), `LIVE_APP_URL = 'https://kasaqr.in'`, legacy host auto-upgrader, and structured Firestore error helper. |
| `src/types/order.ts` | **Active / Working** | TypeScript interfaces for `Restaurant`, `MenuItem`, `CartItem` (with `promoTag`/`promoBannerId`), `Order`, `DailySpecialBanner` (with `linkedDishIds`/`promoTag`), `StoryArticle`, and auth sessions. |
| `src/hooks/useLiveOrders.ts` | **Active / Working** | Realtime Firestore listeners for outlets, orders, private settings, expenses, auth grants, throttled `/api/time` clock sync, atomic order placement, and admin mutations. |
| `src/hooks/useDailySpecials.ts` | **Active / Working** | Realtime Daily Specials CRUD, multi-dish persistence, and `dishMedia` upload/hydration. |
| `src/hooks/useStories.ts` | **Active / Working** | Realtime Stories CMS CRUD and `storyMedia` featured image upload/hydration. |
| `src/hooks/useOnboarding.ts` | **Active / Working** | Atomic dual-collection onboarding lead writer (`submitPublicOnboardingLead`), Super Admin realtime lead CRM CRUD (`useSuperAdminOnboarding`), and public/outlet progress tracker hooks. |

### Utilities (`/src/utils`)
| File | Status | Responsibility |
| :--- | :--- | :--- |
| `src/utils/routes.ts` | **Active / Working** | Canonical route parser & URL builder for `https://kasaqr.in` paths (including `/onboarding/<trackingCode>` & `/super-admin/onboarding`) and legacy route aliases. |
| `src/utils/onboarding.ts` | **Active / Working** | Onboarding pipeline stages, 5-step Go-Live checklist, progress/stalled helpers, tracking code generator, slug suggester, and WhatsApp Welcome/Progress message link builders. |
| `src/utils/validation.ts` | **Active / Working** | Strict 10-digit Indian mobile validator (`^[6-9]\d{9}$`), UPI ID (VPA) validator/normalizer, and contextual error messages. |
| `src/utils/upi.ts` | **Active / Working** | NPCI exact-amount `upi://pay` URI generator for live checkout QR codes and payment status label formatter. |
| `src/utils/leadBulkImport.ts` | **Active / Working** | Sample Excel (`kasaqr-leads-sample.xlsx`) generator and strict `.xlsx`/`.xls`/`.csv` format validator (`"Try again."` on invalid files) powered by `xlsx`. |
| `src/utils/seoMeta.ts` | **Active / Working** | Dynamic `<title>`, meta description/keywords, canonical URL, OG/Twitter tags, and JSON-LD updater. |
| `src/utils/orderTiming.ts` | **Active / Working** | Server-clock-adjusted 90-second cancellation timer and elapsed kitchen prep calculations. |
| `src/utils/promoBannerCanvas.ts` | **Active / Working** | Pure in-memory `dataUrlToFile()` (no `window.fetch`) and `compressImageFileToLimit()` image resizer/compressor. |
| `src/utils/salesReport.ts` | **Active / Working** | Period analytics, P&L rollups, top-dish aggregation, and CSV export. |
| `src/utils/restaurantDeletion.ts` | **Active / Working** | 30-day soft-delete countdown and restore helpers. |
| `src/utils/format.ts` | **Active / Working** | INR currency formatting, timestamp formatting, and phone masking. |
| `src/utils/sound.ts` | **Active / Working** | Web Audio API alert chimes for Kitchen tickets and Guest Ready notifications. |

### UI Components (`/src/components`)
| File | Status | Responsibility |
| :--- | :--- | :--- |
| `HomePage.tsx` | **Active / Working** | `https://kasaqr.in` marketing landing page, partner showcase, FAQ, footer attribution (`@mahishika.digital` → `https://mahishika.com`), and dual-capture onboarding form (Google Apps Script webhook + Firestore `/onboardingLeads` + live tracker link). |
| `KasaQrLogo.tsx` | **Active / Working** | Official KasaQR brand logo renderer (`light` dark-ink wordmark vs. `dark` transparent white wordmark `/assets/aistudio/KasaQR_white_logo_78394a91.png`, `sm`/`md`/`lg` sizes). |
| `PublicOnboardingTrackerView.tsx` | **Active / Working** | Public PII-free live onboarding progress page at `https://kasaqr.in/onboarding/<trackingCode>` showing stage, % bar, team note, 5-step milestones, and live Menu/Login links. |
| `CustomerMenuView.tsx` | **Active / Working** | Outlet storefront menu with top-right Daily Specials hero banner carousel, Pure Veg dietary enforcement (hides Non-Veg for `veg` outlets), category filters, search, and cart bar. |
| `OfferReviewModal.tsx` | **Active / Working** | Customer pop-up modal to review Daily Special / Combo / B1G1 offers and linked dishes before adding to cart / checkout. |
| `MenuItemModal.tsx` | **Active / Working** | Dish customization modal (plate size, spice level, Desi Ghee, add-ons, instructions). |
| `CheckoutDrawer.tsx` | **Active / Working** | Cart summary with inline promo tags, fulfillment mode/table selector, strict 10-digit Indian mobile validation, dynamic exact-amount UPI QR + UTR last-4 input, and order submit. |
| `LiveOrderTracker.tsx` | **Active / Working** | Guest real-time status tracker, UPI payment verification badge, 90s self-cancel button, ready ping banner, and phone-hash history lookup. |
| `OrderItemListInline.tsx` | **Active / Working** | Shared order line-item renderer displaying compact promo tags (`Offer`/`Combo`/`B1G1`) next to dish names. |
| `DietIcon.tsx` | **Active / Working** | Indian Veg / Non-Veg dietary icon badge. |
| `PublicKitchenShowcase.tsx` | **Active / Working** | Read-only public kitchen showcase for unauthenticated visitors. |
| `KitchenDisplayView.tsx` | **Active / Working** | Authenticated 4-column Kitchen Display System (KDS) with smooth enter/exit ticket animations, new-order arrival pulse highlights, 1-click UPI `Confirm Paid`, 90s lock awareness, promo tags, sound alerts, and guest pings. |
| `RestroAdminLoginView.tsx` | **Active / Working** | Outlet-scoped staff login screen (`/<slug>/login`). |
| `RestroAdminView.tsx` | **Active / Working** | 7-tab Restaurant Admin dashboard with Direct UPI ID settings card, Order History 1-click `Confirm Paid`, and live Onboarding Go-Live progress banner. |
| `DailySpecialsManager.tsx` | **Active / Working** | Daily Specials & Chef Recommendations CRUD with multi-dish picker (1–12 dishes), `promoTag`, and manual artwork upload. |
| `MenuCategoriesManager.tsx` | **Active / Working** | Outlet category add/rename/delete manager. |
| `CategorySelectField.tsx` | **Active / Working** | Structured category selector dropdown. |
| `DishImageUploadField.tsx` | **Active / Working** | Validated `≤500 KB` dish image uploader backed by `dishMedia`. |
| `MenuPamphletScanner.tsx` | **Active / Working** | Opt-in printed menu pamphlet OCR importer calling `/api/scan-menu`. |
| `SalesReportPanel.tsx` | **Active / Working** | Period sales analytics, promo item breakdowns, and CSV export. |
| `QrPitchStudio.tsx` | **Active / Working** | Bulk Table QR (1–100) & Street/Takeaway standee generator with print-optimized layout and `Maintained by Mahishka Digal.` footer. |
| `SuperAdminLoginView.tsx` | **Active / Working** | Restricted platform login (`/super-admin-login`). |
| `SuperAdminView.tsx` | **Active / Working** | 8-tab Super Admin console with responsive mobile header and global top-right **Add Restaurant** CTA opening the 80% left-to-right overlay from any tab. |
| `SuperAdminAddRestaurantOverlay.tsx` | **Active / Working** | Global 80% left-to-right 2-step onboarding & edit overlay: Step 1 (Onboard New Restaurant with `Pure Veg`/`Non-Veg`/`Both` & Direct UPI ID) → Step 2 (`Add Dish Manually`, `Scan Printed Menu Card`, and `Map Dishes to Restaurant`). |
| `SuperAdminOnboardingPanel.tsx` | **Active / Working** | Phase 1 Onboarding & Leads Hub: Grid/Table/List(`<table>`) views, 80% left-to-right lead detail overlay, Excel/CSV Bulk Upload with `"Try again."` format check, configurable `configuredAdminEmail` & UPI ID, 5-step checklist, 1-click outlet creation, and Mark Live + WhatsApp Welcome kit. |
| `SuperAdminRestaurantDrawer.tsx` | **Active / Working** | 80% outlet details drawer showing financials, copyable `https://kasaqr.in` URLs, owner/chef leadership, dietary type, and authorized team logins. |
| `SuperAdminRestaurantViews.tsx` | **Active / Working** | Outlet directory cards/rows with copyable `https://kasaqr.in/<slug>/menu` & login links. |
| `SuperAdminDishCatalogPanel.tsx` | **Active / Working** | Cross-outlet dish publisher panel. |
| `SuperAdminStoriesPanel.tsx` | **Active / Working** | Super Admin Stories CMS (manual cover upload, slug, SEO fields, `RichTextEditor`, Draft/Published workflow). |
| `RichTextEditor.tsx` | **Active / Working** | Full rich-text article body editor (headings, text alignment, lists, quotes, links, formatting). |
| `StoriesIndexView.tsx` | **Active / Working** | Public `https://kasaqr.in/stories` blog index with category filters and search. |
| `StoryDetailView.tsx` | **Active / Working** | Public `https://kasaqr.in/stories/<slug>` article reader with safe HTML rendering and `BlogPosting` JSON-LD. |
| `ErrorBoundary.tsx` | **Active / Working** | Global React error boundary fallback screen. |

### Static Public Files (`/public`)
| File | Status | Responsibility |
| :--- | :--- | :--- |
| `public/BingSiteAuth.xml` | **Active / Working** | Bing Webmaster ownership verification XML (`https://kasaqr.in/BingSiteAuth.xml`). |
| `public/robots.txt` & `public/sitemap.xml` | **Active / Working** | Search crawler directives & sitemap referencing `https://kasaqr.in`. |
| `public/favicon.ico`, `public/favicon.png`, `public/og-image.png` | **Active / Working** | Root favicons and 1200×630 OpenGraph preview card. |
| `public/assets/aistudio/*` | **Active / Working** | Official KasaQR logo PNG, favicon PNG, social preview PNG, and uploaded brand assets. |

---

## 4. Queued Next Tasks (Do Not Forget)

1. **User Review & Testing of Phase 1 (Current Gate)**: Verify Homepage dual lead capture (Google Sheet + Super Admin), manual lead creation, 5-step checklist, 1-click Create Outlet from Lead, Public Tracker (`https://kasaqr.in/onboarding/<trackingCode>`), Restro Admin progress banner, and WhatsApp Welcome message.
2. **Phase 2 — Subscriptions, Plans & Renewals (Next Build Milestone)**: Plan tiers, trial expiry tracking, renewal ledger, WhatsApp renewal reminders, and MRR summary in Super Admin.
3. **Phase 3 — Outlet Health, QR Dispatch & Security Vulnerability Audit**:
   - Audit & clean up unused legacy API endpoints (`api/generate-promo.ts`, legacy routes in `server.ts`).
   - Deep XSS audit of `RichTextEditor.tsx` & `StoryDetailView.tsx`.
   - Expand `firestore.rules.test.ts` for `onboardingLeads`, `onboardingTrackers`, `specials`, `stories`, `storyMedia`, and promo-tagged orders.
   - Add CSP & security headers in `vercel.json`.
