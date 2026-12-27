-- =============================================================================
-- Locker — Private Family Vault (Supabase Schema, RLS Policies & RPC Functions)
-- =============================================================================
-- Run this script in your Supabase project's SQL Editor.
-- Implements exact MVP tables:
--   1. public.profiles
--   2. public.records
--   3. public.emergency_requests
--   4. public.access_logs
-- Plus supporting table:
--   5. public.invites (one-time invite links/codes for the single trusted member)
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. profiles
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  full_name     text,
  role          text not null check (role in ('owner', 'member')),
  invited_by    uuid references public.profiles(id),   -- null for owner
  created_at    timestamptz default now()
);

-- Enforce: Only ONE active Member per Owner
create unique index if not exists idx_one_active_member_per_owner
  on public.profiles (invited_by)
  where invited_by is not null and role = 'member';

-- -----------------------------------------------------------------------------
-- 2. records
-- -----------------------------------------------------------------------------
create table if not exists public.records (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references public.profiles(id) on delete cascade,
  name          text not null,
  type          text not null check (type in ('Insurance', 'Medical', 'Bank', 'Retirement', 'Loan')),
  location      text,
  nominee       text,
  expiry_date   date,
  family_knows  boolean not null default false,
  notes         text,
  is_critical   boolean not null default false,
  created_at    timestamptz default now(),
  updated_at    timestamptz default now()
);

create index if not exists idx_records_owner_id on public.records (owner_id);
create index if not exists idx_records_type on public.records (type);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_records_updated_at on public.records;
create trigger trg_records_updated_at
  before update on public.records
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. emergency_requests
-- -----------------------------------------------------------------------------
create table if not exists public.emergency_requests (
  id              uuid primary key default gen_random_uuid(),
  requester_id    uuid not null references public.profiles(id) on delete cascade,
  owner_id        uuid not null references public.profiles(id) on delete cascade,
  type            text not null check (type in ('Accident', 'Death')),
  status          text not null default 'pending'
                  check (status in ('pending', 'approved', 'rejected', 'revoked', 'expired')),
  waiting_until   timestamptz not null,
  created_at      timestamptz default now(),
  resolved_at     timestamptz
);

create index if not exists idx_emergency_requests_owner_id on public.emergency_requests (owner_id);
create index if not exists idx_emergency_requests_requester_id on public.emergency_requests (requester_id);

-- Enforce: Only ONE pending emergency request per Member at a time
create unique index if not exists idx_one_pending_request_per_requester
  on public.emergency_requests (requester_id)
  where status = 'pending';

-- -----------------------------------------------------------------------------
-- 4. access_logs
-- -----------------------------------------------------------------------------
create table if not exists public.access_logs (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references public.profiles(id) on delete cascade,
  action                text not null,
  record_id             uuid references public.records(id) on delete set null,
  emergency_request_id  uuid references public.emergency_requests(id) on delete set null,
  details               jsonb,
  created_at            timestamptz default now()
);

create index if not exists idx_access_logs_user_id on public.access_logs (user_id);
create index if not exists idx_access_logs_record_id on public.access_logs (record_id);
create index if not exists idx_access_logs_emergency_request_id on public.access_logs (emergency_request_id);
create index if not exists idx_access_logs_created_at on public.access_logs (created_at desc);

-- -----------------------------------------------------------------------------
-- 5. invites (supporting table for one-time invite links/codes)
-- -----------------------------------------------------------------------------
create table if not exists public.invites (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  code        text not null unique,
  expires_at  timestamptz not null default (now() + interval '7 days'),
  used_by     uuid references public.profiles(id) on delete set null,
  used_at     timestamptz,
  created_at  timestamptz default now()
);

create index if not exists idx_invites_owner_id on public.invites (owner_id);

-- =============================================================================
-- Helper Functions (SECURITY DEFINER to prevent RLS recursion)
-- =============================================================================

-- Checks if current user is the owner of a given member, or vice versa
create or replace function public.is_linked_profile(target_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where (p.id = auth.uid() and p.invited_by = target_id)
       or (p.id = target_id and p.invited_by = auth.uid())
  );
$$;

-- Checks whether current authenticated member has active approved emergency access
-- (Also treats pending requests whose waiting_until has passed as effective)
create or replace function public.has_approved_emergency_access(target_owner_id uuid, record_type text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.emergency_requests er
    where er.requester_id = auth.uid()
      and er.owner_id = target_owner_id
      and (
        er.status = 'approved'
        or (er.status = 'pending' and er.waiting_until <= now())
      )
      and (
        er.type = 'Death'
        or (er.type = 'Accident' and record_type in ('Medical', 'Insurance'))
      )
  );
$$;

-- Checks if current user is the member linked to the given owner
create or replace function public.is_member_of_owner(target_owner_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'member'
      and p.invited_by = target_owner_id
  );
$$;

-- =============================================================================
-- Enable Row Level Security (RLS)
-- =============================================================================
alter table public.profiles enable row level security;
alter table public.records enable row level security;
alter table public.emergency_requests enable row level security;
alter table public.access_logs enable row level security;
alter table public.invites enable row level security;

-- -----------------------------------------------------------------------------
-- RLS: profiles
--   - Users can read their own profile
--   - Owner can read the member they invited
--   - Member can read the owner who invited them
-- -----------------------------------------------------------------------------
drop policy if exists "profiles_select_self_or_linked" on public.profiles;
create policy "profiles_select_self_or_linked"
  on public.profiles for select
  using (id = auth.uid() or public.is_linked_profile(id));

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self"
  on public.profiles for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = (select role from public.profiles where id = auth.uid())
    and invited_by is not distinct from (select invited_by from public.profiles where id = auth.uid())
  );

-- -----------------------------------------------------------------------------
-- RLS: records
--   - Owner: full CRUD on own records
--   - Member: SELECT only when there is an approved emergency request and:
--       Death    -> all records of the owner
--       Accident -> only type IN ('Medical', 'Insurance')
--   - Member: NO INSERT / UPDATE / DELETE
-- -----------------------------------------------------------------------------
drop policy if exists "records_owner_select" on public.records;
create policy "records_owner_select"
  on public.records for select
  using (
    owner_id = auth.uid()
    or public.has_approved_emergency_access(owner_id, type)
  );

drop policy if exists "records_owner_insert" on public.records;
create policy "records_owner_insert"
  on public.records for insert
  with check (
    owner_id = auth.uid()
    and exists (select 1 from public.profiles where id = auth.uid() and role = 'owner')
  );

drop policy if exists "records_owner_update" on public.records;
create policy "records_owner_update"
  on public.records for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "records_owner_delete" on public.records;
create policy "records_owner_delete"
  on public.records for delete
  using (owner_id = auth.uid());

-- -----------------------------------------------------------------------------
-- RLS: emergency_requests
--   - Member can INSERT a request only for their owner (and only one pending at a time)
--   - Owner can SELECT + UPDATE status (reject / revoke)
--   - Both can read their own related requests
-- -----------------------------------------------------------------------------
drop policy if exists "emergency_requests_select_related" on public.emergency_requests;
create policy "emergency_requests_select_related"
  on public.emergency_requests for select
  using (requester_id = auth.uid() or owner_id = auth.uid());

drop policy if exists "emergency_requests_member_insert" on public.emergency_requests;
create policy "emergency_requests_member_insert"
  on public.emergency_requests for insert
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and public.is_member_of_owner(owner_id)
    and not exists (
      select 1
      from public.emergency_requests er
      where er.requester_id = auth.uid() and er.status = 'pending'
    )
  );

drop policy if exists "emergency_requests_owner_update" on public.emergency_requests;
create policy "emergency_requests_owner_update"
  on public.emergency_requests for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and status in ('rejected', 'revoked', 'approved'));

-- -----------------------------------------------------------------------------
-- RLS: access_logs
--   - Users can insert their own logs
--   - Users can read only their own logs
--   - Owner can also read logs related to their records / requests
-- -----------------------------------------------------------------------------
drop policy if exists "access_logs_insert_own" on public.access_logs;
create policy "access_logs_insert_own"
  on public.access_logs for insert
  with check (user_id = auth.uid());

drop policy if exists "access_logs_select_own_or_owner" on public.access_logs;
create policy "access_logs_select_own_or_owner"
  on public.access_logs for select
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.records r
      where r.id = access_logs.record_id and r.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.emergency_requests er
      where er.id = access_logs.emergency_request_id and er.owner_id = auth.uid()
    )
    or exists (
      select 1 from public.profiles p
      where p.id = access_logs.user_id and p.invited_by = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- RLS: invites
--   - Owner can view/delete their own invites
--   - Creation & redemption happen through SECURITY DEFINER RPCs
-- -----------------------------------------------------------------------------
drop policy if exists "invites_owner_select" on public.invites;
create policy "invites_owner_select"
  on public.invites for select
  using (owner_id = auth.uid());

drop policy if exists "invites_owner_delete" on public.invites;
create policy "invites_owner_delete"
  on public.invites for delete
  using (owner_id = auth.uid() and used_by is null);

-- =============================================================================
-- Triggers & RPC Functions
-- =============================================================================

-- Automatically create a profile when a new auth user signs up.
-- Pass raw_user_meta_data: { full_name, role: 'owner'|'member', invite_code?: '...' }
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_full_name text;
  v_invite_code text;
  v_invite public.invites%rowtype;
begin
  v_full_name := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1));
  v_invite_code := upper(trim(coalesce(new.raw_user_meta_data->>'invite_code', '')));
  v_role := case
    when v_invite_code <> '' then 'member'
    when (new.raw_user_meta_data->>'role') = 'member' then 'member'
    else 'owner'
  end;

  if v_role = 'member' then
    if v_invite_code = '' then
      raise exception 'A valid invite code is required to join as a trusted family member.';
    end if;

    select * into v_invite
    from public.invites
    where upper(code) = v_invite_code
      and used_by is null
      and expires_at > now()
    for update;

    if not found then
      raise exception 'Invite code is invalid, already used, or expired.';
    end if;

    if exists (
      select 1 from public.profiles
      where invited_by = v_invite.owner_id and role = 'member'
    ) then
      raise exception 'This vault already has an active trusted family member.';
    end if;

    insert into public.profiles (id, full_name, role, invited_by)
    values (new.id, v_full_name, 'member', v_invite.owner_id);

    update public.invites
    set used_by = new.id, used_at = now()
    where id = v_invite.id;

    insert into public.access_logs (user_id, action, details)
    values (new.id, 'accept_invite', jsonb_build_object('owner_id', v_invite.owner_id, 'invite_code', v_invite.code));
  else
    insert into public.profiles (id, full_name, role, invited_by)
    values (new.id, v_full_name, 'owner', null);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Generate a one-time invite code (Owner only; blocked if active member exists)
create or replace function public.create_owner_invite()
returns public.invites
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_code text;
  v_invite public.invites%rowtype;
begin
  select role into v_role from public.profiles where id = auth.uid();
  if v_role <> 'owner' then
    raise exception 'Only vault owners can create invites.';
  end if;

  if exists (
    select 1 from public.profiles
    where invited_by = auth.uid() and role = 'member'
  ) then
    raise exception 'Only one active trusted family member is allowed per vault.';
  end if;

  -- Remove any previous unused invites from this owner
  delete from public.invites where owner_id = auth.uid() and used_by is null;

  -- Generate readable 8-char alphanumeric code
  v_code := upper(substr(replace(encode(gen_random_bytes(6), 'base64'), '/', 'A'), 1, 4))
            || '-' ||
            upper(substr(replace(encode(gen_random_bytes(6), 'base64'), '+', 'B'), 1, 4));
  v_code := regexp_replace(v_code, '[^A-Z0-9-]', 'X', 'g');

  insert into public.invites (owner_id, code, expires_at)
  values (auth.uid(), v_code, now() + interval '7 days')
  returning * into v_invite;

  insert into public.access_logs (user_id, action, details)
  values (auth.uid(), 'create_invite', jsonb_build_object('invite_code', v_invite.code, 'expires_at', v_invite.expires_at));

  return v_invite;
end;
$$;

-- Promote any pending emergency requests whose waiting period has elapsed
create or replace function public.approve_due_emergency_requests()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec public.emergency_requests%rowtype;
  v_count integer := 0;
begin
  for v_rec in
    select *
    from public.emergency_requests
    where status = 'pending'
      and waiting_until <= now()
      and (requester_id = auth.uid() or owner_id = auth.uid())
    for update
  loop
    update public.emergency_requests
    set status = 'approved', resolved_at = now()
    where id = v_rec.id;

    insert into public.access_logs (user_id, action, emergency_request_id, details)
    values (
      v_rec.requester_id,
      'approve_emergency',
      v_rec.id,
      jsonb_build_object('type', v_rec.type, 'reason', 'waiting_period_elapsed')
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- Owner rejects a pending emergency request
create or replace function public.reject_emergency_request(p_request_id uuid)
returns public.emergency_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec public.emergency_requests%rowtype;
begin
  select * into v_rec
  from public.emergency_requests
  where id = p_request_id
  for update;

  if not found or v_rec.owner_id <> auth.uid() then
    raise exception 'Emergency request not found or access denied.';
  end if;

  if v_rec.status <> 'pending' then
    raise exception 'Only pending requests can be rejected.';
  end if;

  update public.emergency_requests
  set status = 'rejected', resolved_at = now()
  where id = p_request_id
  returning * into v_rec;

  insert into public.access_logs (user_id, action, emergency_request_id, details)
  values (auth.uid(), 'reject_emergency', v_rec.id, jsonb_build_object('type', v_rec.type));

  return v_rec;
end;
$$;

-- Owner revokes an approved emergency request at any time
create or replace function public.revoke_emergency_request(p_request_id uuid)
returns public.emergency_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rec public.emergency_requests%rowtype;
begin
  select * into v_rec
  from public.emergency_requests
  where id = p_request_id
  for update;

  if not found or v_rec.owner_id <> auth.uid() then
    raise exception 'Emergency request not found or access denied.';
  end if;

  if v_rec.status <> 'approved' then
    raise exception 'Only approved requests can be revoked.';
  end if;

  update public.emergency_requests
  set status = 'revoked', resolved_at = now()
  where id = p_request_id
  returning * into v_rec;

  insert into public.access_logs (user_id, action, emergency_request_id, details)
  values (auth.uid(), 'revoke_emergency', v_rec.id, jsonb_build_object('type', v_rec.type));

  return v_rec;
end;
$$;
