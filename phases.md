# Project Phases & Roadmap — KasaQR (`https://kasaqr.in`)

This document divides the **KasaQR** platform (`https://kasaqr.in`) into **four clear delivery phases** and tracks our exact current position.

---

## Current Status Summary

> **Current Active Track:** **Super Admin Business Plan — Phase 1 Implemented & Ready for User Review/Testing** → **Phase 2 (Subscriptions & Plans) Up Next**
>
> Platform core (QR ordering, KDS, `https://kasaqr.in` rebrand, SEO, Stories CMS, Daily Specials offer-review UX, Indian phone validation, and runtime stability) is **100% live**.
> **Super Admin Business Plan Phase 1** (Dual Lead Capture to Google Sheet + Super Admin, Onboarding Pipeline, 5-Step Go-Live Checklist, 1-Click Create Outlet from Lead, Live Public + Admin Onboarding Tracker, and WhatsApp "Onboarding Complete & Welcome" kit) is **completed and ready for testing**.

| Super Admin Business Phase | Name | Status | Progress |
| :--- | :--- | :--- | :--- |
| **Phase 1** | Restaurant Onboarding Pipeline, Dual Lead Capture, Self-Tracking Progress & WhatsApp Go-Live Kit | **Completed (Ready for Review & Testing)** | 100% |
| **Phase 2** | Subscriptions, Billing Plans, Trial Tracking & Renewal Revenue | **Up Next (After Phase 1 Sign-Off)** | 0% |
| **Phase 3** | Outlet Health, Physical QR Dispatch, Ops Alerts & Security Vulnerability Audit | **Planned** | 15% (baseline `firestore.rules` & `security_spec.md` in place) |
| **Phase 4** | Growth, Sales/Telecaller Attribution, Franchise Multi-Branch & Payments/KOT Scale | **Planned** | 0% |

---

## Completed Platform Foundation (Pre-Business-Plan Baseline — `100% Complete`)

- [x] Zero-login public customer menu (`https://kasaqr.in/<slug>/menu`) with QR deep links (`?table=N`, `?mode=street`, `?mode=takeaway`) and Dish Customization modal.
- [x] Atomic sequential order tokens (`/counters/global`), PII-isolated order writes (`/orders` + `/orderContacts`), 90-second server-synced cancellation window (`/api/time`), and Guest Live Order Tracker (`/<slug>/track`).
- [x] 4-column Kitchen Display System (`/<slug>/kitchen/live-orders`) with Web Audio alerts, guest pings, and 2-minute completed-ticket auto-cleanup.
- [x] Restaurant Admin Panel (`/<slug>/admin/*`): Daily P&L & Expenses, Sales Reports + CSV export, Menu & Category CRUD, `≤500 KB` Dish Photo Upload (`dishMedia`), Opt-in AI Pamphlet Scanner (`/api/scan-menu`), Read-Only Order History, Staff Team management, and Printable Bulk Table QR Sticker Studio.
- [x] `https://kasaqr.in` official brand identity (`KasaQrLogo`, favicon, OG card, `@mahishika.digital` → `https://mahishika.com` footer), SEO JSON-LD, Bing Webmaster verification (`/BingSiteAuth.xml`), and prod-only GTM/Clarity.
- [x] **Stories / SEO Blog CMS** (`https://kasaqr.in/stories` & `https://kasaqr.in/stories/<slug>`) with `RichTextEditor` and manual featured cover uploads.
- [x] **Daily Specials & Chef Recommendations** top-right hero showcase with multi-dish linking (1–12 dishes), `OfferReviewModal`, and inline promo tags (`Offer`/`Combo`/`B1G1`) across Checkout, KDS, Tracker, Order History, and Sales Reports.
- [x] Strict 10-digit Indian mobile validation (`^[6-9]\d{9}$`) and runtime `Failed to fetch` hardening.

---

## Phase 1 — Restaurant Onboarding Pipeline, Dual Lead Capture & Self-Tracking (`Completed — Ready for Testing`)

**Objective:** Turn every homepage inquiry and telecaller call into a live cafe on `https://kasaqr.in/<slug>/menu` quickly, keep the Google Sheet telecaller workflow intact, let restaurant owners track their live onboarding progress, and celebrate go-live on WhatsApp.

### Delivered Deliverables
- [x] **Dual Lead Capture on `https://kasaqr.in/`**: Homepage "Get Started in 15 Minutes" form (`Request onboarding`) sends leads in parallel (`Promise.allSettled`) to both the existing Google Apps Script telecaller spreadsheet AND Firestore (`/onboardingLeads` + PII-free `/onboardingTrackers`), returning a live tracking URL right on the confirmation card.
- [x] **Super Admin Onboarding & Leads Hub (`https://kasaqr.in/super-admin/onboarding`)**:
  - 5 KPI cards: Total Leads, New / Uncontacted, In Progress, Stalled (>24h), and Live Cafes.
  - Full lead CRUD: update any incoming homepage lead or add manual Telecaller / Walk-in / WhatsApp / Referral leads with strict 10-digit Indian mobile validation.
  - Pipeline stages: `New Lead` → `Telecaller Contacted` → `Menu Collected` → `Outlet Configured` → `QR Shared` → `Live` (plus `On Hold` and `Dropped`), with stage filters, stalled filter, and search.
  - Telecaller CRM fields: Assigned Telecaller, Next Follow-Up Date, Private Internal Notes (Super Admin only), and Public Status Note visible to the cafe owner.
- [x] **5-Step Go-Live Readiness Checklist**: Track `Profile & URL Created`, `Menu Uploaded (≥5 dishes)`, `Owner Login Granted`, `QR Pack Generated`, and `Test Order Verified` with live % bar + 1-click **Auto-Check Detected** against linked outlet data.
- [x] **1-Click Create Outlet from Lead**: Pre-fills outlet name, suggested slug (`https://kasaqr.in/<slug>/menu`), service layout, table count, and owner email; provisions outlet + staff access and links lead & tracker automatically.
- [x] **Restaurant Self-Tracking Progress Page (`https://kasaqr.in/onboarding/<trackingCode>`) & Restro Admin Banner**:
  - Public PII-free live tracker showing cafe name, stage badge, % progress bar, team note, 5-step milestones, and live Menu + Staff Login cards when ready.
  - Compact onboarding progress banner inside `RestroAdminView` for linked outlets (dismissible once live).
- [x] **Mark Cafe Live + WhatsApp "Onboarding Complete & Welcome" Kit**: 1-click go-live transition and prefilled WhatsApp message (`https://wa.me/91...`) + Copy Message action with live Menu URL, Staff Login URL, and Progress Tracker URL.
- [x] **PII-Isolated Firestore Security Rules**: Hardened & deployed `/onboardingLeads` (Super Admin only read/update/delete) and `/onboardingTrackers` (PII-free public `get` by code only, no public `list`).
- [x] **Phase 1 Add-On — Direct UPI ID Payments (0% Fee)**: Store outlet `upiId` + `upiPayeeName` in Onboarding / Super Admin / Restro Admin, render a dynamic exact-amount NPCI UPI QR code + deep link + optional last-4 UTR at checkout (`CheckoutDrawer`), and allow 1-click **`Confirm Paid`** in KDS & Restaurant Admin Order History (keeping Razorpay/Cashfree gateway auto-verification in Phase 4).
- [x] **Phase 1 Add-On — Leads Views, 80% Overlay, Bulk Excel Upload, Map Dishes & Mobile 60% Drawer**:
  - **Grid**, **Table**, and **List (semantic `<table>`)** views on `/super-admin/onboarding`, with clicking any lead opening an **80% width left-to-right detail overlay**.
  - **Bulk Upload** modal beside `Add Telecaller / Walk-in Lead` with sample Excel (`.xlsx`) download and strict format validation (`"Try again."` rejection on malformed sheets).
  - Step 2 **`Map Dishes to Restaurant`** tab inside the global 80% Add Restaurant overlay, Pure Veg menu dietary enforcement on `CustomerMenuView`, and a **60% left-to-right hamburger menu** beside the KasaQR logo across responsive viewports.

---

## Phase 2 — Subscriptions, Plans, Trial Tracking & Renewal Revenue (`Up Next`)

**Objective:** Give Super Admin visibility and control over monthly/yearly restaurant subscriptions, trial expiries, renewals, and recurring revenue (MRR/ARR).

### Planned Deliverables
- [ ] **Plan & Trial Fields per Outlet**: Assign plan tier (`Free Trial`, `Starter`, `Growth`, `Pro`), billing cycle (`Monthly` / `Annual`), monthly fee, start date, and renewal date.
- [ ] **Expiring Soon & Overdue Dashboard**: Highlight trials/subscriptions expiring in 7 days and overdue renewals with one-click WhatsApp renewal reminder templates.
- [ ] **Payment / Renewal Ledger**: Record manual UPI/Bank/Cash subscription payments with receipt reference numbers and payment dates.
- [ ] **Graceful Soft-Pause / Reactivate**: Temporarily pause overdue outlets without deleting menus or historical orders.
- [ ] **Revenue Summary Cards**: Active MRR, Collected This Month, Trials Converting, and Churned Outlets.

---

## Phase 3 — Outlet Health, Physical QR Dispatch & Security Vulnerability Audit (`Planned`)

**Objective:** Monitor live outlet adoption, track physical QR standee printing/dispatch, and complete the full security hardening audit before scaling.

### Planned Deliverables
- [ ] **Outlet Activity & Churn Risk Monitor**: Identify active vs. dormant outlets (0 orders in 7/14/30 days) and first-order milestones after go-live.
- [ ] **Physical QR Kit Dispatch Tracker**: Track `QR Designed` → `Sent to Print` → `Dispatched (Courier/Hand)` → `Placed on Tables` per outlet.
- [ ] **Dedicated Security Vulnerability Audit & Hardening**:
  - Audit and clean up legacy API endpoints (`api/generate-promo.ts`, legacy in-memory routes in `server.ts`), add rate limiting & strict origin checks.
  - Deep XSS & allowlist audit of `RichTextEditor.tsx` and `StoryDetailView.tsx`.
  - Expand `firestore.rules.test.ts` for `/onboardingLeads`, `/onboardingTrackers`, `/specials`, `/stories`, and `/storyMedia`.
  - Add HTTP security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) in `vercel.json`.

---

## Phase 4 — Growth, Sales Attribution, Franchise Scale & Live Payments (`Planned`)

**Objective:** Scale `https://kasaqr.in` with team performance tracking, franchise groups, automated SEO, and integrated commerce hardware.

### Planned Deliverables
- [ ] **Telecaller & Sales Rep Attribution**: Conversion rates, average time-to-live, and lead source ROI (`Homepage`, `Telecaller`, `Walk-in`, `WhatsApp`, `Referral`).
- [ ] **Verified Online Payments & Thermal KOT**: Razorpay / Cashfree UPI verification webhooks and ESC/POS thermal Kitchen Order Ticket printing.
- [ ] **WhatsApp Business Cloud API**: Automated onboarding updates and customer order-ready alerts.
- [ ] **Dynamic Sitemap & Programmatic Outlet SEO**: Auto-generated `/sitemap.xml` pulling live Stories and public partner outlets on `https://kasaqr.in`.
- [ ] **Multi-Branch Franchise Analytics**: Parent brand rollups across multiple outlets with consolidated GST/sales exports.
