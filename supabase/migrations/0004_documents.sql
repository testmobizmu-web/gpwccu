-- ============================================================================
-- 0004_documents.sql
-- Secure member document access control.
--
-- Model:
--   member_documents       — document metadata (storage path in a PRIVATE bucket)
--   document_access_rules  — who may see each document (all / role / status / member)
--   document_download_logs — audit of views/downloads
--
-- Files live in a PRIVATE Storage bucket ("member-documents"). The app never
-- exposes storage paths to members; it serves time-limited signed URLs created
-- server-side after an access check.
-- ============================================================================

-- Category + visibility enums ------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'document_category') then
    create type public.document_category as enum (
      'statement',
      'notice',
      'policy',
      'receipt',
      'loan_document',
      'savings_document',
      'general'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'document_audience') then
    create type public.document_audience as enum (
      'all_members',   -- every active member
      'status_group',  -- members whose status matches access_status
      'specific'       -- only members listed in document_access_rules
    );
  end if;
end$$;

-- member_documents -----------------------------------------------------------
create table if not exists public.member_documents (
  id              uuid primary key default gen_random_uuid(),
  title           text not null,
  description     text,
  category        public.document_category not null default 'general',
  bucket_id       text not null default 'member-documents',
  storage_path    text not null,
  file_name       text not null,
  mime_type       text,
  file_size       bigint,
  audience        public.document_audience not null default 'all_members',
  access_status   public.member_status,            -- used when audience = status_group
  is_active       boolean not null default true,
  is_archived     boolean not null default false,
  uploaded_by     uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists member_documents_category_idx on public.member_documents (category);
create index if not exists member_documents_active_idx on public.member_documents (is_active, is_archived);

-- document_access_rules (for audience = 'specific') --------------------------
create table if not exists public.document_access_rules (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.member_documents (id) on delete cascade,
  member_id    uuid not null references public.members (id) on delete cascade,
  created_at   timestamptz not null default now(),
  constraint document_access_rules_unique unique (document_id, member_id)
);

create index if not exists document_access_rules_document_idx on public.document_access_rules (document_id);
create index if not exists document_access_rules_member_idx on public.document_access_rules (member_id);

-- document_download_logs -----------------------------------------------------
create table if not exists public.document_download_logs (
  id            uuid primary key default gen_random_uuid(),
  document_id   uuid not null references public.member_documents (id) on delete cascade,
  member_id     uuid references public.members (id) on delete set null,
  actor_id      uuid references public.profiles (id) on delete set null,
  action        text not null default 'download',
  created_at    timestamptz not null default now()
);

create index if not exists document_download_logs_document_idx on public.document_download_logs (document_id);

-- updated_at trigger ---------------------------------------------------------
drop trigger if exists set_member_documents_updated_at on public.member_documents;
create trigger set_member_documents_updated_at
  before update on public.member_documents
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- can_member_access_document(doc) — true if the signed-in member may see the doc
-- ----------------------------------------------------------------------------
create or replace function public.can_member_access_document(doc public.member_documents)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  my_member public.members%rowtype;
begin
  if doc.is_active = false or doc.is_archived = true then
    return false;
  end if;

  select * into my_member
  from public.members
  where profile_id = auth.uid()
  limit 1;

  if not found then
    return false;
  end if;

  if doc.audience = 'all_members' then
    return true;
  elsif doc.audience = 'status_group' then
    return doc.access_status is not null and my_member.status = doc.access_status;
  elsif doc.audience = 'specific' then
    return exists (
      select 1 from public.document_access_rules r
      where r.document_id = doc.id and r.member_id = my_member.id
    );
  end if;

  return false;
end;
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security
-- ----------------------------------------------------------------------------
alter table public.member_documents      enable row level security;
alter table public.document_access_rules enable row level security;
alter table public.document_download_logs enable row level security;

-- member_documents: staff manage everything; members read only what they may access.
drop policy if exists member_documents_staff_all on public.member_documents;
create policy member_documents_staff_all on public.member_documents
  for all using (public.is_active_staff()) with check (public.is_active_staff());

drop policy if exists member_documents_select_allowed on public.member_documents;
create policy member_documents_select_allowed on public.member_documents
  for select using (public.can_member_access_document(member_documents));

-- document_access_rules: staff only.
drop policy if exists document_access_rules_staff_all on public.document_access_rules;
create policy document_access_rules_staff_all on public.document_access_rules
  for all using (public.is_active_staff()) with check (public.is_active_staff());

-- download logs: staff read all; members insert/read their own.
drop policy if exists document_logs_staff_all on public.document_download_logs;
create policy document_logs_staff_all on public.document_download_logs
  for all using (public.is_active_staff()) with check (public.is_active_staff());

drop policy if exists document_logs_member_insert on public.document_download_logs;
create policy document_logs_member_insert on public.document_download_logs
  for insert with check (
    exists (
      select 1 from public.members m
      where m.id = member_id and m.profile_id = auth.uid()
    )
  );

drop policy if exists document_logs_member_select on public.document_download_logs;
create policy document_logs_member_select on public.document_download_logs
  for select using (
    exists (
      select 1 from public.members m
      where m.id = member_id and m.profile_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- Storage bucket (private) + storage policies
-- The application serves files via signed URLs; members never read directly.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('member-documents', 'member-documents', false)
on conflict (id) do nothing;

-- Only active staff may read/write objects in the bucket directly.
-- Members never access the bucket directly; the server creates signed URLs
-- with the service role after an access check.
drop policy if exists member_documents_storage_staff on storage.objects;
create policy member_documents_storage_staff on storage.objects
  for all
  using (bucket_id = 'member-documents' and public.is_active_staff())
  with check (bucket_id = 'member-documents' and public.is_active_staff());
