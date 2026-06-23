# GPWCCU Cooperative Management System

Secure members' savings, loans, cash book, receipts, reports and member-portal
system for the **Government Printing Workers' Co-operative Credit Union**.

Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 and
Supabase (Auth, Postgres, RLS).

> **Security first:** the original handover archive contained a live
> `SUPABASE_SERVICE_ROLE_KEY`. **Rotate it before deploying** — see
> [`SECURITY.md`](./SECURITY.md).

---

## Tech stack

| Concern         | Choice                                             |
| --------------- | -------------------------------------------------- |
| Framework       | Next.js 16 (App Router, Server Components)         |
| Language        | TypeScript (strict)                                |
| UI              | Tailwind CSS v4, shared primitives in `src/components/ui` |
| Auth & data     | Supabase (`@supabase/ssr`)                         |
| Mutations       | Server Actions (`"use server"`)                    |
| Route guard     | `src/proxy.ts` + Supabase session middleware       |
| Excel import    | `xlsx` (server-side, super_admin only)             |

## Project structure

```
src/
  app/
    (auth)/login            Login (client form + server auth)
    (admin)/admin/*         Admin portal (staff only)
    (member)/portal/*       Member portal (members only)
  components/
    layout/                 AdminShell, MemberShell
    ui/                     primitives.tsx, PrintButton, LogoutButton
  lib/
    supabase/               client / server / admin / middleware / relations
    imports/                member-excel-importer.ts
    utils.ts                cn, formatCurrency, formatDate, amountToWords
  types/
    app.ts                  domain enums
    database.ts             generated-style DB types (single source of truth)
supabase/
  migrations/               0001 schema · 0002 functions/triggers · 0003 RLS
```

## Getting started

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env.local
#    then fill in your Supabase values (see below)

# 3. Apply the database schema (choose one)
#    a) Supabase CLI:
supabase link --project-ref <your-ref>
supabase db push
#    b) or paste supabase/migrations/0001..0003 into the SQL editor, in order

# 4. Run
npm run dev          # http://localhost:3000
```

## Environment variables

| Variable                              | Scope        | Notes                                  |
| ------------------------------------- | ------------ | -------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`            | public       | Supabase project URL                   |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`| public       | anon / publishable key (RLS-protected) |
| `SUPABASE_SERVICE_ROLE_KEY`           | **server**   | bypasses RLS — never expose to browser |

Set the same three in **Vercel → Settings → Environment Variables**.

## Database

The complete schema lives in `supabase/migrations/` and is reproducible from the
repo (this was previously missing):

- **0001_initial_schema.sql** — 14 tables, enums, indexes, constraints
  (`member_no` unique, one `import_file_logs` row per member, etc.) and seeds the
  `system_settings` row.
- **0002_functions_and_triggers.sql** — role helpers (`is_active_staff`,
  `is_super_admin`, `owns_member`), `updated_at` trigger, and auto-profile
  creation on signup.
- **0003_rls_policies.sql** — Row Level Security for every table (staff full
  access; super_admin-only settings/users/imports; members read only their own
  records) and promotes the known super admin.

Keep `src/types/database.ts` in sync with the schema, or regenerate:

```bash
supabase gen types typescript --project-id <id> --schema public > src/types/database.ts
```

## Roles & access

- `super_admin` — everything, incl. settings, user management, Excel imports.
- `admin` / `executive` — admin portal operations.
- `member` — member portal, read-only on their own data, may apply for loans.
- Inactive users are blocked at the proxy, the layout, and the database (RLS).

Protection is layered: **proxy** (`src/proxy.ts`) → **per-section layout checks**
→ **Postgres RLS**. UI never relies on hiding controls alone.

## Excel import

`/admin/imports` (super_admin only). Each `.xlsx` is one member ledger. The
importer upserts by `member_no` (never duplicating members), clears only
previously-imported (`IMP-` / `LEGACY-LOAN-`) data, preserves manual records,
backs up raw rows, reconstructs legacy loans, and maintains exactly one
`import_file_logs` row per member with an incrementing `import_count`.

## Build & deploy

```bash
npm run build        # must pass cleanly before deploy
npm run lint
```

Deploy to **Vercel** with the three env vars set. After deploy, verify:
`/login`, `/admin/dashboard`, `/admin/imports`, `/admin/members`,
`/portal/dashboard`, role separation, and RLS.

## Type safety — relation helpers

Supabase types embedded relations as arrays. Instead of scattering
`Array.isArray(x) ? x[0] : x` across pages, use the helpers in
`src/lib/supabase/relations.ts`:

```ts
import { unwrapOne, unwrapMany } from "@/lib/supabase/relations";

const member = unwrapOne(row.members); // T | null
const lines  = unwrapMany(row.entries); // T[]
```

## License

Proprietary — Government Printing Workers' Co-operative Credit Union.
