# Product Requirements Document (PRD)
## Kasa — Multi-Restaurant QR Ordering, Live Kitchen Display & Operations Platform

| Document Field | Details |
| :--- | :--- |
| **Product Name** | Kasa — QR Cafe & Counter Ordering Platform |
| **Live Production URL** | `https://restro-pink-chi.vercel.app/` |
| **Maintained By** | Mahishka Digal |
| **Document Version** | 1.0 (Current Production Baseline) |
| **Last Updated** | December 7, 2026 |
| **Tech Stack** | React 19, TypeScript, Vite, Tailwind CSS v4, Firebase Auth, Cloud Firestore (Enterprise), Gemini Vision API (`/api/scan-menu`), Vercel |

---

## 1. Executive Summary

Kasa is a mobile-first, multi-restaurant QR ordering and kitchen operations web application designed for cafes, dine-in outlets, street counters, and takeaway venues. Guests scan a table or counter QR code to browse the live menu, customize dishes, place orders without creating an account, and receive real-time order-ready notifications. Restaurant staff manage live tickets through a dedicated Kitchen Display System (KDS), while Restaurant Admins and Super Admins manage menus, categories, staff access, daily P&L, sales reports, and printable QR posters from role-restricted portals.

---

## 2. Goals & Objectives

1. **Zero-Friction Public Ordering**: Eliminate customer login walls so diners can scan a QR code, customize dishes, and place an order in seconds on mobile devices.
2. **Real-Time Kitchen Execution**: Synchronize incoming orders across devices via Cloud Firestore with audible chimes, 4-stage workflow tracking, and instant customer ready pings.
3. **Self-Serve Restaurant Administration**: Allow each restaurant outlet to independently manage its own menu, categories, dish photos, kitchen staff logins, daily expenses, and printable QR posters without waiting on Super Admin approval.
4. **Multi-Outlet Governance**: Give Super Admins centralized control over onboarding new outlets, assigning custom URLs/usernames, configuring restaurant/admin login emails, and monitoring platform-wide analytics.
5. **Privacy & Security by Design**: Isolate sensitive customer phone numbers and private admin emails into separate Firestore collections guarded by verified-identity security rules.

---

## 3. Target Users & Roles (RBAC)

| Role | Access Method | Capabilities & Scope |
| :--- | :--- | :--- |
| **Public Customer / Diner** | Public storefront URL or QR code scan (no login required) | Browse menu, customize dishes (plate sizes, spice levels, add-ons, Desi Ghee option), place dine-in / takeaway / street-queue orders, track live order status, view personal order history (via browser storage + phone hash lookup), and view the public kitchen showcase. |
| **Restaurant Admin & Kitchen Team** (`restro_admin` — Owner, Manager, Head Chef, Kitchen Chef, Cashier) | Outlet-specific login URL (`/<restaurant-username>/login`) via Email + Password, Email Link/OTP, or Google Sign-In | Full access to their assigned restaurant only: Kitchen Display System (advance active tickets, ping guests), full Menu & Category CRUD, Dish Image Upload (up to 500 KB), AI Printed Menu Pamphlet Scanner, Daily P&L & Expenses, Sales Reports, Team Member Management (add/remove chefs/staff), Read-Only Order History, and QR Sticker Studio. |
| **Super Admin** (`super_admin`) | Dedicated restricted portal (`/super-admin-login`) via Email + Password, Email Link/OTP, or Google Sign-In | Full platform control across all outlets: Create/edit/activate/deactivate restaurants, configure restaurant usernames and custom URLs, assign restaurant emails and admin emails, manage Super Admin and Restaurant Admin email grants, publish/scan dishes to any outlet, inspect cross-outlet sales & live ops, and modify any order state. |

### Bootstrapped Super Admin Accounts
- `mahishika.digital@gmail.com`
- `designerpin2@gmail.com`

---

## 4. URL & Routing Architecture

All clean routes are supported on Vercel via SPA rewrites (`vercel.json`) so deep links resolve reliably without 404 errors.

| Route Pattern | Audience | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Default active storefront (`Swad 41`) |
| `/<restaurant-username>` (e.g., `/swad41nangloi`) | Public | Clean branded storefront for a specific restaurant |
| `/<restaurant-username>?table=<N>` | Public (QR Scan) | Pre-selects Dine-In mode and locks Table `<N>` |
| `/<restaurant-username>?mode=street` | Public (QR Scan) | Pre-selects Street Counter Queue mode |
| `/<restaurant-username>?mode=takeaway` | Public (QR Scan) | Pre-selects Takeaway Desk mode |
| `/<restaurant-username>/login` | Restaurant Admin / Chefs | Dedicated login portal scoped to that restaurant |
| `/super-admin-login` | Super Admin | Restricted platform-level login portal |
| `/r/<restaurant-id>` & `/r/<restaurant-id>/login` | Legacy Support | Backward-compatible fallback routes |

---

## 5. Authentication & Access Control Requirements

1. **No Public Customer Login**: Customer login screens are completely removed from the public navigation bar to prevent diner confusion.
2. **Verified Admin Sign-In**:
   - Admins sign in using **Email + Password**, **Passwordless Email Link / OTP**, or **Google Account** via Firebase Authentication.
   - Only pre-authorized emails (bootstrapped Super Admins, `/adminEmails/{email}` grants, `/admins/{uid}` records, or `restaurants/{id}/private/settings` `adminEmail`/`restaurantEmail`) are granted portal access.
   - Email verification (`email_verified == true`) is enforced both in the UI and in Firestore Security Rules.
3. **Multi-User Kitchen & Restaurant Teams**:
   - Both Super Admins and Restaurant Admins can add multiple team member emails (e.g., multiple Kitchen Chefs, Managers, Cashiers) to a restaurant outlet with staff titles (`Owner`, `Manager`, `Head Chef`, `Kitchen Chef`, `Cashier`).
   - All team members assigned to an outlet can sign in simultaneously on separate devices to manage kitchen orders and menu operations.
4. **Password Reset Note**:
   - Standard Firebase Authentication password reset sends a verification link to the registered email. *(Note: Implementing a custom 7-digit numeric email OTP requires an external transactional email provider such as Resend/SendGrid plus server-side Firebase Admin credentials, which is documented as a Phase 2 enhancement below.)*

---

## 6. Functional Requirements by Module

### 6.1 Public Customer Ordering & Live Tracker
- **Menu Browsing**: Category filter chips, dietary badges (Veg / Non-Veg / Egg), search/filter, live availability status (out-of-stock/paused dishes hidden or disabled), and mobile-responsive single-column / grid cards.
- **Dish Customization Modal**:
  - Portion/plate sizing (`Full`, `Half`, `Quarter` when configured)
  - Cooking medium (e.g., *Prepared in Pure Desi Ghee +₹20*)
  - Spice level selection (`Non-Spicy`, `Mild`, `Medium`, `Spicy`)
  - Extra add-ons and free-text kitchen instructions
- **Checkout Drawer**:
  - Fulfillment selector (`Dine-In` with table number, `Counter Queue`, `Takeaway`)
  - Guest Name and Phone Number input (saved locally for faster repeat ordering)
  - Payment method selection (`UPI`, `Card`, `Pay at Counter`)
  - Atomic sequential order token assignment (`#108`, `#109`, ...) via Firestore counter transaction
- **Live Order Tracker & Customer History**:
  - Real-time status progression (`Placed` → `Preparing` → `Ready to Pick` → `Completed`)
  - Audible ready chime and prominent in-app banner when the kitchen pings the guest
  - **How Public Customer History Works**:
    1. **Device-local order IDs** stored in browser `localStorage` (`kasa_my_order_ids`) for instant recall on the same phone.
    2. **Cross-device phone lookup**: Customers can enter their 10-digit phone number to look up past orders via a SHA-256 `phoneHash` query against `/orders` — without exposing raw phone numbers publicly.
- **Public Kitchen Showcase**: Unauthenticated visitors opening the Kitchen view see a read-only public showcase of the kitchen, hygiene standards, chef highlights, and quick-order combos instead of operational controls.

### 6.2 Kitchen Display System (KDS)
- **4-Column Live Ticket Board**:
  1. `01. Incoming Queue` (`placed`) → Action: **Start Preparing**
  2. `02. Preparing` (`preparing`) → Action: **Mark Ready & Ping Guest**
  3. `03. Ready to Pick` (`ready`) → Actions: **Ping Again (Screen / WhatsApp / SMS)** and **Complete Handover**
  4. `04. Order Complete` (`completed`)
- **Completed Orders Auto-Cleanup Rule**:
  - Displays the **total count of orders completed today** in the column header.
  - Keeps the **most recent 4 completed order cards** visible at all times.
  - Any older completed cards (beyond the latest 4) automatically clear off the Kitchen board **2 minutes after completion**, while **100% of completed orders remain permanently stored** in the Restaurant Admin **Order History**.
- **Kitchen Alerts & Feedback**:
  - Toggleable new-order sound bell (`Web Audio API`)
  - Elapsed prep timer vs. estimated prep time per ticket
  - Optimistic immediate local state updates + automatic Firebase auth token refresh retry + visible dismissible error banners if any mutation fails.
- **Kitchen Quick Tools**: Signed-in outlet admins/chefs can also access live menu controls and kitchen profile details from the Kitchen sub-navigation.

### 6.3 Restaurant Admin Panel (`RestroAdminView`)
Organized into 6 mobile-responsive tabs:
1. **Daily P&L (`pnl`)**:
   - Revenue, estimated food cost (COGS), gross margin, operating expenses, and net profit summary
   - Add/delete daily operating expenses across 5 categories (`Raw Ingredients`, `Staff Wages`, `Gas & Utilities`, `Packaging`, `Rent & Misc`)
2. **Sales Reports (`reports`)**:
   - Time-range analytics, order volume, average order value, fulfillment mix, top-selling dishes, and CSV export
3. **Menu & Categories (`menu`)**:
   - **Independent CRUD**: Restaurant admins can add, edit, pause/in-stock toggle, and delete dishes directly without Super Admin approval
   - **Category Management (`MenuCategoriesManager`)**: Add new custom categories, rename existing categories across dishes, and delete unused/reassigned categories
   - **Category Dropdown (`CategorySelectField`)**: Structured category selector on dish forms
   - **Dish Photo Upload (`DishImageUploadField`)**: Direct image upload (JPEG, PNG, WebP, GIF) with a strict **500 KB max file size limit**, stored in the `/restaurants/{id}/dishMedia/{mediaId}` subcollection so menu documents stay fast and compact (legacy stock image dropdown removed)
   - **AI Printed Menu Pamphlet Scanner (`MenuPamphletScanner`)**: Capture or upload a photo of a printed restaurant menu pamphlet; server-side Gemini Vision (`/api/scan-menu`) extracts dish names, categories, prices, veg/non-veg indicators, and descriptions for one-click bulk import and subsequent editing
4. **Order History (`orders`)**:
   - **Strictly Read-Only Ledger**: Search and filter by status (`All`, `Incoming Queue`, `Preparing`, `Ready to Pick`, `Order Complete`)
   - Displays visual read-only status badges matching the exact 4 Kitchen stages plus stage timestamps (`Prep`, `Ready`, `Done`) — **zero editable status dropdowns or status-change buttons**
5. **Kitchen & Staff Team (`team`)**:
   - Copyable outlet login link (`/<username>/login`)
   - Add and remove multiple restaurant staff/chef email accounts with assigned titles
6. **QR Sticker Studio (`qr`)**:
   - **Venue Branding Configuration**: Edit Restaurant Name, Short Description/Tagline (displayed directly below the restaurant name on every poster and public menu header), and Service Layout (`Cafe & Tables` vs. `Street Counter Only`) with live **Apply Venue Branding** persistence
   - **Bulk Table QR Generator**: Enter any count (`1–100`) or use quick presets (`4`, `10`, `15`, `20`, `30`) and click **Generate Table QRs** to render numbered individual Table QR posters (`Table 1` … `Table N`)
   - **Counter Modes**: Dedicated **Street Queue** and **Takeaway Desk** single standee posters
   - **Light-Mode Poster Design & Print Layout**:
     - Clean white light-mode poster cards with high-contrast scannable QR codes, venue name, tagline, instructions, address, and phone numbers
     - Dedicated **separate footer box** on every poster displaying: **`Maintained by Mahishka Digal.`**
     - Print-optimized CSS (2-column grid for table stickers, `no-print` hiding of UI controls, exact color preservation)

### 6.4 Super Admin Panel (`SuperAdminView`)
Organized into 5 tabs:
1. **Outlets (`restaurants`)**:
   - Create new restaurants and edit any existing restaurant's profile, owner/chef metadata, active status, **restaurant username** (e.g., `swad41nangloi`), **custom URL**, **restaurant email**, and **admin login email**
   - Quick-copy storefront URL and restaurant login URL (`/<username>/login`)
   - One-click jump into any outlet's Public Menu, Kitchen Display, or Restaurant Admin Panel
2. **Access & Team (`access`)**:
   - Manage platform-wide Super Admin emails and per-restaurant Admin/Chef email grants
3. **Platform Reports (`reports`)**:
   - Cross-restaurant revenue, order count, and sales breakdowns
4. **Live Operations (`live_ops`)**:
   - Real-time order queue across all outlets with intervention capabilities
5. **Dish Publisher (`dish_publisher`)**:
   - Add individual dishes or bulk-scan printed menu pamphlets into any selected restaurant

---

## 7. Data Architecture (Cloud Firestore)

| Collection / Path | Access Level | Description |
| :--- | :--- | :--- |
| `/restaurants/{restaurantId}` | Public Read / Admin Write | Outlet metadata, branding, username, customUrl, `customCategories`, and `menu` array |
| `/restaurants/{restaurantId}/private/settings` | Admin Read / Super Admin Write | Isolated PII: `restaurantEmail` and `adminEmail` |
| `/restaurants/{restaurantId}/expenses/{expenseId}` | Outlet/Super Admin Read & Write | Private daily operating expense ledger |
| `/restaurants/{restaurantId}/dishMedia/{mediaId}` | Public Read / Outlet & Super Admin Write | Uploaded dish images (≤ 500 KB each, base64 data URLs isolated from menu doc) |
| `/orders/{orderId}` | Public Read & Create / Verified Admin Update | PII-free live order state (`customerPhoneMasked`, SHA-256 `phoneHash`, line items, status, timestamps, pings) |
| `/orderContacts/{orderId}` | Public Atomic Create / Verified Admin Read | Isolated raw customer phone number created atomically alongside `/orders/{orderId}` |
| `/counters/global` | Public Read & Monotonic Increment | Atomic sequential token counter (`nextToken`) |
| `/adminEmails/{emailId}` | Verified Admin Read & Scoped Write | Email-keyed authorization registry for Super Admins and multi-user Restaurant/Kitchen teams |
| `/admins/{uid}` | Verified Owner/Super Admin Read / Super Admin Write | UID-keyed admin registry |

---

## 8. Security & Performance Architecture

- **Default-Deny Firestore Rules**: All unmatched paths are explicitly denied; all writes validate exact key whitelists (`hasAll` / `hasOnly`), field types, string lengths, regex patterns, and server timestamps (`request.time`).
- **PII Isolation**: Customer raw phone numbers (`/orderContacts`) and restaurant/admin emails (`/restaurants/{id}/private/settings`) are isolated from public collections.
- **Optimized Rule Evaluation Budget**: Admin authorization helpers use local `let` bindings and map `.get()` lookups so single-document updates stay within 3–6 document lookup calls (well under Firestore's 10-call single-document limit).
- **Server-Side AI Proxy**: `/api/scan-menu` (available both in Express `server.ts` and as a Vercel serverless function `api/scan-menu.ts`) verifies Firebase ID tokens before calling Gemini Vision with the server-side `GEMINI_API_KEY`.
- **Mobile-First UX**: Responsive breakpoints across all views, `16px` mobile input sizing to prevent iOS zoom, horizontal scroll protection (`overflow-x: clip`), touch-friendly `44px` tap targets, and sticky mobile navigation/cart bars.

---

## 9. Deployment & Environment Configuration

| Requirement | Configuration |
| :--- | :--- |
| **Hosting** | Vercel (`https://restro-pink-chi.vercel.app/`) with `vercel.json` SPA rewrites |
| **Database & Auth** | Firebase Project `fine-surfer-f8spf`, Firestore Database `ai-studio-kasaqrcafecounte-37afcee3-527a-43d2-bafd-28cf291357a8` |
| **Firebase Authorized Domains** | Add `restro-pink-chi.vercel.app` in Firebase Console → Authentication → Settings → Authorized Domains |
| **Server Environment Variable** | `GEMINI_API_KEY` configured in Vercel Environment Variables for `/api/scan-menu` |

---

## 10. Known Constraints & Future Roadmap (Phase 2 Candidates)

1. **Custom 7-Digit Numeric Email OTP**: Currently, Firebase Authentication provides email verification links and password-reset links natively. Sending a custom 7-digit numeric OTP to user emails requires integrating a transactional email service (e.g., Resend or SendGrid) and a backend verification endpoint with Firebase Admin SDK / custom tokens.
2. **Real Payment Gateway Integration**: Checkout currently records UPI/Card/Counter selection immediately; integrating Razorpay / Cashfree webhooks can verify live payment settlement before creating kitchen tickets.
3. **Thermal KOT Printing & WhatsApp Business API**: Direct Bluetooth/ESC-POS kitchen receipt printing and automated WhatsApp Cloud API ready alerts can replace manual tap-to-open WhatsApp links.
