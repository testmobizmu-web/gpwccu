# GPWCCU Cooperative Management System — Launch Report

**Government Printing Workers' Co-operative Credit Union**
194 Royal Road, Beau Bassin · Tel: 466 6088 · gpwccu@hotmail.com

Prepared for production launch. This report summarises the full enterprise
upgrade: what changed, what was added, security posture, required configuration,
and a go-live checklist.

---

## 1. Executive summary

The existing Next.js + Supabase application was upgraded into a compact,
premium, enterprise-grade cooperative-banking platform. The work preserved all
working logic (Supabase setup, financial importer, RLS, financial calculations)
and added a consistent design system, manual and bulk member account creation,
secure document access control, monthly import tooling, and official A4 print
documents.

**Verification status:** `npx tsc --noEmit` passes with **0 errors**; ESLint
passes with **0 warnings**. The production `npm run build` could not be executed
in the build environment (see §10) — run it locally.

---

## 2. What changed (UI/UX)

A single compact design system (`src/components/ui/primitives.tsx`) is now used
across every page: `PageHeader`, `StatCard`, `DataCard`, `Badge`/`StatusBadge`,
`ActionButton`, `EmptyState`, `FormSection`/`Field`, `CompactTable` (+`Th`/`Td`),
`MobileCardList`/`MobileRow`, `inputClass`, `buttonClass`.

- Reduced oversized spacing/radii/type throughout (compact, executive look).
- Compact navy sidebar shells with active-state navigation
  (`AdminShell`, `MemberShell`, `AdminNav`), narrowed from 80 to 60 units.
- Responsive everywhere: desktop tables collapse to stacked mobile cards.

### Pages upgraded
**Admin (15):** dashboard, members, member detail, savings, withdrawals, loans,
repayments, loan-applications, cash-book, reports, receipts, audit-trail,
settings, users, imports.

**Member portal (8):** dashboard, profile, savings, loans, transactions,
statements, apply-loan, contact.

---

## 3. New features

### Manual member creation (Priority 2)
`/admin/members?new=1` — super_admin/admin only (`requireAdmin`), unique
`member_no`, duplicate-email check, optional login-profile linking, audit-logged.

### Member/user batch upload (Priority 3)
`/admin/users/batch-upload` — bulk-create member **login accounts** from Excel,
separate from the financial ledger importer.
- Columns: `member_no, full_name, email, phone, temporary_password,
  auto_generate_password, status, address, national_id`.
- Server-side Supabase **Auth** user creation via the service-role admin client.
- **No plaintext password is ever stored in the database.** Passwords are passed
  only to Supabase Auth; auto-generated passwords are shown once in the result
  report (copy / download CSV) and never persisted.
- Creates/updates profiles (role = member), links `profile_id` to members.
- Row-by-row report: created / updated / linked / skipped / failed, audit-logged.

### Monthly import improvements (Priority 4)
Import Centre now filters by month, year, status, member number and file name,
keeps batch history and per-member latest file, and shows monthly totals and a
clear failed-file view. Importer logic unchanged.

### Document access control (Priority 5)
`/admin/documents` and `/portal/documents`.
- Files stored in a **private** Supabase Storage bucket (`member-documents`);
  members never receive public URLs or storage paths.
- Access served via short-lived (5-minute) **signed URLs** generated server-side
  only after an access check.
- Audience targeting: all members / by status group / specific selected members.
- Categories: statement, notice, policy, receipt, loan_document,
  savings_document, general. Active/inactive, archive, delete — all audit-logged.
- Every view/download is recorded in `document_download_logs`.

### Official print routes (Priority 6)
A4 documents with GPWCCU letterhead, address, phone, email, title, date, member
details, signature blocks, and a screen-only Print button:
- `/admin/receipts/[id]/print` (includes **amount in words**)
- `/admin/members/[id]/statement/print`
- `/admin/reports/savings/print`
- `/admin/reports/loans/print`
- `/admin/reports/cash-book/print`
- `/admin/reports/balance-sheet/print`

---

## 4. New routes added

```
/admin/users/batch-upload
/admin/documents
/portal/documents
/admin/receipts/[id]/print
/admin/members/[id]/statement/print
/admin/reports/savings/print
/admin/reports/loans/print
/admin/reports/cash-book/print
/admin/reports/balance-sheet/print
```

---

## 5. Migrations added

- `supabase/migrations/0004_documents.sql`
  - Enums `document_category`, `document_audience`.
  - Tables `member_documents`, `document_access_rules`, `document_download_logs`.
  - `can_member_access_document()` access-check function.
  - RLS on all three tables (staff manage; members read only what they may access).
  - Private Storage bucket `member-documents` + staff-only storage policy.

Existing migrations `0001`–`0003` (15 tables, functions/triggers, 27 RLS policies)
are unchanged and remain the base schema. `src/types/database.ts` was extended
with the new tables/enums to keep the typed client in sync.

---

## 6. Security / RLS improvements

- All new server actions are gated by `requireStaff` / `requireAdmin` /
  `requireSuperAdmin` (`src/lib/auth/guards.ts`).
- Service-role key is used **only** server-side (`src/lib/supabase/admin.ts`,
  batch importer, document actions). Never exposed to the browser.
- Documents bucket is private; members get signed URLs only after an access check.
- New RLS policies protect document metadata, access rules and download logs.
- Critical actions (member create, batch upload, document upload/archive/delete)
  write to `audit_logs`.
- Edge role separation (`src/lib/supabase/middleware.ts`) already covers the new
  `/admin/*` and `/portal/*` routes via `startsWith` prefixes (defence in depth).
- No plaintext passwords are stored anywhere.

---

## 7. Supabase configuration needed

1. **Run migrations** in order: `0001`, `0002`, `0003`, `0004`
   (SQL editor or `supabase db push`).
2. **Storage:** `0004` creates the private `member-documents` bucket. Confirm it
   exists and is **not public** in Storage settings.
3. **Auth:** ensure email/password sign-in is enabled (used by batch upload and
   logins). Optionally enable "Confirm email" — batch upload sets
   `email_confirm: true` so provisioned users can sign in immediately.
4. **Service role key:** copy from Project Settings → API into the server env (below).
5. Seed the first super admin (`mobiz.mu@gmail.com`) per `SECURITY.md` /
   `handle_new_user` trigger.

---

## 8. Vercel environment variables

Set these in Project → Settings → Environment Variables:

```
NEXT_PUBLIC_SUPABASE_URL              = https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY  = <anon / publishable key>
SUPABASE_SERVICE_ROLE_KEY             = <service role key>   (server-only; do NOT prefix NEXT_PUBLIC)
```

`SUPABASE_SERVICE_ROLE_KEY` must never be exposed to the client. See `.env.example`.

---

## 9. Testing checklist

- [ ] Log in as super admin → `/admin/dashboard` loads with stats.
- [ ] Create a member manually (`/admin/members?new=1`); duplicate `member_no`
      and duplicate email are rejected; entry appears in audit trail.
- [ ] Batch upload a small `.xlsx` of accounts; verify created/updated/linked/
      skipped/failed counts and that auto-generated passwords show once; new users
      can log in; no password stored in DB.
- [ ] Record savings, withdrawal, loan, repayment, cash-book entries; receipts
      generate; print a receipt and confirm amount-in-words.
- [ ] Import Centre: upload a monthly file; filter by month/year/status; confirm
      one-latest-file-per-member and incremented import counts.
- [ ] Upload a document to all members, a status group, and specific members;
      confirm each member sees only what they should at `/portal/documents`;
      confirm downloads use signed URLs and are logged; archive and delete work.
- [ ] Print each report route; confirm A4 layout, header and signatures.
- [ ] Role separation: a member cannot reach `/admin/*`; staff redirected from
      `/portal/*`.
- [ ] Mobile: tables collapse to cards; sidebar/nav usable.

---

## 10. Known limitations

- **Production build not run here.** Next.js 16 needs the Linux SWC native binary,
  which the build sandbox could not download (offline npm registry). Type-checking
  (`tsc --noEmit`) and ESLint both pass. Run `npm install && npm run build`
  locally/CI to produce the final bundle.
- "Specific members" document targeting uses a multi-select; very large member
  lists may warrant a search-driven picker in a future iteration.
- Statement/report prints cap at 500 rows per query for performance; add date
  filtering if a member has more history than that.
- Document `file_size`/`mime_type` are taken from the upload; no server-side virus
  scanning is performed (add via a Storage webhook if required).

---

## 11. Launch readiness

| Area | Status |
|------|--------|
| UI/UX upgrade (all pages) | ✅ Complete |
| Manual member creation | ✅ Complete |
| Batch account upload | ✅ Complete |
| Monthly import tooling | ✅ Complete |
| Document access control | ✅ Complete |
| Print routes | ✅ Complete |
| TypeScript (`tsc --noEmit`) | ✅ 0 errors |
| ESLint | ✅ 0 warnings |
| Production `npm run build` | ⚠️ Run locally (SWC/offline limit) |
| Migrations & RLS | ✅ Included (`0001`–`0004`) |

**Overall:** Ready for local build verification and staging deployment. After a
successful `npm run build` and the Supabase configuration in §7–§8, the system is
ready to present to the cooperative/government client.
