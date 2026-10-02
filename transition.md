# Thirdnod Admin — Transition Plan

Migrating the admin panel from the main **thirdnod** app into the standalone **thirdnodadmin** repo.  
Same Neon database, same auth sessions, independent deployment.

---

## Inventory Summary

| Category            | Count |
|---------------------|-------|
| Admin route files   | 11    |
| Server function files | 10  |
| Admin components    | 20    |
| Inline Zod schemas  | 25+   |
| Admin auth module   | 1     |
| Total dedicated files | 44  |

---

## Project Tracker

### Phase 0 — Foundation & Cleanup

> Get the scaffolded project buildable and runnable. Wire up dependencies the main app has but admin still needs. No feature work — just plumbing.

- [x] **0.1** Project scaffold (TanStack Start, Vite 8, React 19, Drizzle, Better Auth, Tailwind v4, shadcn config, DB schema copied, port 3200)
- [x] **0.2** Add R2 storage integration
- [x] **0.3** Add email integration
- [x] **0.4** Install shadcn/ui base components
- [x] **0.5** Add rate limiter
- [x] **0.6** ✅ Milestone: dev server boots, login works, dashboard shows live stats

### Phase 1 — Core Admin Features

> Bring the four main management pages to full feature parity with the embedded admin.

- [x] **1.1** Port shared admin components (ImageUploader, MultiImageUploader, ToggleField, CountBadge)
- [x] **1.2** Users — full feature parity
- [x] **1.3** Moderation — full feature parity
- [x] **1.4** Dashboard — full feature parity
- [x] **1.5** Notes — enhanced (already scaffolded, needs action buttons)

### Phase 2 — Shop Management

> The largest surface area — 6 routes, 5 function files, 6 components. Requires R2 uploads and TipTap.

- [x] **2.1** Add TipTap rich text editor dependency
- [x] **2.2** Products — listing, detail page, CRUD
- [x] **2.3** Categories — CRUD with parent/child hierarchy
- [x] **2.4** Vendors — CRUD, product management, bulk transfers
- [x] **2.5** Shipping — zones, rates, country assignment

### Phase 3 — Content & Design Management

> Manages the visual building blocks users choose when creating notes. Requires R2 uploads.

- [x] **3.1** Port content helpers and shared utilities
- [x] **3.2** Content route — 5-tab interface (Backgrounds, Notes, Fonts, Messages, Defaults)
- [x] **3.3** Port content server functions (10 functions)

### Phase 4 — System & Email Configuration

> The most complex single route — 4 tabs with distinct data, forms, and a live template preview.

- [x] **4.1** Settings — Platform Settings tab (inline JSON edit)
- [x] **4.2** Settings — Feature Flags tab (toggle switches)
- [x] **4.3** Settings — Email Delivery tab (SMTP config, status banner, test send)
- [x] **4.4** Settings — Email Templates tab (editor, variables, live preview, test send)
- [x] **4.5** Port full settings server functions (10 functions)

### Phase 5 — New Capabilities

> Features not in the embedded admin. Additive — don't block cutover. Prioritize by operational need.

- [x] **5.1** Order fulfillment management
- [x] **5.2** Physical delivery management
- [x] **5.3** Gift card administration
- [x] **5.4** Discount code management
- [x] **5.5** Workspace oversight
- [x] **5.6** Audit log viewer
- [x] **5.7** Analytics dashboard

### Phase 6 — Cutover & Cleanup

> Remove admin from thirdnod, deploy standalone, run both in parallel, then switch.

- [ ] **6.1** Deploy standalone admin to Vercel
- [ ] **6.2** Parallel running period (1–2 weeks)
- [ ] **6.3** Remove admin from thirdnod
- [ ] **6.4** Add /admin/* redirect in thirdnod
- [ ] **6.5** Establish schema synchronization process

---

## Phase Details

### Phase 0 — Foundation & Cleanup

#### 0.1 Project scaffold ✅

Already complete. TanStack Start v1, React 19, Tailwind CSS v4, shadcn/ui (base-lyra), Drizzle ORM on Neon PostgreSQL, Better Auth. Runs on port 3200. DB schema (21 files) copied from thirdnod.

#### 0.2 Add R2 storage integration

Admin needs image uploads for products, categories, assets, fonts, and swatches.

**Work:**
- Add `@aws-sdk/client-s3` and `sharp` dependencies
- Port `src/lib/r2.ts` from thirdnod (R2 client initialization, lazy proxy)
- Port `src/lib/services/storage.ts` (storeInR2, resizeSquare, optimizeImage, sanitizeFilename, replaceExtension, validateFile)
- Port `src/lib/constants.ts` (ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_MB, ALLOWED_FOLDERS)
- Port `src/lib/upload.functions.ts` — admin upload only (uploadImage with folder validation, concurrency limiter). Do not port user-facing upload functions (uploadContributionPhoto, uploadContributionAudio, uploadNoteAudio)
- Add env vars to `src/lib/env.ts`: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL
- Update `.env.example`

**Files created:**
- `src/lib/r2.ts`
- `src/lib/services/storage.ts`
- `src/lib/constants.ts`
- `src/lib/upload.functions.ts`

#### 0.3 Add email integration

Required for SMTP testing and template test-sends in the settings panel (Phase 4).

**Work:**
- Add `@aws-sdk/client-sesv2` and `nodemailer` dependencies
- Port `src/lib/email.ts` (sendEmail, escapeHtml)
- Port `src/lib/email-templates.ts` (buildEmailHtml)
- Add env vars: AWS_SES_REGION, AWS_SES_ACCESS_KEY_ID, AWS_SES_SECRET_ACCESS_KEY, SES_FROM_EMAIL

**Files created:**
- `src/lib/email.ts`
- `src/lib/email-templates.ts`

#### 0.4 Install shadcn/ui base components

```bash
pnpm dlx shadcn@latest add button card input dialog tabs badge select textarea separator tooltip dropdown-menu
```

- Port `src/components/error-screen.tsx` from thirdnod
- Wire ErrorScreen into `__root.tsx` and `_admin.tsx` error components

#### 0.5 Add rate limiter

- Port `src/lib/rate-limit.ts` from thirdnod (in-memory rate limiter used by upload endpoints and auth API route)

#### 0.6 Milestone: bootable

With `.env` populated (same DATABASE_URL, BETTER_AUTH_SECRET, ENCRYPTION_KEY as thirdnod):
- `pnpm dev` starts on http://localhost:3200
- Login page renders
- Admin user reaches dashboard with live stats from shared database
- No console errors

---

### Phase 1 — Core Admin Features

#### 1.1 Port shared admin components

Port the 4 utility components used across admin pages:

| Component | File | Purpose |
|-----------|------|---------|
| ImageUploader | `src/components/admin/image-uploader.tsx` | Single file upload with preview, URL paste, upload status. Props: label, value, onChange, folder, required |
| MultiImageUploader | `src/components/admin/multi-image-uploader.tsx` | Drag-and-drop, multi-file selection, parallel uploads with per-file status, retry on failure. Exports nameFromFilename() and UploadResult type |
| ToggleField | `src/components/admin/toggle-field.tsx` | Styled toggle switch. Props: label, checked, onChange |
| CountBadge | `src/components/admin/count-badge.tsx` | Small pill badge, hidden if count=0. Props: count |

#### 1.2 Users — full feature parity

The scaffold has a basic table. Needs to be upgraded to match thirdnod:

**Server functions to port (from `admin-users.functions.ts`):**
- `getAdminUsers(filters)` — paginated (PAGE_SIZE=30), filters by search (name/email/username ilike), status, role. Joins aggregated note-sent and note-received counts. Returns `{ items, total, hasMore, nextOffset }`
- `getAdminUser(userId)` — full user detail including recent notes (10), flag report count
- `updateUserStatus({ userId, status })` — requires admin. Validates caller has higher role than target. If banned/suspended, deletes all user sessions
- `updateUserAdminRole({ userId, adminRole })` — requires super_admin. Cannot modify own role

**UI features to add:**
- Expandable row detail panel (avatar, display name, username, email, bio, email-verified badge, notes sent/received counts, flag count, join date)
- Status change dropdown (active / suspended / banned) with role-hierarchy enforcement
- Admin role assignment dropdown (requires super_admin) with self-modification guard
- "Load more" pagination

#### 1.3 Moderation — full feature parity

**Server functions to port (from `admin-moderation.functions.ts`):**
- `getFlaggedNotes(filters)` — paginated (limit 20), filters by status (pending/dismissed/action_taken/all). Joins flag reports with notes, note recipients, reporter/reviewer/sender user names
- `reviewFlagReport({ flagId, action, actionNote })` — actions: dismiss, hide (sets hiddenFromWall=true), delete (soft-delete note), suspend_sender (suspends user + soft-deletes note)

**UI features to add:**
- Expandable flag detail panel (report description, note content preview with summary + message body + note status, sender/recipient/reporter names, resolution info if already acted on)
- Action buttons: Dismiss, Hide note, Delete note, Suspend sender
- Action note text area
- Filter tabs (Pending / Actioned / Dismissed / All)

#### 1.4 Dashboard — full feature parity

Scaffold is mostly complete. Remaining:
- Match 4-column card grid (scaffold uses 3-column)
- Match 8 stat cards: Total Users (today/week sub), Notes Sent (pending sub), Gift Cards Issued, Shop Orders, Physical Deliveries, Active Flags, New This Month, Notes Pending

#### 1.5 Notes — enhanced

Scaffold has basic listing. Add:
- Note detail view (message body preview, recipient info, delivery status)
- Status change actions (hide / delete) with confirmation
- Link to view note on thirdnod

---

### Phase 2 — Shop Management

#### 2.1 Add TipTap rich text editor

Product descriptions use TipTap. Add dependencies:
```bash
pnpm add @tiptap/react @tiptap/starter-kit @tiptap/extension-placeholder @tiptap/extension-underline
```

Port or create a `RichTextEditor` component for product description editing.

#### 2.2 Products — listing, detail, CRUD

**Server functions (from `admin-products.functions.ts`) — 10 functions:**
- `getAdminProducts(filters)` — search, status filter, category filter. Joins vendor, primary image, variant count
- `getAdminProduct(id)` — full detail with variants, images, category assignments
- `upsertAdminProduct(data)` — create/update with auto-slug, category assignment in transaction
- `deleteAdminProduct(id)` — soft-delete
- `bulkDeleteAdminProducts(ids)` — soft-delete up to 100
- `upsertAdminVariant(data)` — create/update variant
- `deleteAdminVariant(id)` — hard-delete
- `addAdminProductImage(data)` — add image, manage primary flag, auto display order
- `updateAdminProductImage(data)` — update alt text and primary flag
- `deleteAdminProductImage(id)` — hard-delete

**Routes:**
- `src/routes/_admin/shop/products.index.tsx` — product listing with search, status filter, vendor/SKU display, price (base/sale), stock warnings, featured star, delete confirmation
- `src/routes/_admin/shop/products.$productId.tsx` — 3-tab detail page:
  - Details: full edit form (name, slug, SKU, description via RichTextEditor, prices, weight, stock, low stock threshold, status, display order, category checkboxes, featured toggle, vendor info read-only)
  - Variants: variant CRUD (name, SKU, price adjustment, stock, weight, active)
  - Images: upload, primary toggle, alt text, delete

#### 2.3 Categories — CRUD with hierarchy

**Server functions (from `admin-categories.functions.ts`) — 3 functions:**
- `getAdminCategories()` — all categories sorted by display order
- `upsertAdminCategory(data)` — create/update (name, description, imageUrl, parentId, displayOrder, active)
- `deleteAdminCategory(id)` — deletes category and all product-category assignments

**UI:** two-level parent/child hierarchy, image upload per category, display order, active toggle, cascade-delete warning.

#### 2.4 Vendors — CRUD, product management, transfers

**Server functions (from `admin-vendors.functions.ts`) — 5 functions:**
- `getAdminVendors()` — all vendors with product counts
- `getAdminVendorDetail(id)` — vendor details with all products including primary images
- `upsertAdminVendor(data)` — create/update. If deactivating active vendor, archives all its products
- `deleteAdminVendor(id)` — blocks if vendor has non-deleted products
- `transferProducts({ productIds, targetVendorId })` — moves products to another vendor

**Components to port (5):**
- `shop/vendor-detail-constants.ts` — INPUT_CLASS, STATUS_LABELS, STATUS_COLORS, ProductFormState, DEFAULT_PRODUCT_FORM
- `shop/vendor-edit-form.tsx` — VendorEditForm (name, country, currency, contact info, notes, active toggle, deactivation warning)
- `shop/add-product-form.tsx` — AddProductForm (full product creation form within vendor detail)
- `shop/product-row.tsx` — ProductRow (image, name, SKU, price, stock, status, actions, bulk mode)
- `shop/bulk-action-bar.tsx` — BulkActionBar (transfer to vendor selector, delete actions)

**Routes:**
- `src/routes/_admin/shop/vendors.index.tsx` — add form, vendor list, delete guard
- `src/routes/_admin/shop/vendors.$vendorId.tsx` — edit form, product list, bulk mode, per-product actions

#### 2.5 Shipping — zones, rates, country assignment

**Server functions (from `admin-shipping.functions.ts`) — 5 functions:**
- `getAdminShippingData()` — all zones, zone-country mappings, rates
- `upsertAdminShippingZone(data)` — create/update zone with country assignments in transaction
- `deleteAdminShippingZone(id)` — hard-delete (cascades)
- `upsertAdminShippingRate(data)` — create/update rate (validates weight range, price format)
- `deleteAdminShippingRate(id)` — hard-delete

**UI:** zone CRUD with country chip selection and custom code input, rate CRUD per zone (price, currency, weight range, estimated days, active), expandable zone cards.

---

### Phase 3 — Content & Design Management

#### 3.1 Port content helpers

- `src/components/admin/content/content-helpers.tsx` — inputClass CSS, isDuplicateName(), deduplicateBulk(), Empty placeholder component

#### 3.2 Content route — 5-tab interface

Replace placeholder content page with full tabbed interface. Port 5 section components:

| Tab | Component | Features |
|-----|-----------|----------|
| Backgrounds | `AssetSection` | CRUD for design assets (solid_color, texture, abstract, softwash types), card grid with preview, type badge, bulk import |
| Notes | `NoteSwatchesSection` | Swatch CRUD with preview images, bulk import |
| Fonts | `FontsSection` | Font CRUD (name, family, fileUrl, previewUrl, category), active/hidden/needs-URL status, bulk import |
| Messages | `SuccessHeadingsSection` | Success modal headings, add/remove/reorder, max 20 |
| Defaults | `DefaultDesignSection` | Visual picker for default background, swatch, font with thumbnail buttons |

**Files:**
- `src/components/admin/content/asset-section.tsx`
- `src/components/admin/content/note-swatches-section.tsx`
- `src/components/admin/content/fonts-section.tsx`
- `src/components/admin/content/success-headings-section.tsx`
- `src/components/admin/content/default-design-section.tsx`
- `src/routes/_admin/content.tsx`

#### 3.3 Port content server functions

**From `admin-content.functions.ts` — 10 functions:**
- `getAdminContentData()` — all design assets, note swatches, fonts (ordered by displayOrder then createdAt)
- `upsertAdminAsset(data)` — create/update. Solid colors require colorHex; other types require fileUrl
- `deleteAdminAsset(id)` — hard-delete
- `upsertAdminFont(data)` — create/update (name, familyName, fileUrl, previewUrl, category, active, displayOrder)
- `deleteAdminFont(id)` — hard-delete
- `upsertAdminNoteSwatch(data)` — create/update (name, previewUrl, customization JSON, active, displayOrder)
- `deleteAdminNoteSwatch(id)` — hard-delete
- `saveSuccessHeadings({ headings })` — saves array (1-20) as platform setting
- `getDefaultDesignConfig()` — returns platform setting (backgroundId, swatchId, fontId)
- `saveDefaultDesignConfig(data)` — saves default design config

---

### Phase 4 — System & Email Configuration

#### 4.1–4.2 Platform Settings & Feature Flags

Upgrade the scaffold's basic settings page:
- **Platform Settings** (`PlatformSettingsSection`) — key/description/JSON-value list, inline edit with JSON textarea
- **Feature Flags** (`FeatureFlagsSection`) — key/description/badge list, toggle switches

**Components:**
- `src/components/admin/settings/platform-settings-section.tsx`
- `src/components/admin/settings/feature-flags-section.tsx`

#### 4.3 Email Delivery (SMTP)

- **SmtpSection** — SMTP config form (host, port, username, password, from email/name, encryption), status banner (custom SMTP / AWS SES / not configured), delete config, test email sender

**Component:** `src/components/admin/settings/smtp-section.tsx`

#### 4.4 Email Templates

- **TemplatesSection** — template list with add/edit/delete. Lazy-loads TemplateEditor
- **TemplateEditor** — full editor: slug, name, subject, template variable management (name, description, sample value), HTML body textarea, live preview with DOMPurify sanitization, plain text body, active toggle, test send

Add `dompurify` dependency.

**Components:**
- `src/components/admin/settings/templates-section.tsx`
- `src/components/admin/settings/template-editor.tsx`

#### 4.5 Port settings server functions

**From `admin-settings.functions.ts` — 10 functions:**
- `getAdminSettingsData()` — SMTP config (password masked), env fallback status, SES region, email templates
- `saveSmtpConfig(data)` — saves/updates SMTP config, encrypts password
- `deleteSmtpConfig()` — removes smtp_config setting
- `testSmtpConnection({ recipientEmail })` — sends test email
- `upsertEmailTemplate(data)` — create/update template
- `deleteEmailTemplate({ id })` — hard-delete
- `sendTestTemplateEmail({ templateId, recipientEmail })` — sends template with sample variables
- `getPlatformSettings()` — all settings as { id, key, valueJson, description, updatedAt }
- `updatePlatformSetting({ id, value })` — updates single setting
- `getFeatureFlags()` / `updateFeatureFlag({ id, enabled })` — list and toggle

---

### Phase 5 — New Capabilities

Features that don't exist in the embedded admin. Additive — don't block cutover. Each is independent.

#### 5.1 Order fulfillment management ✅

Full fulfillment workflow built:
- Expandable order detail panel with order summary, price breakdown, shipping address
- Forward-only status progression (pending → confirmed → processing → shipped → delivered, plus cancel side-path) with confirmation dialogs
- Per-item fulfillment tracking: carrier + tracking number input, mark shipped/delivered with timestamps
- Record-only refund initiation (full / partial) with reason — actual refund via payment provider dashboard
- Internal notes (single text field, inline edit)
- Search by order number, customer name, or email
- Line items join product/variant/gift card names and SKUs

**Server functions (6):** `getAdminOrders` (search + status filter + pagination), `getAdminOrderDetail` (order + items + payments + allowed transitions), `updateOrderStatus` (forward-only validation), `updateOrderItemFulfillment` (per-item tracking), `initiateRefund` (full/partial with payment status cascade), `updateOrderNotes`

**Tables:** `orders`, `order_items`, `payments`, `products`, `product_variants`, `gift_card_products`

#### 5.2 Physical delivery management

Tables exist but have no admin UI:
- Delivery partner CRUD (`delivery_partners`)
- Physical delivery queue with status tracking (`physical_delivery_orders`)
- Delivery status history timeline (`delivery_status_history`)

#### 5.3 Gift card administration ✅

Full gift card admin built with 3-tab interface:
- **Providers tab:** CRUD with expandable detail panel, API key management (encrypted), country/currency assignment per provider, active/inactive/suspended status, delete guard (blocks if transactions exist)
- **Products tab:** CRUD with search, provider filter, visibility filter, inline featured/visibility toggles, image preview, value range & fixed values display, delete guard (blocks if transactions exist)
- **Transactions tab:** Read-only listing with search (buyer name/email, external TX ID), status filter, provider filter, expandable detail panel showing buyer, product, provider, value, commission, delivery status, error messages

**Server functions (10):** `getAdminProviders`, `getAdminProviderDetail`, `upsertAdminProvider`, `deleteAdminProvider`, `upsertProviderCountry`, `deleteProviderCountry`, `getAdminGiftCardProducts`, `upsertAdminGiftCardProduct`, `deleteAdminGiftCardProduct`, `toggleGiftCardProductVisibility`, `toggleGiftCardProductFeatured`, `getAdminGiftCardTransactions`

**Tables:** `gift_card_providers`, `gift_card_provider_countries`, `gift_card_products`, `gift_card_transactions`

#### 5.4 Discount code management ✅

Full discount code admin built:
- Listing with search (code/description), status filter (active/inactive/expired/scheduled), type filter (percentage/fixed amount), pagination
- Create/edit form: code (auto-uppercase), type, value with validation (percentage capped at 100%), description, min order amount, max discount cap, total/per-user usage limits, start/expiry dates, active toggle
- Expandable detail panel with all discount metadata and usage history (user, order number, date)
- Inline activate/deactivate toggle
- Delete guard: blocks deletion if discount has been used (must deactivate instead)
- Copy-to-clipboard on discount code
- Sidebar nav entry with TicketPercent icon

**Server functions (5):** `getAdminDiscounts` (search + status + type filter + pagination), `getAdminDiscountDetail` (discount + usage history with user/order joins), `upsertAdminDiscount` (create/update with validation), `deleteAdminDiscount` (blocks if usage exists), `toggleAdminDiscountActive`

**Tables:** `discount_codes`, `discount_usage`

#### 5.5 Workspace oversight

The teams/workspace system has extensive tables but zero platform-level admin visibility:
- Workspace listing with subscription status, member count, budget usage
- Workspace detail view (members, invitations, points config, integrations)
- Store product and redemption oversight
- Milestone event monitoring

**Tables:** `workspaces`, `workspace_members`, `workspace_invitations`, `workspace_budget_usage`, `workspace_store_products`, `workspace_store_redemptions`, `milestone_events`, `workspace_integrations`

#### 5.6 Audit log viewer ✅

**Implemented:**
- `logAdminAction()` utility in `admin-audit.functions.ts` — fire-and-forget logging helper that never breaks the main operation
- Audit logging wired into all 57 POST mutation functions across 14 server function files (users, moderation, orders, settings, notes, categories, content, delivery, gift-cards, products, discounts, shipping, vendors, workspaces)
- `getAdminAuditLogs` — paginated log query with filters by action, target type, admin, date range, search
- `getAuditFilterOptions` — dynamic filter options populated from actual log data
- `getAdminInternalNotes` / `upsertAdminInternalNote` / `deleteAdminInternalNote` — full CRUD for admin-to-admin internal notes on any entity
- Route: `/_admin/audit` with two tabs:
  - **Activity Log** — filterable table with expandable detail rows, date range pickers, admin/action/target filters, load-more pagination
  - **Internal Notes** — notes viewer with create/edit/delete, target type filter, search
- Sidebar nav: ScrollText icon under System section

#### 5.7 Analytics dashboard ✅

**Implemented:**
- Recharts-powered analytics dashboard with interactive period switching (daily/weekly/monthly)
- Summary cards with 30-day vs previous 30-day comparison and percentage change indicators
- User growth area chart with daily/weekly/monthly period selector
- Note activity bar chart showing created vs published notes side-by-side
- Revenue & orders dual-axis area chart (revenue left axis, order count right axis)
- Top search queries table from `search_query_logs` (query, search count, avg results)
- Geographic distribution bar chart from `users.countryCode` (horizontal bars with proportional fill)
- Custom chart tooltip component matching admin panel design
- Loading overlay on period switches with client-side data fetching
- Sidebar nav entry with BarChart3 icon under Overview section

**Server functions (6):** `getAnalyticsSummary` (30d vs prev 30d for users, notes, revenue, orders with pct change), `getUserGrowthData` (time-bucketed user registrations), `getNoteActivityData` (created + published notes by period), `getRevenueData` (completed payments revenue + order count), `getTopSearchQueries` (top 20 queries with avg result count), `getGeographicDistribution` (user count by country code)

**Tables:** `users`, `notes`, `payments`, `orders`, `search_query_logs`

---

### Phase 6 — Cutover & Cleanup

#### 6.1 Deploy standalone admin to Vercel

- Set up a separate Vercel project for thirdnodadmin
- Configure environment variables (same DB, same auth secret, same encryption key)
- Assign subdomain (e.g. `admin.thirdnod.com`)
- Test all features end-to-end against production database

#### 6.2 Parallel running period

Run both admin panels simultaneously for 1–2 weeks:
- Verify every action in standalone admin produces the same DB mutations
- Test edge cases: role hierarchy enforcement, concurrent edits, upload failures
- Confirm auth session sharing works across domains (cookie config, sameSite)

#### 6.3 Remove admin from thirdnod

After validation, delete from thirdnod:

**Routes (11 files):**
- `src/routes/admin.tsx` (layout)
- `src/routes/admin/dashboard.tsx`
- `src/routes/admin/users.tsx`
- `src/routes/admin/moderation.tsx`
- `src/routes/admin/content.tsx`
- `src/routes/admin/settings.tsx`
- `src/routes/admin/shop/products.index.tsx`
- `src/routes/admin/shop/products.$productId.tsx`
- `src/routes/admin/shop/categories.tsx`
- `src/routes/admin/shop/vendors.index.tsx`
- `src/routes/admin/shop/vendors.$vendorId.tsx`
- `src/routes/admin/shop/shipping.tsx`

**Components (20 files):**
- `src/components/admin/image-uploader.tsx`
- `src/components/admin/multi-image-uploader.tsx`
- `src/components/admin/toggle-field.tsx`
- `src/components/admin/count-badge.tsx`
- `src/components/admin/content/content-helpers.tsx`
- `src/components/admin/content/asset-section.tsx`
- `src/components/admin/content/note-swatches-section.tsx`
- `src/components/admin/content/fonts-section.tsx`
- `src/components/admin/content/success-headings-section.tsx`
- `src/components/admin/content/default-design-section.tsx`
- `src/components/admin/settings/platform-settings-section.tsx`
- `src/components/admin/settings/feature-flags-section.tsx`
- `src/components/admin/settings/smtp-section.tsx`
- `src/components/admin/settings/templates-section.tsx`
- `src/components/admin/settings/template-editor.tsx`
- `src/components/admin/shop/vendor-detail-constants.ts`
- `src/components/admin/shop/add-product-form.tsx`
- `src/components/admin/shop/product-row.tsx`
- `src/components/admin/shop/vendor-edit-form.tsx`
- `src/components/admin/shop/bulk-action-bar.tsx`

**Server functions (10 files):**
- `src/lib/admin.functions.ts`
- `src/lib/admin-auth.ts`
- `src/lib/admin-users.functions.ts`
- `src/lib/admin-products.functions.ts`
- `src/lib/admin-categories.functions.ts`
- `src/lib/admin-moderation.functions.ts`
- `src/lib/admin-vendors.functions.ts`
- `src/lib/admin-shipping.functions.ts`
- `src/lib/admin-content.functions.ts`
- `src/lib/admin-settings.functions.ts`

**Also:**
- Remove admin-only upload logic from `upload.functions.ts`
- Keep `adminRole` on users table (shared data)
- Keep `admin_action_logs` / `admin_internal_notes` schemas (shared data)

#### 6.4 Add admin redirect in thirdnod

Add a catch-all `/admin/*` route that redirects to the standalone admin URL. Prevents broken bookmarks.

#### 6.5 Schema synchronization process

The two repos share a database. When the schema changes:
- Migrations live in **thirdnod only** (single source of truth)
- After `db:generate` + `db:migrate` in thirdnod, copy updated schema files to thirdnodadmin
- Consider extracting schema into a shared local package (`@thirdnod/schema`) if churn becomes high

---

## Dependency Graph

```
Phase 0 (Foundation)
  ├── 0.2 R2 ──────────────────┐
  ├── 0.3 Email ───────────────┤
  ├── 0.4 shadcn ──────────────┤
  └── 0.5 Rate limiter ────────┤
                                ▼
Phase 1 (Core)          Phase 2 (Shop)         Phase 3 (Content)       Phase 4 (Settings)
  1.1 Components ──┐      2.1 TipTap            3.1 Helpers             4.1 Platform
  1.2 Users        │      2.2 Products ◄─┐      3.2 Content tabs        4.2 Flags
  1.3 Moderation   │      2.3 Categories │      3.3 Functions            4.3 SMTP ◄── 0.3
  1.4 Dashboard    │      2.4 Vendors ◄──┘                              4.4 Templates
  1.5 Notes        │      2.5 Shipping                                  4.5 Functions
                   │           ▲
                   └───────────┘ (ImageUploader needed by Shop)
                                ▼
                         Phase 5 (New — independent, any order)
                                ▼
                         Phase 6 (Cutover — after 0–4 complete)
```

Phases 1–4 can run in parallel once Phase 0 is done, with one constraint: Phase 2 (Shop) depends on Phase 1.1 (shared components) for ImageUploader/MultiImageUploader.
