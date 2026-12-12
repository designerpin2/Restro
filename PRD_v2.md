# Product Requirements Document (PRD v2.0)
## KasaQR — Commission-Free Multi-Restaurant QR Ordering, Live Kitchen Display & Stories Platform

| Document Field | Details |
| :--- | :--- |
| **Product Name** | KasaQR — QR Menu Ordering for Restaurants & Cafes (0% Commission) |
| **Live Production Domain** | `https://kasaqr.in` |
| **Previous Legacy Domains** | `https://kasaqr.vercel.app`, `https://restro-pink-chi.vercel.app` (auto-upgraded to `https://kasaqr.in` in URL helpers) |
| **Maintained By** | `@mahishika.digital` ([https://mahishika.com](https://mahishika.com)) |
| **Document Version** | 2.0 (Supersedes `PRD.md` v1.0) |
| **Last Updated** | December 12, 2026 |
| **Tech Stack** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Firebase Auth, Cloud Firestore (Enterprise), Express / Vercel Serverless Functions, Gemini Vision (`/api/scan-menu`), Google Apps Script Webhook |

---

## 1. Executive Summary & Evolution Since PRD v1

KasaQR (`https://kasaqr.in`) is a mobile-first, 0% commission QR menu ordering, Kitchen Display System (KDS), and restaurant operations platform tailored for Indian cafes, dhabas, dine-in outlets, and street counters.

### Major Upgrades in v2.0 Over v1.0
1. **Production Rebrand & Domain Migration**: Rebranded to **KasaQR** on `https://kasaqr.in` with custom logo (`/assets/aistudio/kasaqr_logo_8fbe0a15.png`), custom favicon (`/assets/aistudio/kasaqr_fevicon_f6d33988.png`), and social share preview (`/og-image.png`), plus automatic legacy host upgrading (`kasaqr.vercel.app`, `restro-pink-chi.vercel.app` → `https://kasaqr.in`).
2. **SEO-Driven Marketing Homepage (`/`)**: Root path now serves a full conversion-focused marketing landing page targeting Indian restaurant QR ordering keywords, featuring live partner showcase cards, FAQ structured data (JSON-LD), OpenGraph/Twitter tags, Bing Webmaster verification (`/BingSiteAuth.xml`), and the **"Get Started in 15 Minutes"** onboarding form connected to a live Google Apps Script webhook (`Request onboarding`).
3. **Stories / Editorial Blog CMS (`https://kasaqr.in/stories`)**: Added a complete human-authored SEO blog system managed by Super Admins with a rich-text formatting editor (`RichTextEditor`), manual featured image uploads (`storyMedia`), custom slugs (`https://kasaqr.in/stories/<slug>`), and per-article dynamic SEO metadata + JSON-LD.
4. **Daily Specials & Chef Recommendations Engine**: Added a prominent top-right hero promo banner system on customer menus with full CRUD for Restaurant Admins and Super Admins, manual image upload, **multi-dish linking** (up to 12 dishes per offer/combo/B1G1), **Offer Review Modal (`OfferReviewModal`)** before ordering, and compact promo tags (`Offer`, `Combo`, `B1G1`, or custom) persisted onto order items and displayed across Checkout, Kitchen Display, Live Tracker, Order History, and Sales Reports.
5. **90-Second Order Cancellation Window & Server Clock Sync**: Guests have a 90-second self-cancel window synchronized against `/api/time` UTC time so local device clock skew cannot bypass kitchen locks.
6. **Strict Indian Mobile Validation**: Unified validation (`^[6-9]\d{9}$`, exactly 10 digits starting with 6, 7, 8, or 9, auto-stripping pasted `+91`/`0` prefixes) enforced on the Homepage onboarding form, Checkout Drawer, and Order submission layer.
7. **Editorial & Creative Workflow Simplification**: Removed unwanted AI blog writers, AI promo studio generators, and brand cover generators so in-house writers and outlet admins have clean, manual editorial and artwork upload controls (keeping only the opt-in AI Printed Menu Pamphlet Scanner).
8. **Reliability Hardening**: Replaced `fetch(dataUrl)` image compression with pure in-memory decoding, hardened `/api/time` clock sync with offline checks and AbortController cleanup, gated GTM/Clarity tracking scripts to production `kasaqr.in` only, and added Chrome-extension error/rejection filtering.
9. **Phase 1 Super Admin Onboarding Pipeline & Dual Lead Capture**: Every homepage onboarding submission now saves in parallel to the live Google Apps Script telecaller spreadsheet AND Firestore (`/onboardingLeads` + PII-free `/onboardingTrackers`), unlocks a **Super Admin Onboarding & Leads Hub** (`/super-admin/onboarding`) with 6 pipeline stages, 5-step Go-Live readiness checklist, 1-click Create Outlet from Lead, WhatsApp "Onboarding Complete & Welcome" message dispatch, and a **Live Restaurant Self-Tracking Progress Page** (`https://kasaqr.in/onboarding/<trackingCode>`) plus an in-dashboard progress banner inside Restaurant Admin.

---

## 2. Product Goals & Success Metrics

1. **Zero-Friction Guest Ordering**: Guests scan a table/counter QR code (`https://kasaqr.in/<slug>/menu`) and order in under 30 seconds without app downloads or sign-in walls.
2. **Higher Average Order Value via Daily Specials**: Promote multi-dish combos, B1G1 offers, and chef recommendations prominently in the hero section with a review-before-order modal that flows directly into the kitchen ticket.
3. **Real-Time Kitchen Synchronization**: Instant Firestore ticket delivery with audible alerts, 90-second cancellation protection, 4-stage status progression, and guest-ready pings.
4. **Organic SEO Acquisition**: Rank `https://kasaqr.in` and `https://kasaqr.in/stories/<slug>` for Indian commission-free QR menu and restaurant ordering searches via semantic HTML, dynamic meta tags, JSON-LD, sitemap, and Bing verification.
5. **15-Minute Outlet Onboarding**: Capture structured onboarding leads directly into the operations spreadsheet via Google Apps Script webhook and allow Super Admins to provision live outlets + printable QR packs within minutes.

---

## 3. User Roles & Permissions (RBAC)

| Role | Entry Point | Capabilities & Scope |
| :--- | :--- | :--- |
| **Public Visitor / Prospect** | `https://kasaqr.in/`, `https://kasaqr.in/stories`, `https://kasaqr.in/stories/<slug>`, `https://kasaqr.in/onboarding/<trackingCode>` | Explore KasaQR features, inspect live partner menu demos, read SEO Stories articles, submit the "Get Started in 15 Minutes" onboarding form (`Request onboarding`), and track live cafe onboarding progress via their private tracking link. |
| **Public Customer / Diner** | `https://kasaqr.in/<slug>/menu` (or QR deep link `?table=N`, `?mode=street`, `?mode=takeaway`) | Browse menu, view & review Daily Specials / Chef Recommendations (`OfferReviewModal`), customize dishes (plate sizes, spice levels, Desi Ghee, add-ons), place orders (validated 10-digit Indian mobile), cancel within 90s, track live order status (`/<slug>/track`), view past orders via device storage or phone-hash lookup, and view the read-only Public Kitchen Showcase (`/<slug>/kitchen`). |
| **Restaurant Admin & Kitchen Team** (`restro_admin`: Owner, Manager, Head Chef, Kitchen Chef, Cashier) | `https://kasaqr.in/<slug>/login` | Scoped strictly to their assigned outlet: Onboarding Go-Live progress banner, Live Kitchen Display System (`/<slug>/kitchen/live-orders`), Menu & Category CRUD (`/<slug>/admin/menu`), Dish Image Upload (≤500 KB), AI Printed Menu Pamphlet Scanner, **Daily Specials & Promos CRUD** (`/<slug>/admin/daily-specials`), Daily P&L & Expenses (`/<slug>/admin/daily-pnl`), Sales Reports (`/<slug>/admin/sales-report`), Read-Only Order History with promo tags (`/<slug>/admin/order-history`), Staff Team management (`/<slug>/admin/team-chefs`), and Printable QR Sticker Studio (`/<slug>/admin/qr-stickers`). |
| **Super Admin** (`super_admin`) | `https://kasaqr.in/super-admin-login` | Platform-wide governance across all outlets: **Onboarding & Leads Hub** (`/super-admin/onboarding`), Outlets CRUD + soft-delete/restore (`/super-admin/outlets`), Access & Team email grants (`/super-admin/access`), Cross-Outlet Sales Reports (`/super-admin/sales-report`), Live Ops monitor (`/super-admin/live-ops`), Dish Publisher (`/super-admin/dish-publisher`), Cross-Outlet Daily Specials manager (`/super-admin/daily-specials`), and **Stories CMS** (`/super-admin/stories`). |

### Bootstrapped Super Admin Accounts
- `designerpin2@gmail.com`
- `mahishika.digital@gmail.com`

---

## 4. Complete URL & Routing Specification (`https://kasaqr.in`)

| Route Pattern | Audience | Purpose |
| :--- | :--- | :--- |
| `https://kasaqr.in/` | Public | SEO-optimized KasaQR marketing homepage & onboarding form |
| `https://kasaqr.in/stories` | Public | Stories blog index (category filter, search, published articles) |
| `https://kasaqr.in/stories/<slug>` | Public | Individual SEO Story article with rich formatting & JSON-LD |
| `https://kasaqr.in/onboarding/<trackingCode>` | Public (Restaurant Owner) | PII-free live onboarding progress tracker & go-live URL kit |
| `https://kasaqr.in/<slug>/menu` | Public (QR Scan) | Live outlet storefront menu + Daily Specials hero showcase |
| `https://kasaqr.in/<slug>/menu?table=<N>` | Public (QR Scan) | Pre-selects Dine-In mode and locks Table `<N>` |
| `https://kasaqr.in/<slug>/menu?mode=street` | Public (QR Scan) | Pre-selects Street Counter Queue mode |
| `https://kasaqr.in/<slug>/menu?mode=takeaway` | Public (QR Scan) | Pre-selects Takeaway Desk mode |
| `https://kasaqr.in/<slug>/track` | Public | Customer Live Order Tracker & phone-hash history lookup |
| `https://kasaqr.in/<slug>/kitchen` | Public / Staff | Public Kitchen Showcase (guests) or Live KDS (authenticated staff) |
| `https://kasaqr.in/<slug>/kitchen/<subtab>` | Staff | `live-orders`, `customize-menu`, `edit-chef-owner` |
| `https://kasaqr.in/<slug>/login` | Restaurant Staff | Outlet-scoped Firebase Auth login portal |
| `https://kasaqr.in/<slug>/admin/<subtab>` | Restaurant Admin | `daily-pnl`, `sales-report`, `menu`, `daily-specials`, `order-history`, `team-chefs`, `qr-stickers` |
| `https://kasaqr.in/super-admin-login` | Super Admin | Platform-level restricted login portal |
| `https://kasaqr.in/super-admin/<subtab>` | Super Admin | `onboarding`, `outlets`, `access`, `sales-report`, `live-ops`, `dish-publisher`, `daily-specials`, `stories` |
| `https://kasaqr.in/BingSiteAuth.xml` | Search Engines | Bing Webmaster ownership verification file |
| `https://kasaqr.in/robots.txt`, `/sitemap.xml` | Search Engines | Crawl directives and sitemap |

Legacy URL aliases (`/restaurant/<slug>/...`, `/r/<id>`, `/<slug>`, `/restro-login`) remain supported for backward compatibility and normalize cleanly to canonical `https://kasaqr.in/...` paths.

---

## 5. Functional Requirements by Module

### 5.1 Marketing Homepage (`HomePage`) & Onboarding Webhook
- **Brand Header & Navigation**: Displays the official KasaQR logo (`KasaQrLogo`), anchor navigation (`How It Works`, `Features`, `Live Outlets`, `Stories`, `FAQ`), and primary onboarding CTA.
- **SEO Copy & Structure**: Keyword-aligned headings and copy targeting commission-free QR menu ordering, digital menu makers, table QR code ordering, and Kitchen Display Systems for Indian restaurants, cafes, and dhabas.
- **"Get Started in 15 Minutes" Onboarding Form**:
  - Fields: `restaurantName`, `city`, `serviceLayout` (`Cafe & Tables`, `Street Counter Only`, `Takeaway Desk`), `tables` (when applicable), `ownerName`, `phone` (strict 10-digit Indian mobile starting with `6–9`), `email` (validated email format).
  - CTA Button: **`Request onboarding`** (loading spinner while submitting, clear confirmation message on success).
  - Delivery (**Dual Lead Capture**): Runs in parallel (`Promise.allSettled`) — (1) sends `POST` (`mode: 'no-cors'`, `Content-Type: 'text/plain'`) JSON payload to the Google Apps Script webhook (`https://script.google.com/macros/s/AKfycbxIhfiTvKaCudB8aJoGNnG833fl7I6V692QsMpe-G8aF7t-Whot0u7Y7ZjzXGbUwVOp/exec`) for telecallers/operations, AND (2) atomically writes `/onboardingLeads/{leadId}` + PII-free `/onboardingTrackers/{trackingCode}` in Firestore so the lead immediately appears in `/super-admin/onboarding`.
  - Confirmation Screen: Immediately displays the restaurant's unique live progress tracking URL (`https://kasaqr.in/onboarding/<trackingCode>`) with Copy Link and Open Tracker actions.
- **Footer Attribution**: Displays `Design and maintained by @mahishika.digital` with `@mahishika.digital` linking to `https://mahishika.com` (`target="_blank"`, `rel="noopener noreferrer"`).

### 5.2 Stories / SEO Blog System (`StoriesIndexView`, `StoryDetailView`, `SuperAdminStoriesPanel`)
- **Public Stories Index (`/stories`)**: Displays all `published` articles sorted by publish date, with category filter chips, search, read time estimates, featured cover imagery, and clean article links (`/stories/<slug>`).
- **Article Reader (`/stories/<slug>`)**: Renders structured rich-text HTML sanitized via safe DOM allowlist rendering, author/date metadata, related stories, and dynamic `<title>`, `<meta description>`, `<link rel="canonical">`, OpenGraph, and `BlogPosting` JSON-LD.
- **Super Admin Stories CMS (`/super-admin/stories`)**:
  - Dedicated clean authoring workspace (top KPI strip hidden while on the `stories` tab to maximize editor focus).
  - Full CRUD (`Draft` / `Published` workflow), custom URL slug generator (`https://kasaqr.in/stories/<slug>`), SEO Title, SEO Description, and SEO Keywords.
  - **Rich Text Editor (`RichTextEditor`)**: Full formatting toolbar supporting headings (H2/H3), bold, italic, underline, strikethrough, alignment (left, center, right, justify), bullet/numbered lists, blockquotes, links, inline formatting reset, and HTML preview.
  - **Manual Featured Image Upload**: Direct upload with automatic in-memory client compression (≤ 460 KB, max 1280 px) stored in `/storyMedia/{mediaId}`.
  - **No AI Writer / Cover Generator**: Intentionally omitted per editorial team policy.

### 5.3 Daily Specials, Chef Recommendations & Offer Review Flow
- **Hero Placement (`CustomerMenuView`)**: Prominent Daily Specials & Chef Recommendations banner card positioned in the **top-right corner of the menu hero area** (with multi-banner carousel navigation when multiple active specials exist).
- **Complete Admin CRUD (`DailySpecialsManager`)**:
  - Accessible in both Restaurant Admin (`/<slug>/admin/daily-specials`) and Super Admin (`super-admin/daily-specials`).
  - Banner types: `daily_special`, `chef_recommendation`, `combo_offer`, `seasonal`.
  - Fields: Title, Subtitle, Badge text, Special Price, Original Price (strikethrough savings), CTA Label (e.g., `Order Now`), **Promo Tag** (`Offer`, `Combo`, `B1G1`, or custom up to 24 chars), Active toggle, Sort Order, Manual Image Upload (stored in `/restaurants/{id}/dishMedia/{mediaId}`).
  - **Multi-Dish Linking**: Admin can link **1 to 12 dishes** (`linkedDishIds`) from the outlet's menu to represent combos, meal deals, or B1G1 offers.
- **Customer Offer Review Journey (`OfferReviewModal`)**:
  - Clicking the banner CTA (`Order Now`) opens a dedicated **Offer Review Pop-Up Modal** showing the promo artwork, promo tag badge, offer description, offer/original pricing, and all linked dishes with selectable quantities/variants.
  - Customers review the full offer summary and either **Add Offer to Cart** or proceed straight to **Checkout** so the order reaches the kitchen cleanly without losing context.
- **Promo Tag Tracking Across Orders**:
  - Each line item added from a promo carries `promoTag` and `promoBannerId`.
  - Displayed as a compact tag (`Offer`, `Combo`, `B1G1`, etc.) beside the item name in **Checkout Drawer**, **Live Order Tracker**, **Kitchen Display Tickets**, **Admin Order History**, and **Sales Reports**.

### 5.4 Customer Menu, Cart, Checkout & Live Tracker
- **Menu Browsing**: Category filter chips, dietary-aware filtering (outlets marked `Pure Veg` hide the Non-Veg option and non-veg dishes automatically; `Both` shows `All / Veg / Non-Veg`), dish search, availability gating, and customizable dish modal (`MenuItemModal` — plate sizes, spice level, Desi Ghee add-on, modifiers, kitchen notes).
- **Checkout (`CheckoutDrawer`) & Direct UPI ID (0% Fee)**:
  - Fulfillment selector: Dine-In (Table #), Street Counter Queue, or Takeaway Desk.
  - Validated Guest Name and **10-digit Indian Mobile Number** (`^[6-9]\d{9}$`).
  - Payment selection: Direct UPI (0% fee), Card, or Pay at Counter. When the outlet has configured a `upiId`, selecting UPI renders a **live dynamic exact-amount NPCI UPI QR code** (`upi://pay?pa=...&pn=...&am=...&cu=INR&tn=...`), mobile UPI app deep-link, copyable VPA, and an optional last-4-digit UTR reference (`paymentStatus: 'pending_verification'`).
  - Atomic sequential order token (`#108+`) via Firestore transaction on `/counters/global` + atomic PII split into `/orders/{id}` and `/orderContacts/{id}`.
- **90-Second Cancellation & Live Tracker (`LiveOrderTracker`)**:
  - Live countdown synced with `/api/time` UTC clock offset (`ORDER_CANCEL_WINDOW_SECONDS = 90`).
  - Real-time progression (`Placed` → `Preparing` → `Ready to Pick` → `Completed` / `Cancelled`), live UPI payment status (`Payment Confirmed` / `UPI · Awaiting Kitchen Verification` + `UTR ••••XXXX` / `Pay at counter`), audible ready chime, kitchen ping banner, and cross-device SHA-256 `phoneHash` order history lookup.

### 5.5 Kitchen Display System (KDS)
- 4-column live board (`01. Incoming Queue`, `02. Preparing`, `03. Ready to Pick`, `04. Order Complete`) with smooth enter/exit animations, 14s new-order arrival pulse, 90s lock indicator while customer cancel window is active, and 1-click **`Confirm Paid`** verification button on pending Direct UPI tickets.
- Audible new-order chime (`Web Audio API`), elapsed timer vs. prep estimate, promo tag badges on line items, guest ping actions (In-App Screen, WhatsApp, SMS), and auto-cleanup keeping the 4 most recent completed tickets visible while archiving 100% permanently in Order History.

### 5.6 Restaurant Admin Panel (`RestroAdminView`) — 7 Tabs
1. **Daily P&L (`daily-pnl`)**: Revenue, COGS, gross margin, operating expenses across 5 categories, net profit, and **Direct UPI Collection (0% Fee)** setup (`upiId` + `upiPayeeName`).
2. **Sales Reports (`sales-report`)**: Period filters (`day`, `week`, `month`, `quarter`, `year`, `all`), top dishes, promo-tagged items, CSV export.
3. **Menu & Categories (`menu`)**: Independent Dish CRUD, Category CRUD (`MenuCategoriesManager`), Dish Image Upload (`≤500 KB`), and opt-in AI Printed Menu Pamphlet Scanner (`MenuPamphletScanner`).
4. **Daily Specials (`daily-specials`)**: Full Promo/Offer Banner CRUD with multi-dish linking and manual artwork upload.
5. **Order History (`order-history`)**: Read-only order ledger with status filters, stage timestamps, inline promo tags (`Offer`/`Combo`/`B1G1`), and 1-click **`Confirm Paid`** UPI payment confirmation.
6. **Kitchen & Staff Team (`team-chefs`)**: Outlet login link copy + multi-user staff/chef email management.
7. **QR Sticker Studio (`qr-stickers`)**: Outlet branding controls, bulk Table QR poster generator (1–100 tables), Street Queue & Takeaway standees, print-optimized CSS, and `Maintained by Mahishka Digal.` footer block.

### 5.7 Super Admin Panel (`SuperAdminView`) — 8 Tabs & Global Overlays
- **Global Top-Right `Add Restaurant` CTA**: Opens `SuperAdminAddRestaurantOverlay` (80% width, left-to-right slide-over) from any tab with **Step 1 (Onboard New Restaurant: `Pure Veg`/`Non-Veg`/`Both`, Direct UPI ID & Payee Name, Emails, `kasaqr.in` URL)** → **Step 2 (Add Dish to the Menu: `Add Dish Manually`, `Scan Printed Menu Card`, and `Map Dishes to Restaurant`)**.
- **Responsive Mobile Navigation**: Hamburger menu button beside the KasaQR logo opens a **60% width left-to-right navigation drawer** across Homepage, Super Admin, Restaurant Admin, and Kitchen views.
1. **Onboarding & Leads (`onboarding`) — Phase 1 Business Hub**:
   - Stores and manages all incoming homepage leads (captured in parallel with the Google Sheet webhook), manually added telecaller/walk-in leads, and **Bulk Uploaded Excel/CSV leads** (sample `.xlsx` download + strict validation declining invalid files with `"Try again."`).
   - **Grid**, **Table**, and **List (semantic `<table>`)** views; clicking any lead opens its full details & actions inside an **80% width left-to-right slide-over overlay**.
   - 5 KPI cards, 6 active pipeline stages + `On Hold`/`Dropped`, configurable `configuredAdminEmail` & Direct UPI ID, 5-step interactive Go-Live Readiness Checklist with **Auto-Check Detected**, 1-click **Create Outlet from Lead**, and **Mark Cafe Live + WhatsApp "Onboarding Complete & Welcome"**.
2. **Outlets (`outlets`)**: Edit/toggle active & accepting-orders status, manage usernames/custom URLs (auto-normalized to `https://kasaqr.in`), private emails, Direct UPI ID, soft-delete with 30-day retention & restore.
3. **Access & Team (`access`)**: Manage `super_admin` and `restro_admin` email grants.
4. **Sales Reports (`sales-report`)**: Cross-outlet analytics.
5. **Live Ops (`live-ops`)**: Multi-outlet live ticket queue and status overrides.
6. **Dish Publisher (`dish-publisher`)**: Publish individual or scanned dishes to any outlet.
7. **Daily Specials (`daily-specials`)**: Manage promo banners for any outlet.
8. **Stories (`stories`)**: Full editorial blog CMS for `https://kasaqr.in/stories`.

### 5.8 Restaurant Self-Tracking Onboarding Progress (`PublicOnboardingTrackerView` & `RestroAdminView`)
- **Public Live Progress Page (`https://kasaqr.in/onboarding/<trackingCode>`)**: PII-free real-time progress view displaying the cafe name, city, current stage badge, Go-Live % bar, latest note from the KasaQR onboarding team, 5-step milestone checklist, and clickable Live Menu + Staff Login cards as soon as the outlet is created/live.
- **In-Dashboard Banner (`RestroAdminView`)**: Linked restaurant admins see a live onboarding progress strip inside their outlet dashboard with milestone % and quick link to the full progress page (dismissible once `Live`).

---

## 6. Data Architecture (Cloud Firestore)

| Collection / Document Path | Access Control | Purpose |
| :--- | :--- | :--- |
| `/restaurants/{restaurantId}` | Public Read / Verified Admin Write | Outlet profile, username, customUrl, branding, `customCategories`, `menu[]`, `acceptingOrders`, `deletedAt` |
| `/restaurants/{restaurantId}/private/settings` | Verified Admin Read / Super Admin Write | Isolated private `restaurantEmail` & `adminEmail` |
| `/restaurants/{restaurantId}/expenses/{expenseId}` | Outlet/Super Admin Read & Write | Daily operating expenses |
| `/restaurants/{restaurantId}/dishMedia/{mediaId}` | Public Read / Outlet & Super Admin Write | Compressed dish & promo banner media (`≤500 KB` data URLs) |
| `/restaurants/{restaurantId}/specials/{specialId}` | Public Read / Outlet & Super Admin Write | Daily Specials & Chef Recommendation banners (`linkedDishIds`, `promoTag`, pricing, sortOrder) |
| `/orders/{orderId}` | Public Read & Create / Verified Admin Update | PII-free order ledger (`customerPhoneMasked`, `phoneHash`, `items[]` with optional `promoTag`/`promoBannerId`, timestamps, pings) |
| `/orderContacts/{orderId}` | Atomic Public Create / Verified Admin Read | Isolated raw 10-digit customer phone numbers |
| `/counters/global` | Public Read & Monotonic +1 Increment | Sequential order token counter |
| `/adminEmails/{emailId}` | Verified Admin Read / Scoped Write | Email-keyed RBAC registry for Super Admins and outlet staff |
| `/admins/{uid}` | Verified Owner/Super Admin Read / Super Admin Write | UID-keyed admin registry |
| `/stories/{storyId}` | Public Read (`published`) / Super Admin Write | SEO blog articles for `https://kasaqr.in/stories/<slug>` |
| `/storyMedia/{mediaId}` | Public Read / Super Admin Write | Compressed Story featured cover images |
| `/onboardingLeads/{leadId}` | Atomic Public Create / Super Admin Only Read, Update, Delete | Private onboarding CRM records (owner name, phone, email, telecaller, internal notes, stage, checklist, linked outlet) |
| `/onboardingTrackers/{trackingCode}` | Public `get` by unguessable code + Outlet Admin own-outlet read / Super Admin Write | PII-free live progress projection for `https://kasaqr.in/onboarding/<trackingCode>` and Restaurant Admin progress banner |

---

## 7. Known Gaps & Next-Milestone Backlog (Tracked in `phases.md`)

1. **Security Vulnerability Audit & Hardening (Scheduled Next)**: Comprehensive review of server endpoints (`/api/*`), Firestore rules edge cases, HTML sanitization boundaries in `RichTextEditor`/`StoryDetailView`, rate limiting, CORS/CSRF headers, and unused legacy endpoints in `server.ts`.
2. **Real Payment Gateway Settlement**: Razorpay / Cashfree UPI verification webhooks prior to KDS ticket creation.
3. **Thermal KOT Printing & WhatsApp Business Cloud API**: Direct ESC/POS receipt printing and automated ready alerts.
4. **Custom Transactional Email OTP**: Optional 6/7-digit numeric email OTP via Resend/SendGrid + Firebase Admin SDK.
