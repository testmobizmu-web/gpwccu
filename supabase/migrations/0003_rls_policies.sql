-- ============================================================================
-- GPWCCU Cooperative Management System
-- Migration 0003 — Row Level Security policies
-- ----------------------------------------------------------------------------
-- Access model:
--   * super_admin / admin / executive (active)  -> staff, full operational access
--   * super_admin only                          -> settings, user management, imports
--   * member (active)                           -> read-only, own records only
--   * inactive users                            -> no access (helpers require is_active)
--
-- NOTE: The application always reads/writes through the server using either the
-- anon key (member/session context, RLS enforced) or the service role key
-- (server-only mutations & the Excel importer, which bypasses RLS by design).
-- These policies are the database-level backstop, independent of UI checks.
-- ============================================================================

-- Enable RLS on every table.
alter table public.profiles              enable row level security;
alter table public.members               enable row level security;
alter table public.savings_transactions  enable row level security;
alter table public.loans                 enable row level security;
alter table public.loan_repayments       enable row level security;
alter table public.loan_payment_schedules enable row level security;
alter table public.loan_applications     enable row level security;
alter table public.cashbook_entries      enable row level security;
alter table public.receipts              enable row level security;
alter table public.audit_logs            enable row level security;
alter table public.system_settings       enable row level security;
alter table public.share_transactions    enable row level security;
alter table public.excel_import_rows     enable row level security;
alter table public.import_batches        enable row level security;
alter table public.import_file_logs      enable row level security;

-- ----------------------------------------------------------------------------
-- profiles
--   * a user can read their own profile
--   * staff can read all profiles
--   * only super_admin can change roles / status (user management)
-- ----------------------------------------------------------------------------
drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select using (id = auth.uid() or public.is_active_staff());

drop policy if exists profiles_update_super on public.profiles;
create policy profiles_update_super on public.profiles
  for update using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists profiles_insert_super on public.profiles;
create policy profiles_insert_super on public.profiles
  for insert with check (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- members
--   * staff: full access
--   * member: read only their own member row
-- ----------------------------------------------------------------------------
drop policy if exists members_staff_all on public.members;
create policy members_staff_all on public.members
  for all using (public.is_active_staff()) with check (public.is_active_staff());

drop policy if exists members_select_own on public.members;
create policy members_select_own on public.members
  for select using (profile_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Reusable pattern for member-owned financial tables:
--   staff full access; members may SELECT only rows for their own member_id.
-- ----------------------------------------------------------------------------

-- savings_transactions
drop policy if exists savings_staff_all on public.savings_transactions;
create policy savings_staff_all on public.savings_transactions
  for all using (public.is_active_staff()) with check (public.is_active_staff());
drop policy if exists savings_select_own on public.savings_transactions;
create policy savings_select_own on public.savings_transactions
  for select using (public.owns_member(member_id));

-- loans
drop policy if exists loans_staff_all on public.loans;
create policy loans_staff_all on public.loans
  for all using (public.is_active_staff()) with check (public.is_active_staff());
drop policy if exists loans_select_own on public.loans;
create policy loans_select_own on public.loans
  for select using (public.owns_member(member_id));

-- loan_repayments
drop policy if exists repayments_staff_all on public.loan_repayments;
create policy repayments_staff_all on public.loan_repayments
  for all using (public.is_active_staff()) with check (public.is_active_staff());
drop policy if exists repayments_select_own on public.loan_repayments;
create policy repayments_select_own on public.loan_repayments
  for select using (public.owns_member(member_id));

-- loan_payment_schedules (members read schedules for loans they own)
drop policy if exists schedules_staff_all on public.loan_payment_schedules;
create policy schedules_staff_all on public.loan_payment_schedules
  for all using (public.is_active_staff()) with check (public.is_active_staff());
drop policy if exists schedules_select_own on public.loan_payment_schedules;
create policy schedules_select_own on public.loan_payment_schedules
  for select using (
    exists (
      select 1 from public.loans l
      where l.id = loan_id and public.owns_member(l.member_id)
    )
  );

-- share_transactions
drop policy if exists shares_staff_all on public.share_transactions;
create policy shares_staff_all on public.share_transactions
  for all using (public.is_active_staff()) with check (public.is_active_staff());
drop policy if exists shares_select_own on public.share_transactions;
create policy shares_select_own on public.share_transactions
  for select using (public.owns_member(member_id));

-- receipts
drop policy if exists receipts_staff_all on public.receipts;
create policy receipts_staff_all on public.receipts
  for all using (public.is_active_staff()) with check (public.is_active_staff());
drop policy if exists receipts_select_own on public.receipts;
create policy receipts_select_own on public.receipts
  for select using (member_id is not null and public.owns_member(member_id));

-- ----------------------------------------------------------------------------
-- loan_applications
--   * staff: full access (review / approve / reject)
--   * member: read own applications AND create applications for themselves
-- ----------------------------------------------------------------------------
drop policy if exists applications_staff_all on public.loan_applications;
create policy applications_staff_all on public.loan_applications
  for all using (public.is_active_staff()) with check (public.is_active_staff());

drop policy if exists applications_select_own on public.loan_applications;
create policy applications_select_own on public.loan_applications
  for select using (public.owns_member(member_id));

drop policy if exists applications_insert_own on public.loan_applications;
create policy applications_insert_own on public.loan_applications
  for insert with check (public.owns_member(member_id));

-- ----------------------------------------------------------------------------
-- cashbook_entries — staff only (no member access).
-- ----------------------------------------------------------------------------
drop policy if exists cashbook_staff_all on public.cashbook_entries;
create policy cashbook_staff_all on public.cashbook_entries
  for all using (public.is_active_staff()) with check (public.is_active_staff());

-- ----------------------------------------------------------------------------
-- audit_logs — staff may read; writes happen via service role only.
-- ----------------------------------------------------------------------------
drop policy if exists audit_staff_select on public.audit_logs;
create policy audit_staff_select on public.audit_logs
  for select using (public.is_active_staff());

-- ----------------------------------------------------------------------------
-- system_settings
--   * staff may read (the app displays org details widely)
--   * only super_admin may update
-- ----------------------------------------------------------------------------
drop policy if exists settings_staff_select on public.system_settings;
create policy settings_staff_select on public.system_settings
  for select using (public.is_active_staff());

drop policy if exists settings_super_update on public.system_settings;
create policy settings_super_update on public.system_settings
  for update using (public.is_super_admin()) with check (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- Import tables — super_admin only (imports are restricted to super_admin).
-- The importer itself runs with the service role and bypasses RLS; these
-- policies govern any session-key access (e.g. the Import Centre UI reads).
-- ----------------------------------------------------------------------------
drop policy if exists excel_rows_super_all on public.excel_import_rows;
create policy excel_rows_super_all on public.excel_import_rows
  for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists import_batches_super_all on public.import_batches;
create policy import_batches_super_all on public.import_batches
  for all using (public.is_super_admin()) with check (public.is_super_admin());

drop policy if exists import_logs_super_all on public.import_file_logs;
create policy import_logs_super_all on public.import_file_logs
  for all using (public.is_super_admin()) with check (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- Promote the known super admin (safe to re-run).
-- ----------------------------------------------------------------------------
update public.profiles
set role = 'super_admin', is_active = true
where email = 'mobiz.mu@gmail.com';
