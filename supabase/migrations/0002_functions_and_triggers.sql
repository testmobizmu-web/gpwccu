-- ============================================================================
-- GPWCCU Cooperative Management System
-- Migration 0002 — Helper functions & triggers
-- ----------------------------------------------------------------------------
-- These SECURITY DEFINER helpers are used by the RLS policies in 0003. Keeping
-- the role lookups in stable functions avoids recursive policy evaluation on
-- the profiles table and keeps policy expressions readable.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- current_app_role() — the role of the currently authenticated user.
-- ----------------------------------------------------------------------------
create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid()
    and is_active = true
$$;

-- ----------------------------------------------------------------------------
-- is_active_staff() — true for active super_admin / admin / executive.
-- ----------------------------------------------------------------------------
create or replace function public.is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
      and role in ('super_admin', 'admin', 'executive')
  )
$$;

-- ----------------------------------------------------------------------------
-- is_super_admin() — true only for an active super_admin.
-- ----------------------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
      and role = 'super_admin'
  )
$$;

-- ----------------------------------------------------------------------------
-- owns_member(member_id) — true if the signed-in member owns that member row.
-- Used so members can only read their own financial records.
-- ----------------------------------------------------------------------------
create or replace function public.owns_member(target_member uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.members m
    where m.id = target_member
      and m.profile_id = auth.uid()
  )
$$;

-- ----------------------------------------------------------------------------
-- set_updated_at() — generic trigger to maintain updated_at columns.
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists members_set_updated_at on public.members;
create trigger members_set_updated_at
  before update on public.members
  for each row
  execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- handle_new_user() — create a profile automatically when an auth user is
-- created. New users default to the 'member' role and active status.
-- The known super admin is promoted by 0003 / the upgrade script.
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role, is_active)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    'member',
    true
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
