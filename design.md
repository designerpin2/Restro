# Design System & Visual Tokens — KasaQR (`https://kasaqr.in`)

This document defines the complete visual language, brand identity, color tokens, typography hierarchy, surface modes, component styling conventions, and print rules for **KasaQR** (`https://kasaqr.in`).

---

## 1. Brand Identity & Assets

KasaQR blends **warm Indian hospitality editorial clarity** (light cream canvases, espresso inks, botanical forest green, and spiced saffron accents) with **high-contrast dark operational utility** for the Kitchen Display System (KDS).

| Brand Asset | Workspace Path | Production URL | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Wordmark Logo (Light Surfaces)** | `/public/assets/aistudio/kasaqr_logo_8fbe0a15.png` | `https://kasaqr.in/assets/aistudio/kasaqr_logo_8fbe0a15.png` | Rendered via `<KasaQrLogo tone="light" />` on Homepage header, Stories, Restaurant Admin, Public Tracker, and light login cards. |
| **White Wordmark Logo (Dark Surfaces)** | `/public/assets/aistudio/KasaQR_white_logo_78394a91.png` | `https://kasaqr.in/assets/aistudio/KasaQR_white_logo_78394a91.png` | Rendered natively via `<KasaQrLogo tone="dark" />` on dark backgrounds (Homepage Espresso Footer, Super Admin Login, dark KDS header). |
| **Favicon / App Mark** | `/public/assets/aistudio/kasaqr_fevicon_f6d33988.png` & `/public/favicon.ico` | `https://kasaqr.in/favicon.ico` | Browser tab icon, Apple touch icon, and bookmark badge. |
| **Social Preview Card (OG)** | `/public/og-image.png` (`1200×630`) | `https://kasaqr.in/og-image.png` | OpenGraph & Twitter Card share preview across `https://kasaqr.in`. |
| **Footer Attribution** | Text + External Link | `https://mahishika.com` | `Design and maintained by @mahishika.digital` (opens in new tab). |

### Logo Component Tokens (`src/components/KasaQrLogo.tsx`)
- **Sizes**:
  - `sm`: `h-6 sm:h-7` (`24px` mobile / `28px` desktop)
  - `md`: `h-7 sm:h-8` (`28px` mobile / `32px` desktop)
  - `lg`: `h-8 sm:h-9` (`32px` mobile / `36px` desktop)
- **Tone Variants**:
  - `tone="light"`: Renders `/assets/aistudio/kasaqr_logo_8fbe0a15.png` cleanly on warm cream/white headers and light cards.
  - `tone="dark"`: Renders `/assets/aistudio/KasaQR_white_logo_78394a91.png` directly on dark surfaces (footer, Super Admin login, dark KDS header) with no background pill container.

---

## 2. Theme Modes (Dual Surface System)

1. **Editorial Warm Light Theme** (Marketing Homepage, Stories Blog, Customer Storefront Menu, Checkout, Live Order Tracker, Restaurant Admin, Super Admin, Printable QR Posters):
   - Uses warm parchment/ivory backgrounds (`#FFFDF9`, `#FAF9F7`, `#F7F7F5`) instead of sterile blue-gray whites, paired with crisp hairline borders (`#E5E5E0`, `#ECECE7`) and deep charcoal-espresso inks (`#141413`, `#181512`).
2. **High-Contrast Dark Operational Theme** (Kitchen Display System — `KitchenDisplayView` & Dark Login/Console Accents):
   - Uses deep obsidian charcoal surfaces (`#121312`, `#1B1D1B`, `#2D302D`) with high-visibility mint/amber/crimson status cues so kitchen staff can scan tickets from across the pass under bright kitchen lights.

---

## 3. Color Tokens

### 3.1 Brand & Primary Action Tokens
| Token Name | Hex | Role & Usage |
| :--- | :--- | :--- |
| `--brand-forest` | `#166534` | Primary brand action (CTAs, active states, focus rings, Veg accent, confirmed statuses) |
| `--brand-forest-dark` | `#14532D` | Primary button hover, selection text, high-contrast headings |
| `--brand-forest-deep` | `#0F5132` | Deep emerald accents on Homepage cards & badges |
| `--brand-forest-tint` | `#F0FDF4` | Subtle green highlight surface |
| `--brand-forest-border` | `#BBF7D0` / `#86EFAC` | Positive badges, active promo/veg highlights |
| `--brand-saffron` | `#EA580C` | Secondary warm hospitality accent (KasaQR brand mark orange, Daily Specials & Promo CTAs) |
| `--brand-saffron-deep` | `#C2410C` | Promo tag text, warm hover states, featured highlights |
| `--brand-saffron-tint` | `#FFF7ED` | Daily Specials / Offer card soft wash |
| `--brand-saffron-border` | `#FED7AA` | Promo badge & warm accent borders |
| `--brand-meta-theme` | `#28326F` | Browser `<meta name="theme-color">` chrome accent |

### 3.2 Neutral Surface & Ink Tokens (Light Mode)
| Token Name | Hex | Role & Usage |
| :--- | :--- | :--- |
| `--surface-canvas-warm` | `#FFFDF9` | Homepage & Stories editorial page background |
| `--surface-canvas-soft` | `#FAF9F7` | Card subtle fill, secondary panel background |
| `--surface-canvas-app` | `#F7F7F5` | Default `<body>` application canvas |
| `--surface-muted` | `#F2F2EE` / `#F3F3EF` | Input backgrounds, subtle wells, table headers |
| `--surface-white` | `#FFFFFF` | Elevated cards, modals, drawers, printable light QR posters |
| `--border-hairline` | `#E5E5E0` | Primary card, input, and layout dividers |
| `--border-subtle` | `#ECECE7` | Soft section dividers & inner rows |
| `--border-strong` | `#C5C5BD` / `#D4D4CE` | Print borders and emphasized form controls |
| `--ink-primary` | `#141413` | Primary app copy, headings, prices, table numbers |
| `--ink-editorial` | `#181512` | Marketing homepage & story article body ink |
| `--ink-secondary` | `#3F3F3B` / `#4A423B` | Subheadings, secondary descriptions, strong metadata |
| `--ink-muted` | `#575752` / `#5C534A` | Captions, helper text, inactive tab labels |
| `--ink-subtle` | `#6B6B65` | Timestamps, secondary stats, placeholders |
| `--ink-faint` | `#8E8E87` | Disabled text and tertiary micro-labels |

### 3.3 Dark Mode Operational Tokens (Kitchen Display System)
| Token Name | Hex | Role & Usage |
| :--- | :--- | :--- |
| `--kds-bg` | `#121312` | KDS page canvas |
| `--kds-surface` | `#1B1D1B` | KDS ticket cards & column containers |
| `--kds-border` | `#2D302D` | KDS dividers & card outlines |
| `--kds-ink-primary` | `#F7F7F5` | High-contrast ticket item names & token numbers |
| `--kds-ink-secondary` | `#A3A6A1` / `#9B9F99` | Modifiers, timestamps, and metadata on dark surfaces |
| `--kds-ink-muted` | `#838781` | Low-priority labels on dark surfaces |

### 3.4 Semantic Status & Dietary Tokens
| Semantic Meaning | Text / Strong | Surface Tint | Border | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Success / Veg / Ready** | `#15803D` / `#166534` | `#F0FDF4` | `#BBF7D0` / `#86EFAC` | Order Ready, Veg icon (`DietIcon`), Published Story, Active Outlet |
| **Warning / Preparing / Combo** | `#B45309` / `#D97706` | `#FFFBEB` | `#FDE68A` / `#FCD34D` | Preparing ticket, 90s cancel countdown, Draft Story, Promo highlights |
| **Danger / Non-Veg / Error** | `#B91C1C` / `#991B1B` / `#7F1D1D` | `#FEF2F2` | `#FECACA` / `#FCA5A5` | Form validation errors, Non-Veg icon, Cancelled order, Delete actions |
| **Promo Tag Badge** | `#C2410C` | `#FFF7ED` | `#FED7AA` | Inline `Offer` / `Combo` / `B1G1` tag beside order items |

### 3.5 Onboarding Pipeline & Progress Tracker Tokens (`SuperAdminOnboardingPanel`, `PublicOnboardingTrackerView`, `RestroAdminView`)
| Stage / Element | Text / Fill | Surface Tint | Border | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **New Lead** | `#9A3412` | `#FFF7ED` | `#FED7AA` | Freshly captured homepage / manual lead |
| **Telecaller Contacted** | `#1D4ED8` | `#EFF6FF` | `#BFDBFE` | First call/WhatsApp completed |
| **Menu Collected** | `#6D28D9` | `#F5F3FF` | `#DDD6FE` | Outlet menu received from owner |
| **Outlet Configured** | `#B45309` | `#FFFBEB` | `#FDE68A` | Outlet slug, dishes & login provisioned |
| **QR Shared** | `#0F766E` | `#F0FDFA` | `#99F6E4` | Printable QR pack delivered to cafe |
| **Live (Complete)** | `#166534` | `#F0FDF4` | `#BBF7D0` | Cafe live on `https://kasaqr.in/<slug>/menu` |
| **On Hold / Dropped** | `#575752` / `#991B1B` | `#F4F4F0` / `#FEF2F2` | `#D4D4CE` / `#FECACA` | Paused or closed leads |
| **Progress Bar Fill** | `#EA580C` (in progress) / `#166534` (100% live) | `#ECECE7` (track) | — | Go-Live readiness % bar on Super Admin, Restro Admin banner, and `/onboarding/<trackingCode>` |
| **WhatsApp Go-Live CTA** | `#FFFFFF` on `#15803D` (`hover: #166534`) | — | — | Native `<a href="https://wa.me/91...">` "Send Onboarding Complete & Welcome" button |

---

## 4. Font Tokens & Typography Hierarchy

Configured in `index.html` (Google Fonts) and `src/index.css` (`@theme`):

```css
@theme {
  --font-display: "Fraunces", Georgia, serif;
  --font-sans: "Poppins", -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, monospace;
}
```

### Type Scale & Hierarchy
| Level | Font Token | Size & Weight | Line Height / Tracking | Where Used |
| :--- | :--- | :--- | :--- | :--- |
| **Display Hero (`H1`)** | `--font-display` (`Fraunces`) | `32px–56px` (`text-3xl sm:text-5xl`), `600–700`, `text-wrap: balance` | Tight (`leading-[1.08]`, `-0.02em`) | Homepage hero headline, Story article title, Outlet hero name |
| **Section Heading (`H2`)** | `--font-display` (`Fraunces`) | `24px–36px` (`text-2xl sm:text-3xl`), `600–700`, `text-wrap: balance` | `leading-tight` | Marketing section titles, Daily Specials headline, Stories headings |
| **Card / Modal Heading (`H3`)** | `--font-sans` (`Poppins`) | `16px–20px` (`text-base sm:text-lg`), `600` | `leading-snug` | Dish names, modal headers, admin panel cards |
| **Body Primary** | `--font-sans` (`Poppins`) | `14px–16px` (`text-sm sm:text-base`), `400–500` | `leading-relaxed` | Descriptions, story paragraphs, onboarding form copy |
| **UI Labels & Controls** | `--font-sans` (`Poppins`) | `12px–14px` (`text-xs sm:text-sm`), `500–600` | `leading-normal` | Navigation tabs, buttons, form labels, filter chips |
| **Micro-Tags & Badges** | `--font-sans` (`Poppins`) | `10px–11px` (`text-[10px]` / `text-[11px]`), `600` | Uppercase / crisp tracking | Inline promo tags (`Offer`/`Combo`/`B1G1`), status chips, timestamps |
| **Numeric / Tokens / KPIs** | `--font-mono` (`JetBrains Mono`) + `.tabular-nums` | `13px–28px`, `500–600` | Monospace tabular alignment | Order token numbers (`#108`), INR prices (`₹240`), countdown timers (`01:12`), KPI figures |

---

## 5. Layout, Elevation, Motion & Interaction Rules

- **Containers**: Max-width `max-w-7xl` (`1280px`) on homepage/admin dashboards and `max-w-3xl`–`max-w-4xl` on Story reading views for comfortable 60–75 character line measure.
- **Border Radius**: Crisp editorial rounding — `rounded-xl` (`12px`) for cards/inputs, `rounded-2xl` (`16px`) for hero banners/modals/drawers, `rounded-lg` (`8px`) for buttons, `rounded-md` (`6px`) for compact inline promo tags (avoiding excessive pill bloat).
- **Elevation**: Prefer crisp `1px` borders (`border-[#E5E5E0]`) over heavy drop shadows; reserve subtle `shadow-sm` / `shadow-xl` for sticky bars, pop-up modals (`OfferReviewModal`, `MenuItemModal`), and slide-over `CheckoutDrawer`.
- **Accessibility & Mobile Ergonomics**:
  - Visible keyboard focus ring globally: `:focus-visible { outline: 2px solid #166534; outline-offset: 2px; }`.
  - Mobile input zoom guard (`src/index.css`): all text/tel/email/select/textarea fields enforce `font-size: 16px` below `640px`.
  - Tap targets sized to `≥ 44px` height on interactive buttons and mobile drawers.
  - Horizontal overflow strictly clipped (`overflow-x: clip`) on `html` and `body`.
- **Slide-Over Drawers & Overlays (`motion/react`)**:
  - **Mobile Navigation Drawer (`App.tsx`, `HomePage.tsx`)**: Triggered by the hamburger menu icon directly beside `<KasaQrLogo />`, sliding **left-to-right** at **60% viewport width** (`w-[60vw] min-w-[240px] max-w-[360px]`, spring transition).
  - **Super Admin Command Overlays (`SuperAdminAddRestaurantOverlay.tsx`, `SuperAdminOnboardingPanel.tsx`)**: Open **left-to-right** at **80% viewport width** (`w-[95vw] sm:w-[80vw] max-w-[1280px]`) with backdrop blur, Escape dismissal, and sticky headers.
- **Direct UPI Payment States (`CheckoutDrawer`, `KitchenDisplayView`, `RestroAdminView`, `LiveOrderTracker`)**:
  - Pending UPI verification uses warm amber tokens (`#FFFBEB` / `#D97706` / `#FDE68A` on light, `#F59E0B` border accent on dark KDS) with a high-contrast forest green 1-click **`Confirm Paid`** action (`#166534`).
- **KDS Live Order Motion (`src/index.css` & `KitchenDisplayView.tsx`)**:
  - Active live ticket cards across all 4 KDS columns animate smoothly on enter, exit, and column reflow via `AnimatePresence mode="popLayout"` + `motion.article` (`layout="position"`, `280ms`, `cubic-bezier(0.22, 1, 0.36, 1)`) paired with `.kds-ticket-card` CSS transitions.
  - Newly arriving `placed` orders pulse with `.kds-ticket-new-pulse` (amber `#F59E0B` border & ambient outer glow for 14 seconds) plus a crisp pulsing live dot (`.kds-live-dot-ring`) and `"NEW"` typographic cue, while the `1. Incoming Queue` KPI card triggers `.kds-queue-kpi-pulse`.
  - All KDS keyframe animations and card transitions automatically disable under `@media (prefers-reduced-motion: reduce)`.
- **Icons**: Exclusive use of `lucide-react` (`1.75–2px` stroke) plus custom Indian FSSAI-style `<DietIcon />` (green square+dot for Veg, red square+dot for Non-Veg).

---

## 6. Print Design Tokens (QR Sticker Studio)

Defined in `@media print` inside `src/index.css` for `QrPitchStudio.tsx`:
- `.no-print`: Hides navigation, controls, and buttons during printing.
- `.print-light-card`: White background (`#FFFFFF`), `#141413` ink, `1px solid #D4D4CE` border, `break-inside: avoid`, `print-color-adjust: exact`.
- `.print-footer-box`: Dedicated separated attribution footer (`#F7F7F5` fill, `1px solid #D8D8D1` border) displaying `Maintained by Mahishka Digal.`.
- `.print-qr-grid`: Automatic 2-column print grid (`gap: 16px`) for bulk Table QR sheets (`1–100` tables).
