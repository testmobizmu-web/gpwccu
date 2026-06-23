-- ============================================================================
-- GPWCCU Cooperative Management System
-- Migration 0001 — Initial schema (enums, tables, indexes, constraints)
-- ----------------------------------------------------------------------------
-- Government Printing Workers' Co-operative Credit Union
--
-- Apply with the Supabase CLI:
--     supabase db push
-- or paste into the Supabase SQL editor in order (0001, 0002, 0003).
--
-- This migration is idempotent where practical (IF NOT EXISTS) so it can be
-- re-run safely during development.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- Enumerated types
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('super_admin', 'admin', 'executive', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.member_status as enum ('active', 'inactive', 'suspended', 'closed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.savings_transaction_type as enum ('deposit', 'withdrawal', 'adjustment');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.loan_status as enum
    ('pending', 'approved', 'active', 'completed', 'rejected', 'cancelled', 'defaulted');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.loan_application_status as enum
    ('pending', 'under_review', 'approved', 'rejected', 'cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.cashbook_entry_type as enum ('income', 'expense', 'transfer', 'adjustment');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.receipt_type as enum
    ('savings_deposit', 'savings_withdrawal', 'loan_disbursement', 'loan_repayment', 'cashbook');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- profiles  (1:1 with auth.users — drives roles & login permission)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text not null default 'New User',
  email         text,
  phone         text,
  role          public.app_role not null default 'member',
  is_active     boolean not null default true,
  last_login_at timestamptz,
  created_at    timestamptz not null default now()
);

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_is_active_idx on public.profiles (is_active);

-- ----------------------------------------------------------------------------
-- members
-- ----------------------------------------------------------------------------
create table if not exists public.members (
  id                       uuid primary key default gen_random_uuid(),
  profile_id               uuid references public.profiles (id) on delete set null,
  member_no                text not null,
  full_name                text not null,
  national_id              text,
  address                  text,
  telephone                text,
  email                    text,
  beneficiary_name         text,
  beneficiary_relationship text,
  beneficiary_phone        text,
  beneficiary_address      text,
  status                   public.member_status not null default 'active',
  joined_at                date,
  notes                    text,
  created_by               uuid references public.profiles (id) on delete set null,
  updated_by               uuid references public.profiles (id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  -- One record only per member/account number (critical import rule):
  constraint members_member_no_key unique (member_no)
);

create index if not exists members_profile_id_idx on public.members (profile_id);
create index if not exists members_status_idx on public.members (status);
create index if not exists members_full_name_idx on public.members (full_name);

-- ----------------------------------------------------------------------------
-- savings_transactions
-- ----------------------------------------------------------------------------
create table if not exists public.savings_transactions (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null references public.members (id) on delete cascade,
  transaction_no   text not null,
  type             public.savings_transaction_type not null,
  amount           numeric(14,2) not null check (amount >= 0),
  transaction_date date not null,
  description      text,
  reference_no     text,
  created_by       uuid references public.profiles (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint savings_transactions_transaction_no_key unique (transaction_no)
);

create index if not exists savings_member_id_idx on public.savings_transactions (member_id);
create index if not exists savings_type_idx on public.savings_transactions (type);
create index if not exists savings_date_idx on public.savings_transactions (transaction_date);
-- Speeds up clearing of imported rows on re-import (transaction_no like 'IMP-%'):
create index if not exists savings_txn_no_prefix_idx
  on public.savings_transactions (transaction_no text_pattern_ops);

-- ----------------------------------------------------------------------------
-- loans
-- ----------------------------------------------------------------------------
create table if not exists public.loans (
  id                uuid primary key default gen_random_uuid(),
  loan_no           text not null,
  member_id         uuid not null references public.members (id) on delete cascade,
  principal_amount  numeric(14,2) not null check (principal_amount >= 0),
  interest_rate     numeric(6,3) not null default 0,
  repayment_months  integer not null default 1 check (repayment_months >= 1),
  start_date        date,
  expected_end_date date,
  status            public.loan_status not null default 'pending',
  notes             text,
  approved_by       uuid references public.profiles (id) on delete set null,
  created_by        uuid references public.profiles (id) on delete set null,
  application_id    uuid,
  created_at        timestamptz not null default now(),
  constraint loans_loan_no_key unique (loan_no)
);

create index if not exists loans_member_id_idx on public.loans (member_id);
create index if not exists loans_status_idx on public.loans (status);
create index if not exists loans_loan_no_prefix_idx
  on public.loans (loan_no text_pattern_ops);

-- ----------------------------------------------------------------------------
-- loan_repayments
-- ----------------------------------------------------------------------------
create table if not exists public.loan_repayments (
  id             uuid primary key default gen_random_uuid(),
  repayment_no   text not null,
  loan_id        uuid not null references public.loans (id) on delete cascade,
  member_id      uuid not null references public.members (id) on delete cascade,
  amount         numeric(14,2) not null check (amount >= 0),
  repayment_date date not null,
  description    text,
  reference_no   text,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint loan_repayments_repayment_no_key unique (repayment_no)
);

create index if not exists repayments_loan_id_idx on public.loan_repayments (loan_id);
create index if not exists repayments_member_id_idx on public.loan_repayments (member_id);
create index if not exists repayments_date_idx on public.loan_repayments (repayment_date);

-- ----------------------------------------------------------------------------
-- loan_applications
-- ----------------------------------------------------------------------------
create table if not exists public.loan_applications (
  id                             uuid primary key default gen_random_uuid(),
  application_no                 text not null,
  member_id                      uuid not null references public.members (id) on delete cascade,
  requested_amount               numeric(14,2) not null check (requested_amount >= 0),
  eligible_amount_at_application numeric(14,2),
  repayment_months               integer check (repayment_months >= 1),
  purpose                        text,
  status                         public.loan_application_status not null default 'pending',
  review_notes                   text,
  reviewed_at                    timestamptz,
  reviewed_by                    uuid references public.profiles (id) on delete set null,
  created_at                     timestamptz not null default now(),
  constraint loan_applications_application_no_key unique (application_no)
);

create index if not exists applications_member_id_idx on public.loan_applications (member_id);
create index if not exists applications_status_idx on public.loan_applications (status);

-- Now that loan_applications exists, wire the loans.application_id foreign key.
alter table public.loans
  drop constraint if exists loans_application_id_fkey;
alter table public.loans
  add constraint loans_application_id_fkey
  foreign key (application_id)
  references public.loan_applications (id) on delete set null;

-- ----------------------------------------------------------------------------
-- loan_payment_schedules  (installment plan per loan)
-- ----------------------------------------------------------------------------
create table if not exists public.loan_payment_schedules (
  id              uuid primary key default gen_random_uuid(),
  loan_id         uuid not null references public.loans (id) on delete cascade,
  installment_no  integer not null check (installment_no >= 1),
  due_date        date not null,
  expected_amount numeric(14,2) not null default 0 check (expected_amount >= 0),
  paid_amount     numeric(14,2) not null default 0 check (paid_amount >= 0),
  is_paid         boolean not null default false,
  created_at      timestamptz not null default now()
);

create index if not exists schedules_loan_id_idx on public.loan_payment_schedules (loan_id);
create index if not exists schedules_due_date_idx on public.loan_payment_schedules (due_date);

-- ----------------------------------------------------------------------------
-- cashbook_entries
-- ----------------------------------------------------------------------------
create table if not exists public.cashbook_entries (
  id           uuid primary key default gen_random_uuid(),
  entry_no     text not null,
  entry_type   public.cashbook_entry_type not null,
  entry_date   date not null,
  category     text,
  description  text,
  debit        numeric(14,2) not null default 0 check (debit >= 0),
  credit       numeric(14,2) not null default 0 check (credit >= 0),
  reference_no text,
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint cashbook_entries_entry_no_key unique (entry_no)
);

create index if not exists cashbook_date_idx on public.cashbook_entries (entry_date);
create index if not exists cashbook_type_idx on public.cashbook_entries (entry_type);

-- ----------------------------------------------------------------------------
-- receipts
-- ----------------------------------------------------------------------------
create table if not exists public.receipts (
  id                     uuid primary key default gen_random_uuid(),
  receipt_no             text not null,
  receipt_type           public.receipt_type not null,
  amount                 numeric(14,2) not null check (amount >= 0),
  issued_date            date not null default current_date,
  notes                  text,
  member_id              uuid references public.members (id) on delete set null,
  savings_transaction_id uuid references public.savings_transactions (id) on delete set null,
  loan_repayment_id      uuid references public.loan_repayments (id) on delete set null,
  loan_id                uuid references public.loans (id) on delete set null,
  cashbook_entry_id      uuid references public.cashbook_entries (id) on delete set null,
  issued_by              uuid references public.profiles (id) on delete set null,
  created_at             timestamptz not null default now(),
  constraint receipts_receipt_no_key unique (receipt_no)
);

create index if not exists receipts_member_id_idx on public.receipts (member_id);
create index if not exists receipts_type_idx on public.receipts (receipt_type);
create index if not exists receipts_issued_date_idx on public.receipts (issued_date);

-- ----------------------------------------------------------------------------
-- audit_logs
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id         uuid primary key default gen_random_uuid(),
  actor_id   uuid references public.profiles (id) on delete set null,
  action     text not null,
  table_name text not null,
  record_id  text,
  old_data   jsonb,
  new_data   jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists audit_actor_idx on public.audit_logs (actor_id);
create index if not exists audit_table_idx on public.audit_logs (table_name);
create index if not exists audit_action_idx on public.audit_logs (action);
create index if not exists audit_created_idx on public.audit_logs (created_at desc);

-- ----------------------------------------------------------------------------
-- system_settings  (single-row configuration table)
-- ----------------------------------------------------------------------------
create table if not exists public.system_settings (
  id                   uuid primary key default gen_random_uuid(),
  organization_name    text not null default 'Government Printing Workers'' Co-operative Credit Union',
  organization_address text default '194 Royal Road, Beau Bassin',
  organization_phone   text default '466 6088',
  organization_email   text default 'gpwccu@hotmail.com',
  loan_multiplier      numeric(6,2) not null default 2.5,
  currency_code        text not null default 'MUR',
  receipt_prefix       text not null default 'RCT',
  savings_prefix       text not null default 'SVG',
  withdrawal_prefix    text not null default 'WDL',
  loan_prefix          text not null default 'LOAN',
  repayment_prefix     text not null default 'RPM',
  application_prefix   text not null default 'APP',
  cashbook_prefix      text not null default 'CB',
  updated_at           timestamptz not null default now(),
  updated_by           uuid references public.profiles (id) on delete set null
);

-- ----------------------------------------------------------------------------
-- share_transactions  (imported from legacy Excel ledgers)
-- ----------------------------------------------------------------------------
create table if not exists public.share_transactions (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null references public.members (id) on delete cascade,
  transaction_no   text not null,
  transaction_date date,
  cash_book_no     text,
  shares_purchased numeric(14,2) not null default 0,
  shares_withdrawn numeric(14,2) not null default 0,
  balance_shares   numeric(14,2) not null default 0,
  source_file      text,
  created_at       timestamptz not null default now(),
  constraint share_transactions_transaction_no_key unique (transaction_no)
);

create index if not exists shares_member_id_idx on public.share_transactions (member_id);
create index if not exists shares_txn_no_prefix_idx
  on public.share_transactions (transaction_no text_pattern_ops);

-- ----------------------------------------------------------------------------
-- excel_import_rows  (raw backup of every imported Excel row)
-- ----------------------------------------------------------------------------
create table if not exists public.excel_import_rows (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid references public.members (id) on delete cascade,
  member_no   text,
  member_name text,
  source_file text,
  excel_row   integer,
  row_data    jsonb,
  imported_at timestamptz not null default now()
);

create index if not exists excel_rows_member_id_idx on public.excel_import_rows (member_id);
create index if not exists excel_rows_member_no_idx on public.excel_import_rows (member_no);

-- ----------------------------------------------------------------------------
-- import_batches  (one row per import session)
-- ----------------------------------------------------------------------------
create table if not exists public.import_batches (
  id               uuid primary key default gen_random_uuid(),
  batch_name       text,
  source_folder    text,
  total_files      integer not null default 0,
  imported_files   integer not null default 0,
  skipped_files    integer not null default 0,
  failed_files     integer not null default 0,
  total_savings    integer not null default 0,
  total_repayments integer not null default 0,
  total_shares     integer not null default 0,
  total_raw_rows   integer not null default 0,
  status           text not null default 'running',
  started_at       timestamptz not null default now(),
  completed_at     timestamptz
);

-- ----------------------------------------------------------------------------
-- import_file_logs  (exactly one latest row per member/account number)
-- ----------------------------------------------------------------------------
create table if not exists public.import_file_logs (
  id               uuid primary key default gen_random_uuid(),
  batch_id         uuid references public.import_batches (id) on delete set null,
  source_file      text,
  last_source_file text,
  member_no        text,
  member_name      text,
  status           text not null default 'imported',
  savings_count    integer not null default 0,
  repayment_count  integer not null default 0,
  share_count      integer not null default 0,
  raw_count        integer not null default 0,
  error_message    text,
  import_count     integer not null default 1,
  imported_at      timestamptz not null default now(),
  last_imported_at timestamptz
);

-- Enforce "one latest file per member/account number". Skipped/failed rows may
-- have a null member_no; the partial unique index ignores those so they never
-- collide while still guaranteeing uniqueness for real members.
create unique index if not exists import_file_logs_member_no_key
  on public.import_file_logs (member_no)
  where member_no is not null;

-- ----------------------------------------------------------------------------
-- Seed the single system_settings row if none exists.
-- ----------------------------------------------------------------------------
insert into public.system_settings (organization_name)
select 'Government Printing Workers'' Co-operative Credit Union'
where not exists (select 1 from public.system_settings);
