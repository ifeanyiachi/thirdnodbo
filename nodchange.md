# Note → Nod: Admin Panel Rename Plan

Renames all internal code identifiers from "note"/"notes" to "nod"/"nods" across the admin panel codebase. The main `thirdnod` app and database have already been renamed — this syncs the admin panel to match.

## Exclusions (DO NOT rename)

These are generic "notes/comments" fields, not the product concept:
- `orders.notesInternal` / `notes_internal` — internal admin notes on orders
- `physicalDeliveryOrders.adminNotes` / `admin_notes` — delivery admin notes
- `deliveryStatusHistory.note` — status update comment
- `flagReports.actionNote` / `action_note` — moderation action note
- `giftCardProviders.notes` — provider-level notes
- `vendors.notes` — vendor-level notes
- `workspaceStoreRedemptions.fulfillmentNote` / `fulfillment_note` — fulfillment comment
- `adminInternalNotes` / `admin_internal_notes` — admin-to-admin internal notes
- `updateOrderNotes` / `handleNotesUpdate` / `onNotesUpdate` — updates `notesInternal`, not product nods
- `'update_order_notes'` action log string — refers to admin notes, not product nods
- `StickyNote` icon import from lucide-react
- "Internal Notes" / "Admin Notes" UI labels
- `placeholder="Internal note about this discount"` in discounts.tsx

---

## Phase 1: Database Schema Files (sync with main app)

Schema files are copies from `thirdnod`. The database is already renamed. These must match exactly.

### 1A. Enum definitions (`src/lib/db/schema/enums.ts`)
- `noteStatusEnum` → `nodStatusEnum` (SQL: `'note_status'` → `'nod_status'`)
- `noteTypeEnum` → `nodTypeEnum` (SQL: `'note_type'` → `'nod_type'`)
- `notificationTypeEnum` value `'note_received'` → `'nod_received'`
- `cartItemTypeEnum` value `'physical_note'` → `'physical_nod'`

### 1B. Notes schema file rename + content (`src/lib/db/schema/notes.ts` → `nods.ts`)

Tables:
| Old JS name | New JS name | Old SQL name | New SQL name |
|---|---|---|---|
| `notes` | `nods` | `'notes'` | `'nods'` |
| `noteRecipients` | `nodRecipients` | `'note_recipients'` | `'nod_recipients'` |
| `noteTags` | `nodTags` | `'note_tags'` | `'nod_tags'` |
| `noteDeliveries` | `nodDeliveries` | `'note_deliveries'` | `'nod_deliveries'` |
| `noteReactions` | `nodReactions` | `'note_reactions'` | `'nod_reactions'` |
| `noteResponses` | `nodResponses` | `'note_responses'` | `'nod_responses'` |
| `pinnedNotes` | `pinnedNods` | `'pinned_notes'` | `'pinned_nods'` |

Columns (within these tables):
| Old column | New column | Old SQL | New SQL |
|---|---|---|---|
| `groupNoteId` | `groupNodId` | `'group_note_id'` | `'group_nod_id'` |
| `noteType` | `nodType` | `'note_type'` | `'nod_type'` |
| `noteId` | `nodId` | `'note_id'` | `'nod_id'` |

All index names: `idx_notes_*` → `idx_nods_*`, `idx_note_*` → `idx_nod_*`
All constraint names: `uq_pinned_notes` → `uq_pinned_nods`, `note_or_group_note_required` → `nod_or_group_nod_required`, etc.
Import: `noteStatusEnum` → `nodStatusEnum`, `noteTypeEnum` → `nodTypeEnum`
Import: `groupNotes` → `groupNods` (from `./group-nods`)

### 1C. Group notes schema file rename + content (`src/lib/db/schema/group-notes.ts` → `group-nods.ts`)

Tables:
| Old JS name | New JS name | Old SQL name | New SQL name |
|---|---|---|---|
| `groupNotes` | `groupNods` | `'group_notes'` | `'group_nods'` |
| `groupNoteContributors` | `groupNodContributors` | `'group_note_contributors'` | `'group_nod_contributors'` |

Columns: `groupNoteId` → `groupNodId`, `noteId` → `nodId`
Index names: `idx_group_notes_*` → `idx_group_nods_*`, `idx_group_contributors_note_id` → `idx_group_contributors_nod_id`
Imports: `noteStatusEnum` → `nodStatusEnum`, `notes` → `nods` (from `./nods`)

### 1D. Assets schema (`src/lib/db/schema/assets.ts`)
- `noteSwatches` → `nodSwatches` (SQL: `'note_swatches'` → `'nod_swatches'`)
- `idx_note_swatches_active` → `idx_nod_swatches_active`

### 1E. Cross-referencing schema files (column/import renames only)

**`src/lib/db/schema/delivery.ts`**:
- Import: `notes` → `nods` (from `./nods`), `groupNotes` → `groupNods` (from `./group-nods`)
- `noteId` → `nodId`, `groupNoteId` → `groupNodId`
- `idx_physical_delivery_note` → `idx_physical_delivery_nod`

**`src/lib/db/schema/gift-cards.ts`**:
- Import: `notes` → `nods`, `groupNotes` → `groupNods`
- `noteId` → `nodId`, `groupNoteId` → `groupNodId`
- `idx_gift_tx_note` → `idx_gift_tx_nod`

**`src/lib/db/schema/moderation.ts`**:
- Import: `notes` → `nods`
- `noteId` → `nodId` (in flagReports and contentFilterLog — NOT `actionNote`)
- `idx_flag_reports_note` → `idx_flag_reports_nod`
- `idx_content_filter_note` → `idx_content_filter_nod`

**`src/lib/db/schema/orders.ts`**:
- Import: `notes` → `nods`, `groupNotes` → `groupNods`
- `noteId` → `nodId`, `groupNoteId` → `groupNodId` (in orders + carts tables)
- `idx_orders_note` → `idx_orders_nod`
- `uq_cart_user_note` → `uq_cart_user_nod`
- `idx_carts_note` → `idx_carts_nod`

**`src/lib/db/schema/profiles.ts`**:
- `receivedNotesVisibility` → `receivedNodsVisibility` (SQL: `'received_notes_visibility'` → `'received_nods_visibility'`)
- `sentNotesVisibility` → `sentNodsVisibility` (SQL: `'sent_notes_visibility'` → `'sent_nods_visibility'`)
- `sendMeNoteEnabled` → `sendMeNodEnabled` (SQL: `'send_me_note_enabled'` → `'send_me_nod_enabled'`)

**`src/lib/db/schema/teams.ts`**:
- Import: `notes` → `nods`
- `noteValueTags` → `nodValueTags` (SQL: `'note_value_tags'` → `'nod_value_tags'`)
- All `noteId` → `nodId` columns (in noteValueTags, workspacePointTransactions, workspaceStoreDonations, workspaceStoreRedemptions, recognitionVotes)
- `uq_note_value` → `uq_nod_value`
- `idx_note_value_tags_value` → `idx_nod_value_tags_value`
- `idx_donations_note` → `idx_donations_nod`
- `uq_recognition_vote` → `uq_recognition_nod_vote` (or keep naming consistent)
- `idx_recognition_votes_note` → `idx_recognition_votes_nod`

### 1F. Barrel export (`src/lib/db/schema/index.ts`)
- `export * from './notes'` → `export * from './nods'`
- `export * from './group-notes'` → `export * from './group-nods'`

**ALTERNATIVE**: Copy the already-renamed schema files from `thirdnod/src/lib/db/schema/` to avoid manual re-work. Verify file-by-file diff afterward.

---

## Phase 2: Server Functions

### 2A. Admin notes functions file rename + content (`src/lib/admin-notes.functions.ts` → `admin-nods.functions.ts`)
- `getAdminNotes` → `getAdminNods`
- `updateNoteStatus` → `updateNodStatus`
- Import: `notes` → `nods`
- `noteId` param → `nodId`
- Action log strings: `'update_note_status'` → `'update_nod_status'`, target type `'note'` → `'nod'`
- Return key: `notes: rows` → `nods: rows`

### 2B. Admin analytics functions (`src/lib/admin-analytics.functions.ts`)
- `getNoteActivityData` → `getNodActivityData`
- Import: `notes` → `nods`
- All `notes.*` column references → `nods.*`
- Variables: `currentNotes` → `currentNods`, `previousNotes` → `previousNods`, `curNotes` → `curNods`, `prevNotes` → `prevNods`
- Return key: `notesPublished` → `nodsPublished`

### 2C. Admin dashboard functions (`src/lib/admin-dashboard.functions.ts`)
- Import: `notes` → `nods`
- Variables: `publishedNotesRow` → `publishedNodsRow`, `pendingNotesRow` → `pendingNodsRow`, `flaggedNotesRow` → `flaggedNodsRow`
- All `notes.*` references → `nods.*`
- Return keys: `publishedNotes` → `publishedNods`, `pendingNotes` → `pendingNods`, `flaggedNotes` → `flaggedNods`
- Variables: `recentNotes` → `recentNods`
- String literals: `'note_published'` → `'nod_published'`, `'Note published'` → `'Nod published'`
- Type: `'note_published'` → `'nod_published'`
- Template literal: `` `note-${n.id}` `` → `` `nod-${n.id}` ``

### 2D. Admin content functions (`src/lib/admin-content.functions.ts`)
- Import: `noteSwatches` → `nodSwatches`
- All `noteSwatches.*` references → `nodSwatches.*`
- `upsertNoteSwatchSchema` → `upsertNodSwatchSchema`
- `upsertAdminNoteSwatch` → `upsertAdminNodSwatch`
- `deleteAdminNoteSwatch` → `deleteAdminNodSwatch`
- Action log strings: `'update_note_swatch'` → `'update_nod_swatch'`, `'note_swatch'` → `'nod_swatch'`, `'create_note_swatch'` → `'create_nod_swatch'`, `'delete_note_swatch'` → `'delete_nod_swatch'`
- String literal: `'Default background, note swatch, and font for new notes'` → `'Default background, nod swatch, and font for new nods'`

### 2E. Admin moderation functions (`src/lib/admin-moderation.functions.ts`)
- `getFlaggedNotes` → `getFlaggedNods`
- Import: `notes` → `nods`, `noteRecipients` → `nodRecipients`
- All `notes.*` and `noteRecipients.*` references → `nods.*` and `nodRecipients.*`
- Column aliases: `noteSummary` → `nodSummary`, `noteMessage` → `nodMessage`, `noteStatus` → `nodStatus`
- `noteId` references (from flagReports) → `nodId`
- Variable: `const [note]` → `const [nod]`, `note?.senderId` → `nod?.senderId`

### 2F. Admin users functions (`src/lib/admin-users.functions.ts`)
- Import: `notes` → `nods`, `noteRecipients` → `nodRecipients`
- Variables: `notesSent` → `nodsSent`, `notesReceived` → `nodsReceived`
- **Raw SQL**: `FROM notes WHERE` → `FROM nods WHERE`, `FROM note_recipients nr INNER JOIN notes n ON` → `FROM nod_recipients nr INNER JOIN nods n ON`
- Variable: `recentNotes` → `recentNods`
- All `notes.*` and `noteRecipients.*` Drizzle references → `nods.*` and `nodRecipients.*`
- Return key: `recentNotes` → `recentNods`

### 2G. Admin delivery functions (`src/lib/admin-delivery.functions.ts`)
- `noteId` → `nodId`, `groupNoteId` → `groupNodId` (column references from physicalDeliveryOrders)

### 2H. Admin orders functions (`src/lib/admin-orders.functions.ts`)
- `noteId` → `nodId`, `groupNoteId` → `groupNodId` (column references from orders table)
- **KEEP**: `updateOrderNotes` name and `'update_order_notes'` action string (these refer to admin internal notes, not product nods)

---

## Phase 3: Route Files

### 3A. Admin notes route rename + content (`src/routes/_admin/notes.tsx` → `nods.tsx`)
- Route path: `'/_admin/notes'` → `'/_admin/nods'`
- Import: `getAdminNotes` → `getAdminNods`, `updateNoteStatus` → `updateNodStatus`
- Type: `NoteRow` → `NodRow`
- Component: `AdminNotesPage` → `AdminNodsPage`
- Variables: `notesList` / `setNotesList` → `nodsList` / `setNodsList`
- Function: `fetchNotes` → `fetchNods`
- All `noteId` params → `nodId`
- Components: `NoteRowItem` → `NodRowItem`, `NoteDetailPanel` → `NodDetailPanel`, `NoteStatusBadge` → `NodStatusBadge`
- UI strings: `"Notes"` → `"Nods"`, `"No notes found."` → `"No nods found."`, `"Untitled note"` → `"Untitled nod"`, `"Note Details"` → `"Nod Details"`, `"Hide note"` → `"Hide nod"`, `"Delete note"` → `"Delete nod"`, `"Hide this note from the wall?"` → `"Hide this nod from the wall?"`, `"Delete this note?"` → `"Delete this nod?"`
- URL: `` `/note/${note.id}` `` → `` `/n/${nod.id}` `` (matches main app's public URL)

### 3B. Admin layout nav (`src/routes/_admin.tsx`)
- `{ label: 'Notes', to: '/notes', icon: FileText }` → `{ label: 'Nods', to: '/nods', icon: FileText }`

### 3C. Analytics route (`src/routes/_admin/analytics.tsx`)
- Import: `getNoteActivityData` → `getNodActivityData`
- Variables: `noteActivity` → `nodActivity`, `notePeriod` / `setNotePeriod` → `nodPeriod` / `setNodPeriod`, `noteData` / `setNoteData` → `nodData` / `setNodData`
- Loading state: `notes: false` → `nods: false`
- Type: `'notes'` → `'nods'` in chart union
- Function calls: `switchPeriod('notes', p)` → `switchPeriod('nods', p)`, `loading.notes` → `loading.nods`
- UI strings: `'Notes Published'` → `'Nods Published'`
- Return keys: `notesPublished.current` → `nodsPublished.current`, `notesPublished.change` → `nodsPublished.change`
- JSX: `title="Note Activity"` → `title="Nod Activity"`
- Comment: `{/* Note activity chart */}` → `{/* Nod activity chart */}`

### 3D. Dashboard route (`src/routes/_admin/dashboard.tsx`)
- UI strings: `'Notes Sent'` → `'Nods Sent'`, `'Notes Pending'` → `'Nods Pending'`
- Variables: `stats.publishedNotes` → `stats.publishedNods`, `stats.pendingNotes` → `stats.pendingNods`, `stats.flaggedNotes` → `stats.flaggedNods`

### 3E. Content route (`src/routes/_admin/content.tsx`)
- Import: `NoteSwatchesSection` → `NodSwatchesSection` (from renamed component file)
- UI strings: `"note designs"` → `"nod designs"`, `<TabsTrigger value="notes">Notes</TabsTrigger>` → `<TabsTrigger value="nods">Nods</TabsTrigger>`
- `<TabsContent value="notes">` → `<TabsContent value="nods">`

### 3F. Moderation route (`src/routes/_admin/moderation.tsx`)
- Import: `getFlaggedNotes` → `getFlaggedNods`
- Type: `FlagRowData` reference updated
- Variable references: `flag.noteSummary` → `flag.nodSummary`, `flag.noteMessage` → `flag.nodMessage`, `flag.noteStatus` → `flag.nodStatus`
- UI strings: `"Note for {name}"` → `"Nod for {name}"`, `"Note Content"` → `"Nod Content"`, `"Note status:"` → `"Nod status:"`, `"Hide note"` → `"Hide nod"`, `"Delete note"` → `"Delete nod"`, `"delete the note"` → `"delete the nod"`

### 3G. Users route (`src/routes/_admin/users.tsx`)
- Variables: `user.notesSent` → `user.nodsSent`, `user.notesReceived` → `user.nodsReceived`
- Variable: `recentNotes` → `recentNods`
- UI strings: `"on their notes"` → `"on their nods"`, `"Recent Notes"` → `"Recent Nods"`, `"No notes from this user."` → `"No nods from this user."`
- Iterator: `note` → `nod` in `.map()` callback

### 3H. Orders route (`src/routes/_admin/orders.tsx`)
- **KEEP**: `updateOrderNotes`, `handleNotesUpdate`, `onNotesUpdate` (these handle admin internal notes)
- No product-note renames needed here

### 3I. Audit route (`src/routes/_admin/audit.tsx`)
- `<option value="note">Note</option>` → `<option value="nod">Nod</option>`
- `placeholder="e.g. user, order, note"` → `placeholder="e.g. user, order, nod"`

### 3J. Deliveries route (`src/routes/_admin/deliveries.tsx`)
- `delivery.noteId` → `delivery.nodId`, `delivery.groupNoteId` → `delivery.groupNodId` (if referenced in detail panel)

---

## Phase 4: Component Files

### 4A. Note swatches component rename + content (`src/components/admin/content/note-swatches-section.tsx` → `nod-swatches-section.tsx`)
- Import: `upsertAdminNoteSwatch` → `upsertAdminNodSwatch`, `deleteAdminNoteSwatch` → `deleteAdminNodSwatch`
- `NoteSwatchesSection` → `NodSwatchesSection`
- UI strings: `"Bulk Import Note Designs"` → `"Bulk Import Nod Designs"`, `"note design swatch"` → `"nod design swatch"`, `"Creating note designs"` → `"Creating nod designs"`, `"Edit Note Design"` / `"Add Note Design"` → `"Edit Nod Design"` / `"Add Nod Design"`, `"No note designs yet"` → `"No nod designs yet"`

### 4B. Default design section (`src/components/admin/content/default-design-section.tsx`)
- `"note swatch"` → `"nod swatch"` (in description string)
- `"when a note has no custom design"` → `"when a nod has no custom design"`
- `"Default Note Swatch"` → `"Default Nod Swatch"`

### 4C. Success headings section (`src/components/admin/content/success-headings-section.tsx`)
- `"after a note is sent"` → `"after a nod is sent"`

### 4D. Template editor (`src/components/admin/settings/template-editor.tsx`)
- `placeholder="note-received"` → `placeholder="nod-received"`
- `placeholder="Note Received"` → `placeholder="Nod Received"`
- `placeholder="{{senderName}} sent you a note"` → `placeholder="{{senderName}} sent you a nod"`

---

## Phase 5: Verification

### 5A. Typecheck
```bash
pnpm typecheck
```

### 5B. Grep audit
```bash
# Should only return excluded items (admin notes, vendor notes, etc.)
grep -rn "\bnote\b\|\bnotes\b\|\bNote\b\|\bNotes\b" src/ --include="*.ts" --include="*.tsx"
```

### 5C. Build test
```bash
pnpm build
```

### 5D. Dev server smoke test
```bash
pnpm dev
# Verify: /nods route loads, analytics charts render, moderation page works
```

---

## Parallelization Strategy

- **Phase 1**: Copy schema files from thirdnod (fastest approach) OR rename manually. 1B+1C are file renames (sequential), then 1D-1E can be parallel (separate files), 1F last.
- **Phase 2**: All 2A-2H can run in parallel (separate files)
- **Phase 3**: All 3A-3J can run in parallel (separate files), except 3A (file rename) should go first
- **Phase 4**: All 4A-4D can run in parallel (separate files)
- **Phase 5**: Sequential verification

### Recommended agent allocation:
- **Agent 1**: Phase 1 (schema sync — copy from thirdnod or manual rename)
- **Agent 2**: 2A (admin-nods.functions) + 2B (admin-analytics) + 2C (admin-dashboard)
- **Agent 3**: 2D (admin-content) + 2E (admin-moderation) + 2F (admin-users)
- **Agent 4**: 2G (admin-delivery) + 2H (admin-orders)
- **Agent 5**: 3A (nods route) + 3B (layout nav) + 3I (audit) + 3J (deliveries)
- **Agent 6**: 3C (analytics) + 3D (dashboard) + 3E (content) + 3F (moderation) + 3G (users)
- **Agent 7**: 4A (nod-swatches) + 4B (default-design) + 4C (success-headings) + 4D (template-editor)

### Key risks:
1. **Schema sync**: Safest to copy already-renamed files from `thirdnod/src/lib/db/schema/` rather than re-doing the rename manually. Verify with diff afterward.
2. **Raw SQL in admin-users.functions.ts**: Must update table names in SQL template literals — not caught by Drizzle variable renames.
3. **Action log strings**: Old log entries in DB will have `'update_note_status'`, `'note_swatch'`, etc. No migration needed — these are historical records — but the admin audit page should still display them correctly.
4. **routeTree.gen.ts**: Auto-generated. Will regenerate when route file is renamed and dev server runs.

### Files affected: 27 source files + 2 file renames + 2 schema file renames = ~31 file operations
