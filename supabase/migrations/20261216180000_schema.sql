-- ScopeFlow: multi-tenant schema, immutability triggers, and row level security.
-- Apply in Supabase SQL editor or via the Supabase CLI. The app uses the anon key
-- and the signed-in user; it does not use the service role.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------

create type public.member_role as enum ('owner', 'admin', 'member');
create type public.project_status as enum ('draft', 'active', 'on_hold', 'completed', 'cancelled');
create type public.scope_item_kind as enum ('task', 'deliverable');
create type public.scope_version_status as enum ('draft', 'locked');
create type public.cr_status as enum (
  'draft', 'pending_approval', 'approved', 'declined', 'cancelled', 'completed'
);
create type public.cr_version_status as enum ('draft', 'sent', 'superseded', 'approved', 'declined');
create type public.cr_initiator as enum ('client', 'studio');
create type public.cr_category as enum (
  'feature', 'revision_overage', 'content', 'integration', 'design', 'out_of_scope_fix', 'timeline', 'other'
);
create type public.approval_decision as enum ('approved', 'declined');
create type public.actor_type as enum ('user', 'client', 'system');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_name_len check (char_length(full_name) <= 120)
);

create unique index profiles_email_unique on public.profiles (email) where email <> '';

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  default_currency text not null default 'RUB',
  default_billing_rate numeric(12, 2),
  default_labor_cost_rate numeric(12, 2),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint organizations_name_len check (char_length(name) between 2 and 160),
  constraint organizations_currency check (default_currency ~ '^[A-Z]{3}$'),
  constraint organizations_rates check (
    (default_billing_rate is null or default_billing_rate > 0)
    and (default_labor_cost_rate is null or default_labor_cost_rate > 0)
  )
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  company text not null default '',
  email text not null default '',
  phone text not null default '',
  notes text not null default '',
  is_demo boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_name_len check (char_length(name) between 2 and 160)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null,
  description text not null default '',
  status public.project_status not null default 'draft',
  currency text not null,
  start_date date,
  end_date date,
  billing_rate numeric(12, 2) not null,
  labor_cost_rate numeric(12, 2),
  included_revision_rounds integer not null default 0,
  show_baseline_to_client boolean not null default false,
  baseline_amount_minor bigint,
  baseline_locked_at timestamptz,
  baseline_scope_version_id uuid,
  is_demo boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_name_len check (char_length(name) between 2 and 200),
  constraint projects_currency check (currency ~ '^[A-Z]{3}$'),
  constraint projects_billing check (billing_rate > 0),
  constraint projects_labor check (labor_cost_rate is null or labor_cost_rate > 0),
  constraint projects_rounds check (included_revision_rounds between 0 and 99),
  constraint projects_baseline_amount check (baseline_amount_minor is null or baseline_amount_minor >= 0),
  constraint projects_dates check (end_date is null or start_date is null or end_date >= start_date)
);

create table public.scope_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  version_number integer not null,
  status public.scope_version_status not null default 'draft',
  is_baseline boolean not null default false,
  included_summary text not null default '',
  excluded_summary text not null default '',
  revision_rounds integer not null default 0,
  contract_amount_minor bigint not null default 0,
  change_note text not null default '',
  currency text not null,
  locked_at timestamptz,
  locked_by uuid references public.profiles (id),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (project_id, version_number),
  constraint scope_rounds check (revision_rounds between 0 and 99),
  constraint scope_amount check (contract_amount_minor >= 0),
  constraint scope_currency check (currency ~ '^[A-Z]{3}$')
);

-- baseline_scope_version_id intentionally has no foreign key.
-- A foreign key with ON DELETE SET NULL would update the project during delete
-- and trip the immutability trigger. The lock function writes the id.

create unique index scope_one_baseline on public.scope_versions (project_id) where is_baseline;
create unique index scope_one_draft on public.scope_versions (project_id) where status = 'draft';

create table public.scope_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  scope_version_id uuid not null references public.scope_versions (id) on delete cascade,
  kind public.scope_item_kind not null,
  title text not null,
  description text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint scope_items_title check (char_length(title) between 1 and 200)
);

create table public.change_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  status public.cr_status not null default 'draft',
  initiator public.cr_initiator not null,
  initiator_name text not null default '',
  category public.cr_category not null,
  is_complimentary boolean not null default false,
  current_version_id uuid,
  is_demo boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.change_request_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  change_request_id uuid not null references public.change_requests (id) on delete cascade,
  version_number integer not null,
  status public.cr_version_status not null default 'draft',
  title text not null,
  description text not null default '',
  additional_hours numeric(8, 2) not null default 0,
  amount_minor bigint not null default 0,
  waived_amount_minor bigint not null default 0,
  currency text not null,
  schedule_impact_days integer not null default 0,
  schedule_impact_note text not null default '',
  client_comment text not null default '',
  internal_note text not null default '',
  is_complimentary boolean not null default false,
  locked_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (change_request_id, version_number),
  constraint cr_version_hours check (additional_hours >= 0 and additional_hours <= 1000),
  constraint cr_version_money check (amount_minor >= 0 and waived_amount_minor >= 0),
  constraint cr_version_complimentary check (
    (is_complimentary = false and waived_amount_minor = 0)
    or (is_complimentary = true and amount_minor = 0)
  ),
  constraint cr_version_days check (schedule_impact_days between -365 and 365),
  constraint cr_version_currency check (currency ~ '^[A-Z]{3}$')
);

alter table public.change_requests
  add constraint change_requests_current_version_fk
  foreign key (current_version_id) references public.change_request_versions (id) on delete set null;

create table public.approval_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  change_request_id uuid not null references public.change_requests (id) on delete cascade,
  change_request_version_id uuid not null references public.change_request_versions (id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  consumed_at timestamptz,
  last_viewed_at timestamptz,
  view_count integer not null default 0,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint approval_token_format check (token ~ '^[0-9a-f]{64}$')
);

create unique index approval_one_live_link
  on public.approval_links (change_request_version_id)
  where revoked_at is null and consumed_at is null;

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  change_request_id uuid not null references public.change_requests (id) on delete cascade,
  change_request_version_id uuid not null unique references public.change_request_versions (id) on delete cascade,
  approval_link_id uuid not null references public.approval_links (id) on delete cascade,
  decision public.approval_decision not null,
  decided_at timestamptz not null default now(),
  client_name text not null,
  client_email text not null default '',
  comment text not null default '',
  constraint approvals_name check (char_length(client_name) between 2 and 120)
);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  change_request_id uuid references public.change_requests (id) on delete set null,
  hours numeric(8, 2) not null,
  work_date date not null,
  description text not null default '',
  is_complimentary boolean not null default false,
  billing_rate_snapshot numeric(12, 2) not null,
  labor_cost_rate_snapshot numeric(12, 2),
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint time_hours check (hours > 0 and hours <= 1000),
  constraint time_rates check (
    billing_rate_snapshot > 0
    and (labor_cost_rate_snapshot is null or labor_cost_rate_snapshot > 0)
  )
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  change_request_id uuid references public.change_requests (id) on delete cascade,
  actor_type public.actor_type not null,
  actor_id uuid,
  actor_name text not null default '',
  event_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint activity_event_len check (char_length(event_type) between 3 and 80)
);

create index organization_members_user_idx on public.organization_members (user_id);
create index clients_org_idx on public.clients (organization_id, is_demo);
create index projects_org_idx on public.projects (organization_id, is_demo, status);
create index scope_versions_project_idx on public.scope_versions (project_id, version_number);
create index scope_items_version_idx on public.scope_items (scope_version_id, sort_order);
create index change_requests_project_idx on public.change_requests (project_id, status);
create index change_request_versions_cr_idx on public.change_request_versions (change_request_id, version_number);
create index time_entries_project_idx on public.time_entries (project_id, work_date);
create index activity_project_idx on public.activity_logs (project_id, created_at desc);
create index activity_org_idx on public.activity_logs (organization_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers and guards
-- ---------------------------------------------------------------------------

create or replace function public.sf_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.sf_touch_updated_at();
create trigger organizations_touch before update on public.organizations
  for each row execute function public.sf_touch_updated_at();
create trigger clients_touch before update on public.clients
  for each row execute function public.sf_touch_updated_at();
create trigger projects_touch before update on public.projects
  for each row execute function public.sf_touch_updated_at();
create trigger change_requests_touch before update on public.change_requests
  for each row execute function public.sf_touch_updated_at();

create or replace function public.is_member(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_org
      and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_manager(p_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = p_org
      and m.user_id = auth.uid()
      and m.role in ('owner', 'admin')
  );
$$;

create or replace function public.sf_assert_member(p_org uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_member(p_org) then
    raise exception 'SF:FORBIDDEN';
  end if;
end;
$$;

create or replace function public.sf_assert_manager(p_org uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_manager(p_org) then
    raise exception 'SF:FORBIDDEN';
  end if;
end;
$$;

create or replace function public.sf_actor_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(nullif(trim(full_name), ''), nullif(email, ''), 'Пользователь')
  from public.profiles
  where id = auth.uid();
$$;

create or replace function public.sf_log(
  p_org uuid,
  p_project uuid,
  p_client uuid,
  p_change uuid,
  p_event text,
  p_summary text,
  p_metadata jsonb default '{}'::jsonb,
  p_actor_type public.actor_type default 'user',
  p_actor_name text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.activity_logs (
    organization_id, project_id, client_id, change_request_id,
    actor_type, actor_id, actor_name, event_type, summary, metadata
  )
  values (
    p_org,
    p_project,
    p_client,
    p_change,
    p_actor_type,
    case when p_actor_type = 'user' then auth.uid() else null end,
    coalesce(nullif(trim(p_actor_name), ''), public.sf_actor_name(), 'Пользователь'),
    p_event,
    p_summary,
    coalesce(p_metadata, '{}'::jsonb)
  );
end;
$$;

create or replace function public.sf_guard_project()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.baseline_amount_minor is not null
     and new.baseline_amount_minor is distinct from old.baseline_amount_minor then
    raise exception 'SF:BASELINE_LOCKED';
  end if;
  if old.baseline_locked_at is not null
     and new.baseline_locked_at is distinct from old.baseline_locked_at then
    raise exception 'SF:BASELINE_LOCKED';
  end if;
  if old.baseline_scope_version_id is not null
     and new.baseline_scope_version_id is distinct from old.baseline_scope_version_id then
    raise exception 'SF:BASELINE_LOCKED';
  end if;
  if old.is_demo is distinct from new.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if old.baseline_locked_at is not null and new.currency is distinct from old.currency then
    raise exception 'SF:CURRENCY_LOCKED';
  end if;
  if new.organization_id is distinct from old.organization_id then
    raise exception 'SF:FORBIDDEN';
  end if;
  return new;
end;
$$;

create trigger projects_guard before update on public.projects
  for each row execute function public.sf_guard_project();

create or replace function public.sf_guard_scope_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status = 'locked' then
    raise exception 'SF:SCOPE_LOCKED';
  end if;
  if new.status is distinct from old.status
     and not (old.status = 'draft' and new.status = 'locked') then
    raise exception 'SF:SCOPE_STATUS';
  end if;
  if new.is_baseline and not old.is_baseline then
    if new.version_number <> 1 or new.status <> 'locked' then
      raise exception 'SF:BASELINE_FLAG';
    end if;
  end if;
  if old.is_baseline and not new.is_baseline then
    raise exception 'SF:BASELINE_FLAG';
  end if;
  if new.project_id is distinct from old.project_id
     or new.organization_id is distinct from old.organization_id
     or new.version_number is distinct from old.version_number then
    raise exception 'SF:SCOPE_LOCKED';
  end if;
  return new;
end;
$$;

create trigger scope_versions_guard before update on public.scope_versions
  for each row execute function public.sf_guard_scope_version();

create or replace function public.sf_guard_scope_item()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_status public.scope_version_status;
  v_id uuid;
begin
  v_id := coalesce(new.scope_version_id, old.scope_version_id);
  select status into v_status from public.scope_versions where id = v_id;
  if v_status = 'locked' then
    raise exception 'SF:SCOPE_LOCKED';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger scope_items_guard
  before insert or update or delete on public.scope_items
  for each row execute function public.sf_guard_scope_item();

create or replace function public.sf_guard_cr_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status <> 'draft' then
    if new.title is distinct from old.title
       or new.description is distinct from old.description
       or new.additional_hours is distinct from old.additional_hours
       or new.amount_minor is distinct from old.amount_minor
       or new.waived_amount_minor is distinct from old.waived_amount_minor
       or new.schedule_impact_days is distinct from old.schedule_impact_days
       or new.schedule_impact_note is distinct from old.schedule_impact_note
       or new.client_comment is distinct from old.client_comment
       or new.internal_note is distinct from old.internal_note
       or new.is_complimentary is distinct from old.is_complimentary
       or new.currency is distinct from old.currency
       or new.project_id is distinct from old.project_id
       or new.change_request_id is distinct from old.change_request_id
       or new.version_number is distinct from old.version_number
    then
      raise exception 'SF:VERSION_LOCKED';
    end if;
  end if;

  if old.status is distinct from new.status then
    if not (
      (old.status = 'draft' and new.status in ('sent', 'approved'))
      or (old.status = 'sent' and new.status in ('superseded', 'approved', 'declined'))
      or (old.status = 'approved' and new.status = 'superseded')
      or (old.status = 'declined' and new.status = 'superseded')
    ) then
      raise exception 'SF:VERSION_STATUS';
    end if;
  end if;

  if old.status = 'draft' and new.status = 'approved' then
    if not new.is_complimentary or new.amount_minor <> 0 or new.waived_amount_minor <= 0 then
      raise exception 'SF:WAIVED_REQUIRED';
    end if;
  end if;

  if old.status = 'sent' and new.status = 'approved' then
    if not exists (
      select 1 from public.approvals a
      where a.change_request_version_id = new.id and a.decision = 'approved'
    ) then
      raise exception 'SF:APPROVAL_REQUIRED';
    end if;
  end if;

  if old.status = 'sent' and new.status = 'declined' then
    if not exists (
      select 1 from public.approvals a
      where a.change_request_version_id = new.id and a.decision = 'declined'
    ) then
      raise exception 'SF:APPROVAL_REQUIRED';
    end if;
  end if;

  return new;
end;
$$;

create trigger change_request_versions_guard before update on public.change_request_versions
  for each row execute function public.sf_guard_cr_version();

create or replace function public.sf_guard_change_request()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.is_demo is distinct from new.is_demo
     or old.project_id is distinct from new.project_id
     or old.organization_id is distinct from new.organization_id then
    raise exception 'SF:REQUEST_LOCKED';
  end if;

  if old.current_version_id is distinct from new.current_version_id
     and new.current_version_id is not null
     and old.status = new.status
     and old.status <> 'draft' then
    raise exception 'SF:REQUEST_LOCKED';
  end if;

  if old.status <> 'draft' and old.status = new.status then
    if old.title is distinct from new.title
       or old.initiator is distinct from new.initiator
       or old.initiator_name is distinct from new.initiator_name
       or old.category is distinct from new.category
       or old.is_complimentary is distinct from new.is_complimentary then
      raise exception 'SF:REQUEST_LOCKED';
    end if;
  end if;

  if old.status is distinct from new.status then
    if old.status in ('completed', 'cancelled') then
      raise exception 'SF:REQUEST_TERMINAL';
    end if;
    if not (
      (old.status = 'draft' and new.status in ('pending_approval', 'approved', 'cancelled'))
      or (old.status = 'pending_approval' and new.status in ('draft', 'approved', 'declined', 'cancelled'))
      or (old.status = 'approved' and new.status in ('draft', 'completed', 'cancelled'))
      or (old.status = 'declined' and new.status in ('draft', 'cancelled'))
    ) then
      raise exception 'SF:REQUEST_STATUS';
    end if;
  end if;

  if old.status = 'draft' and new.status = 'approved' then
    if not new.is_complimentary then
      raise exception 'SF:APPROVAL_REQUIRED';
    end if;
    if not exists (
      select 1
      from public.change_request_versions v
      where v.id = new.current_version_id
        and v.is_complimentary
        and v.amount_minor = 0
        and v.waived_amount_minor > 0
        and v.status = 'approved'
    ) then
      raise exception 'SF:WAIVED_REQUIRED';
    end if;
  end if;

  if old.status = 'pending_approval' and new.status in ('approved', 'declined') then
    if not exists (
      select 1
      from public.approvals a
      where a.change_request_version_id = new.current_version_id
        and a.decision::text = new.status::text
    ) then
      raise exception 'SF:APPROVAL_REQUIRED';
    end if;
  end if;

  return new;
end;
$$;

create trigger change_requests_guard before update on public.change_requests
  for each row execute function public.sf_guard_change_request();

create or replace function public.sf_guard_approval()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'SF:APPROVAL_IMMUTABLE';
end;
$$;

create trigger approvals_no_update before update on public.approvals
  for each row execute function public.sf_guard_approval();

create or replace function public.sf_guard_activity()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'SF:ACTIVITY_IMMUTABLE';
end;
$$;

create trigger activity_no_update before update on public.activity_logs
  for each row execute function public.sf_guard_activity();

create or replace function public.sf_guard_link()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.token is distinct from old.token
     or new.change_request_version_id is distinct from old.change_request_version_id
     or new.organization_id is distinct from old.organization_id then
    raise exception 'SF:LINK_LOCKED';
  end if;
  if old.consumed_at is not null and new.consumed_at is distinct from old.consumed_at then
    raise exception 'SF:LINK_LOCKED';
  end if;
  if old.revoked_at is not null and new.revoked_at is distinct from old.revoked_at then
    raise exception 'SF:LINK_LOCKED';
  end if;
  return new;
end;
$$;

create trigger approval_links_guard before update on public.approval_links
  for each row execute function public.sf_guard_link();

-- ---------------------------------------------------------------------------
-- Auth profile
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    lower(coalesce(new.email, '')),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row level security. Writes go through security definer functions.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.clients enable row level security;
alter table public.projects enable row level security;
alter table public.scope_versions enable row level security;
alter table public.scope_items enable row level security;
alter table public.change_requests enable row level security;
alter table public.change_request_versions enable row level security;
alter table public.approval_links enable row level security;
alter table public.approvals enable row level security;
alter table public.time_entries enable row level security;
alter table public.activity_logs enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.organization_members mine
      join public.organization_members theirs
        on theirs.organization_id = mine.organization_id
      where mine.user_id = auth.uid()
        and theirs.user_id = profiles.id
    )
  );

create policy organizations_select on public.organizations
  for select to authenticated
  using (public.is_member(id));

create policy members_select on public.organization_members
  for select to authenticated
  using (public.is_member(organization_id));

create policy clients_select on public.clients
  for select to authenticated
  using (public.is_member(organization_id));

create policy projects_select on public.projects
  for select to authenticated
  using (public.is_member(organization_id));

create policy scope_versions_select on public.scope_versions
  for select to authenticated
  using (public.is_member(organization_id));

create policy scope_items_select on public.scope_items
  for select to authenticated
  using (public.is_member(organization_id));

create policy change_requests_select on public.change_requests
  for select to authenticated
  using (public.is_member(organization_id));

create policy change_request_versions_select on public.change_request_versions
  for select to authenticated
  using (public.is_member(organization_id));

create policy approval_links_select on public.approval_links
  for select to authenticated
  using (public.is_member(organization_id));

create policy approvals_select on public.approvals
  for select to authenticated
  using (public.is_member(organization_id));

create policy time_entries_select on public.time_entries
  for select to authenticated
  using (public.is_member(organization_id));

create policy activity_logs_select on public.activity_logs
  for select to authenticated
  using (public.is_member(organization_id));

revoke all on all tables in schema public from public;
revoke all on all tables in schema public from anon;
grant select on
  public.profiles,
  public.organizations,
  public.organization_members,
  public.clients,
  public.projects,
  public.scope_versions,
  public.scope_items,
  public.change_requests,
  public.change_request_versions,
  public.approval_links,
  public.approvals,
  public.time_entries,
  public.activity_logs
to authenticated;
