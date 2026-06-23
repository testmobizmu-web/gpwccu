# Security Notice — GPWCCU Cooperative Management System

## ⚠️ URGENT: Rotate the Supabase service role key

The project archive that was handed over contained a committed `.env.local`
file with live Supabase credentials, **including the `SUPABASE_SERVICE_ROLE_KEY`**.
The service role key bypasses all Row Level Security and grants full read/write
access to every table in the database.

**Treat that key as compromised and rotate it immediately:**

1. Open the Supabase dashboard → **Project Settings → API**.
2. Roll / regenerate the **service_role** key (and the anon/publishable key if it
   was also shared).
3. Update the new value in:
   - your local `.env.local` (never committed), and
   - **Vercel → Project → Settings → Environment Variables**.
4. Redeploy.

Until the key is rotated, anyone who has seen the old archive can read and modify
all member, savings, loan and cash-book data.

This refactored repository **does not** contain `.env.local`; it ships only
`.env.example` with placeholder values.

## Secret handling rules

- `SUPABASE_SERVICE_ROLE_KEY` is **server-only**. It is used exclusively in
  `src/lib/supabase/admin.ts` and server-side import code. It must never appear
  in a Client Component, in `NEXT_PUBLIC_*` variables, or in the browser bundle.
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are the
  only values exposed to the browser. They are protected by Row Level Security.
- `.env`, `.env.local`, and `.env.*.local` are gitignored.
- The `/imports` folder (member financial spreadsheets) is gitignored and must
  never be committed.

## Access model (enforced in the database, not just the UI)

Row Level Security policies live in `supabase/migrations/0003_rls_policies.sql`:

- Active `super_admin` / `admin` / `executive` users have full staff access.
- Only `super_admin` can change roles, edit settings, or run imports.
- `member` users can read **only their own** member, savings, loan, repayment,
  share and receipt records, and may create their own loan applications.
- Inactive users have no access (the RLS helper functions require `is_active`).

These policies are a backstop independent of the layout-level and proxy-level
route protection in the Next.js app — defence in depth.

## Reporting

For any security concern, contact the system administrator before deploying.
