# Changelog — Enterprise Refactor

This document summarises the targeted enterprise refactor applied to the GPWCCU
Cooperative Management System. The existing working business logic (Excel
importer, financial modules, Server Actions, route layouts) was preserved; the
structure, typing, schema, security and design foundation were upgraded.

## Phase 0 — Safety & cleanup
- Produced a clean working copy with **no** `.env.local`, `.git/`,
  `node_modules/`, `.next/`, or `imports/`.
- Hardened `.gitignore` (env files, `/imports`, build output, editor/OS junk).
- Added `.env.example` with placeholders and inline guidance.
- Added `.gitattributes` (LF normalisation).
- Added `SECURITY.md` with an **urgent service-role-key rotation notice** — the
  original archive shipped a live `SUPABASE_SERVICE_ROLE_KEY`; treat as
  compromised and rotate before deploying.
- Confirmed `SUPABASE_SERVICE_ROLE_KEY` is referenced only in the server-only
  `src/lib/supabase/admin.ts`; no secrets in any Client Component.
- Stripped UTF-8 BOMs and normalised CRLF→LF across the source tree.

## Phase 1 — Proper type foundation (resolves the section-22 issue)
- Populated `src/types/database.ts` (previously empty — the root cause) with
  Row / Insert / Update types for all 14 tables, plus enum mappings.
- Wired the `Database` generic into all four Supabase clients
  (`client`, `server`, `admin`, `middleware`).
- Added `src/lib/supabase/relations.ts` with reusable helpers:
  `unwrapOne`, `unwrapMany`, `normalizeRow`, `normalizeRelation`.
- **Removed every fragile patch**: 0 `Array.isArray(x) ? x[0] : x` and
  0 `as unknown as RawXRow[]` casts remain in `src/app`.
- Refactored the 10 affected pages (audit-trail, loans, loan-applications,
  repayments, receipts, reports, savings, withdrawals, member transactions,
  member detail) to normalise relations through the helpers, then annotated
  mapped results with their local UI types — no dead code remains.

## Phase 2 — Database schema as code
- Added `supabase/migrations/`:
  - `0001_initial_schema.sql` — 14 tables, enums, indexes, constraints
    (`member_no` unique; one `import_file_logs` row per member via a partial
    unique index; prefix-pattern indexes for fast `IMP-`/`LEGACY-LOAN-` clears),
    and seeds the `system_settings` row with GPWCCU defaults.
  - `0002_functions_and_triggers.sql` — `current_app_role`, `is_active_staff`,
    `is_super_admin`, `owns_member`; `updated_at` trigger; auto-profile creation
    on signup.
  - `0003_rls_policies.sql` — RLS enabled on every table; 25 policies enforcing
    staff/super-admin/member separation; promotes the known super admin.

## Phase 3 — Security hardening
- Rewrote the proxy/session middleware to enforce role-based redirects for
  `/admin/*` (staff only) and `/portal/*` (members only), block inactive users,
  and still honour Supabase's cookie-refresh contract.
- Defence in depth: proxy → per-section layout checks → Postgres RLS.

## Phase 4 / 6 — UI & print foundation
- Added `src/components/ui/primitives.tsx`: `Card`, `PageHeader`, `StatCard`,
  `Badge`, `StatusBadge`, `EmptyState`, `SectionTitle`, `buttonClass` — all
  zero-JS server components codifying the navy/sky design language.
- Added an A4 print stylesheet and `:focus-visible` accessibility styles to
  `globals.css` (hide screen chrome, clean paper output, keep-together blocks).
- Added a runtime-tested `amountToWords()` to `utils.ts` for receipt
  “amount in words”.

## Documentation
- Replaced the create-next-app boilerplate `README.md` with full setup, env,
  migration, deployment and architecture docs.

---

## Still recommended (not done in this pass)
- Page-by-page visual application of the new primitives across all 23 pages.
- Build the dedicated print routes for each report/receipt using the print CSS
  and `amountToWords`.
- Run `npm install && npm run build` locally to confirm a clean production build
  (could not run in the refactor environment — no network/deps).
- Wire `supabase gen types` into CI to keep `database.ts` in sync automatically.

---

## Build-verification pass (critical fixes)

After wiring the typed Supabase client, a real `tsc` + ESLint run (against the
project's own dependencies) exposed issues that isolated checks had missed.
All were fixed; `tsc --noEmit` and ESLint now pass with **0 errors, 0 warnings**.

### Type system — `database.ts` now conforms to Supabase's contract
The initial typed schema collapsed every table to `never` (182 type errors).
Root causes, all fixed:
- Row types were declared as `interface`, which lacks the implicit index
  signature Supabase's `GenericTable`/`Record<string, unknown>` requires —
  converted all 16 to `type` aliases.
- `Insert` types were built from an `Omit & Partial` intersection that does not
  satisfy `Record<string, unknown>` — rewritten as a single flat mapped type.
- Missing `CompositeTypes` key and per-table `Relationships` — added; declared
  real foreign-key relationships so embedded selects (`members(...)`,
  `profiles(...)`, etc.) resolve to typed results.

### Schema gaps discovered against real app code (synced to migrations + types)
- Added a 15th table, **`loan_payment_schedules`** (`loan_id`, `installment_no`,
  `due_date`, `expected_amount`, `paid_amount`, `is_paid`), with indexes and RLS.
- Added columns: `receipts.issued_by`, `loans.approved_by` / `created_by` /
  `application_id` (FK to `loan_applications`), `loan_repayments.created_by`,
  `cashbook_entries.created_by`.
- Marked defaulted/nullable columns optional in the generated `Insert` types.

### Page-level fixes
- Aligned a handful of over-strict local UI types with real (nullable) DB shapes.
- Added enum casts where validated string values are written back
  (`status` updates/filters).
- Renamed a local `module` variable (Next.js `no-assign-module-variable` rule).
- Removed unused imports.

### Packaging fix
- The previous archive dropped the Import Centre because the zip exclude
  `*/imports/*` also matched `src/lib/imports/` and `src/app/(admin)/admin/imports/`.
  Packaging now excludes only the root `imports/` data folder, and the archive
  is verified to contain both Import Centre files.

### Not yet done
- `npm run build` could not run to completion in the build environment because
  Next.js 16 requires the Linux SWC native binary, which the sandbox network
  blocks (npm registry returns 403). `tsc --noEmit` (the type-check phase of the
  build) and ESLint both pass cleanly; run `npm install && npm run build`
  locally to produce the final production build.
- The full 23-page visual UI upgrade and dedicated print routes remain.

---

## Enterprise final upgrade phase

### UI/UX — compact enterprise design system
- Rewrote `src/components/ui/primitives.tsx` into a complete compact system:
  PageHeader, StatCard, DataCard, Badge/StatusBadge, ActionButton, EmptyState,
  FormSection/Field, CompactTable (+Th/Td), MobileCardList/MobileRow, inputClass,
  buttonClass.
- Compacted shells (`AdminShell`, `MemberShell`) with a new active-state nav
  (`AdminNav`); sidebar narrowed, header refined, adaptive `LogoutButton`.
- Converted all 15 admin pages and all 8 member-portal pages to the system.
  Responsive tables collapse to mobile cards throughout.

### New features
- **Manual member creation** with `requireAdmin`, unique member_no, duplicate
  email check, profile linking and audit logging.
- **Member/user batch upload** (`/admin/users/batch-upload`): Excel → Supabase
  Auth users (service-role, server-side only); no plaintext passwords stored;
  profiles created/updated and linked to members; created/updated/linked/skipped/
  failed report with one-time credential display and CSV export; audit-logged.
  New lib: `src/lib/imports/account-batch-importer.ts`.
- **Import Centre** month/year/status/member/file filters, monthly totals,
  per-member latest-file history and failed-file view (importer logic unchanged).
- **Document access control** (`/admin/documents`, `/portal/documents`): private
  Storage bucket, 5-minute signed URLs, audience targeting (all / status / specific
  members), categories, active/inactive/archive/delete, download logging.
- **Official A4 print routes**: receipt (with amount in words), member statement,
  and savings/loans/cash-book/balance-sheet reports, with GPWCCU letterhead and
  signature blocks. Shared `src/components/print/PrintLayout.tsx`.

### Data / security
- New migration `0004_documents.sql` (enums, 3 tables, access-check function,
  RLS, private bucket + storage policy).
- New `src/lib/auth/guards.ts` (getAuthedUser, requireStaff/Admin/SuperAdmin,
  writeAuditLog).
- Extended `src/types/database.ts` with the document tables/enums.
- Fixed UTF-8 mojibake in member-detail copy.

### Verification
- `npx tsc --noEmit`: 0 errors. ESLint: 0 warnings.
- `npm run build` must be run locally (Next 16 Linux SWC binary unavailable in the
  offline build environment).
