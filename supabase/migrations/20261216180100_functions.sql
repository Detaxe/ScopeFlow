-- ScopeFlow business functions. Writes are security definer; table grants are select-only.

create type public.cr_field_set as (
  title text,
  description text,
  initiator public.cr_initiator,
  initiator_name text,
  category public.cr_category,
  hours numeric,
  amount_minor bigint,
  waived_amount_minor bigint,
  days integer,
  schedule_note text,
  client_comment text,
  internal_note text,
  is_complimentary boolean
);

create or replace function public.sf_currency(p_currency text)
returns text
language plpgsql
set search_path = public
as $$
declare
  v text := upper(trim(coalesce(p_currency, '')));
begin
  if v not in ('RUB', 'USD', 'EUR', 'GBP', 'KZT') then
    raise exception 'SF:INVALID_CURRENCY';
  end if;
  return v;
end;
$$;

create or replace function public.sf_bounded(p_value text, p_min integer, p_max integer, p_code text)
returns text
language plpgsql
set search_path = public
as $$
declare
  v text := trim(coalesce(p_value, ''));
begin
  if char_length(v) < p_min or char_length(v) > p_max then
    raise exception '%', p_code;
  end if;
  return v;
end;
$$;

create or replace function public.sf_email(p_value text)
returns text
language plpgsql
set search_path = public
as $$
declare
  v text := nullif(lower(trim(coalesce(p_value, ''))), '');
begin
  if v is null then
    return '';
  end if;
  if char_length(v) > 200 or v !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'SF:INVALID_EMAIL';
  end if;
  return v;
end;
$$;

create or replace function public.sf_rate(p_value numeric, p_required boolean)
returns numeric
language plpgsql
set search_path = public
as $$
begin
  if p_value is null then
    if p_required then
      raise exception 'SF:INVALID_RATE';
    end if;
    return null;
  end if;
  if p_value <= 0 then
    raise exception 'SF:INVALID_RATE';
  end if;
  return round(p_value, 2);
end;
$$;

create or replace function public.sf_cr_fields(
  p_title text,
  p_description text,
  p_initiator text,
  p_initiator_name text,
  p_category text,
  p_hours numeric,
  p_amount bigint,
  p_waived bigint,
  p_days integer,
  p_schedule_note text,
  p_client_comment text,
  p_internal_note text,
  p_complimentary boolean,
  p_fallback_name text
)
returns public.cr_field_set
language plpgsql
set search_path = public
as $$
declare
  v public.cr_field_set;
begin
  v.title := public.sf_bounded(p_title, 2, 200, 'SF:INVALID_TITLE');
  v.description := trim(coalesce(p_description, ''));
  if char_length(v.description) > 8000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  if p_initiator not in ('client', 'studio') then
    raise exception 'SF:INVALID_INITIATOR';
  end if;
  v.initiator := p_initiator::public.cr_initiator;
  v.initiator_name := trim(coalesce(p_initiator_name, ''));
  if v.initiator_name = '' then
    v.initiator_name := trim(coalesce(p_fallback_name, ''));
  end if;
  v.initiator_name := public.sf_bounded(v.initiator_name, 2, 120, 'SF:INVALID_NAME');
  if p_category not in (
    'feature', 'revision_overage', 'content', 'integration', 'design', 'out_of_scope_fix', 'timeline', 'other'
  ) then
    raise exception 'SF:INVALID_CATEGORY';
  end if;
  v.category := p_category::public.cr_category;
  if p_hours is null or p_hours < 0 or p_hours > 1000 then
    raise exception 'SF:INVALID_HOURS';
  end if;
  v.hours := round(p_hours, 2);
  if p_amount is null or p_amount < 0 or p_waived is null or p_waived < 0 then
    raise exception 'SF:INVALID_AMOUNT';
  end if;
  if p_days is null or p_days < -365 or p_days > 365 then
    raise exception 'SF:INVALID_DAYS';
  end if;
  v.days := p_days;
  v.is_complimentary := coalesce(p_complimentary, false);
  if v.is_complimentary then
    if p_amount <> 0 then
      raise exception 'SF:COMPLIMENTARY_AMOUNT';
    end if;
    v.amount_minor := 0;
    v.waived_amount_minor := p_waived;
  else
    if p_waived <> 0 then
      raise exception 'SF:WAIVED_ONLY_FREE';
    end if;
    v.amount_minor := p_amount;
    v.waived_amount_minor := 0;
  end if;
  v.schedule_note := trim(coalesce(p_schedule_note, ''));
  v.client_comment := trim(coalesce(p_client_comment, ''));
  v.internal_note := trim(coalesce(p_internal_note, ''));
  if char_length(v.schedule_note) > 2000
     or char_length(v.client_comment) > 4000
     or char_length(v.internal_note) > 4000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  return v;
end;
$$;

create or replace function public.sf_clone_draft(p_version uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.change_request_versions%rowtype;
  v_next integer;
  v_id uuid;
begin
  select * into v from public.change_request_versions where id = p_version;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  select coalesce(max(version_number), 0) + 1
    into v_next
  from public.change_request_versions
  where change_request_id = v.change_request_id;

  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status,
    title, description, additional_hours, amount_minor, waived_amount_minor,
    currency, schedule_impact_days, schedule_impact_note, client_comment,
    internal_note, is_complimentary, created_by
  )
  values (
    v.organization_id, v.project_id, v.change_request_id, v_next, 'draft',
    v.title, v.description, v.additional_hours, v.amount_minor, v.waived_amount_minor,
    v.currency, v.schedule_impact_days, v.schedule_impact_note, v.client_comment,
    v.internal_note, v.is_complimentary, auth.uid()
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organization and profile
-- ---------------------------------------------------------------------------

create or replace function public.create_organization(
  p_name text,
  p_currency text,
  p_billing_rate numeric,
  p_labor_rate numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_currency text;
begin
  if v_uid is null then
    raise exception 'SF:AUTH_REQUIRED';
  end if;
  if not exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'SF:PROFILE_MISSING';
  end if;
  v_currency := public.sf_currency(p_currency);
  insert into public.organizations (
    name, slug, default_currency, default_billing_rate, default_labor_cost_rate, created_by
  )
  values (
    public.sf_bounded(p_name, 2, 160, 'SF:INVALID_NAME'),
    'org-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
    v_currency,
    public.sf_rate(p_billing_rate, true),
    public.sf_rate(p_labor_rate, false),
    v_uid
  )
  returning id into v_org;

  insert into public.organization_members (organization_id, user_id, role)
  values (v_org, v_uid, 'owner');

  perform public.sf_log(
    v_org, null, null, null,
    'organization.created',
    'Создана организация',
    '{}'::jsonb
  );
  return v_org;
end;
$$;

create or replace function public.update_organization(
  p_org uuid,
  p_name text,
  p_currency text,
  p_billing_rate numeric,
  p_labor_rate numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sf_assert_manager(p_org);
  update public.organizations
  set
    name = public.sf_bounded(p_name, 2, 160, 'SF:INVALID_NAME'),
    default_currency = public.sf_currency(p_currency),
    default_billing_rate = public.sf_rate(p_billing_rate, true),
    default_labor_cost_rate = public.sf_rate(p_labor_rate, false)
  where id = p_org;
end;
$$;

create or replace function public.update_profile(p_full_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'SF:AUTH_REQUIRED';
  end if;
  update public.profiles
  set full_name = public.sf_bounded(p_full_name, 2, 120, 'SF:INVALID_NAME')
  where id = auth.uid();
end;
$$;

create or replace function public.add_organization_member(
  p_org uuid,
  p_email text,
  p_role text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text;
  v_user uuid;
  v_id uuid;
begin
  perform public.sf_assert_manager(p_org);
  if p_role not in ('admin', 'member') then
    raise exception 'SF:INVALID_ROLE';
  end if;
  v_email := public.sf_email(p_email);
  if v_email = '' then
    raise exception 'SF:INVALID_EMAIL';
  end if;
  select id into v_user from public.profiles where email = v_email;
  if v_user is null then
    raise exception 'SF:USER_NOT_FOUND';
  end if;
  insert into public.organization_members (organization_id, user_id, role)
  values (p_org, v_user, p_role::public.member_role)
  on conflict (organization_id, user_id) do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'SF:ALREADY_MEMBER';
  end if;
  return v_id;
end;
$$;

create or replace function public.remove_organization_member(p_org uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.member_role;
begin
  perform public.sf_assert_manager(p_org);
  select role into v_role
  from public.organization_members
  where organization_id = p_org and user_id = p_user;
  if v_role is null then
    raise exception 'SF:NOT_FOUND';
  end if;
  if v_role = 'owner' then
    raise exception 'SF:OWNER_LOCKED';
  end if;
  delete from public.organization_members
  where organization_id = p_org and user_id = p_user;
end;
$$;

-- ---------------------------------------------------------------------------
-- Clients and projects
-- ---------------------------------------------------------------------------

create or replace function public.create_client(
  p_org uuid,
  p_name text,
  p_company text,
  p_email text,
  p_phone text,
  p_notes text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_company text := trim(coalesce(p_company, ''));
  v_phone text := trim(coalesce(p_phone, ''));
  v_notes text := trim(coalesce(p_notes, ''));
begin
  perform public.sf_assert_member(p_org);
  if char_length(v_company) > 160 or char_length(v_phone) > 40 or char_length(v_notes) > 4000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  insert into public.clients (organization_id, name, company, email, phone, notes, is_demo, created_by)
  values (
    p_org,
    public.sf_bounded(p_name, 2, 160, 'SF:INVALID_NAME'),
    v_company,
    public.sf_email(p_email),
    v_phone,
    v_notes,
    false,
    auth.uid()
  )
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.update_client(
  p_client uuid,
  p_name text,
  p_company text,
  p_email text,
  p_phone text,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.clients%rowtype;
  v_company text := trim(coalesce(p_company, ''));
  v_phone text := trim(coalesce(p_phone, ''));
  v_notes text := trim(coalesce(p_notes, ''));
begin
  select * into v from public.clients where id = p_client;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v.organization_id);
  if v.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if char_length(v_company) > 160 or char_length(v_phone) > 40 or char_length(v_notes) > 4000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  update public.clients
  set
    name = public.sf_bounded(p_name, 2, 160, 'SF:INVALID_NAME'),
    company = v_company,
    email = public.sf_email(p_email),
    phone = v_phone,
    notes = v_notes
  where id = p_client;
end;
$$;

create or replace function public.create_project(
  p_org uuid,
  p_client uuid,
  p_name text,
  p_description text,
  p_currency text,
  p_start date,
  p_end date,
  p_billing_rate numeric,
  p_labor_rate numeric,
  p_rounds integer,
  p_status text,
  p_amount_minor bigint
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_client public.clients%rowtype;
  v_project uuid;
  v_description text := trim(coalesce(p_description, ''));
  v_currency text;
begin
  perform public.sf_assert_member(p_org);
  select * into v_client from public.clients where id = p_client and organization_id = p_org;
  if not found then
    raise exception 'SF:CLIENT_NOT_FOUND';
  end if;
  if v_client.is_demo then
    raise exception 'SF:DEMO_MIX';
  end if;
  if p_status not in ('draft', 'active', 'on_hold', 'completed', 'cancelled') then
    raise exception 'SF:INVALID_STATUS';
  end if;
  if p_rounds is null or p_rounds < 0 or p_rounds > 99 then
    raise exception 'SF:INVALID_ROUNDS';
  end if;
  if p_amount_minor is null or p_amount_minor < 0 then
    raise exception 'SF:INVALID_AMOUNT';
  end if;
  if char_length(v_description) > 8000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  if p_start is not null and p_end is not null and p_end < p_start then
    raise exception 'SF:INVALID_DATE';
  end if;
  v_currency := public.sf_currency(p_currency);

  insert into public.projects (
    organization_id, client_id, name, description, status, currency,
    start_date, end_date, billing_rate, labor_cost_rate, included_revision_rounds,
    is_demo, created_by
  )
  values (
    p_org, p_client,
    public.sf_bounded(p_name, 2, 200, 'SF:INVALID_NAME'),
    v_description, p_status::public.project_status, v_currency,
    p_start, p_end, public.sf_rate(p_billing_rate, true), public.sf_rate(p_labor_rate, false),
    p_rounds, false, auth.uid()
  )
  returning id into v_project;

  insert into public.scope_versions (
    organization_id, project_id, version_number, status, contract_amount_minor,
    revision_rounds, currency, created_by
  )
  values (
    p_org, v_project, 1, 'draft', p_amount_minor, p_rounds, v_currency, auth.uid()
  );

  perform public.sf_log(
    p_org, v_project, p_client, null,
    'project.created',
    'Создан проект «' || public.sf_bounded(p_name, 2, 200, 'SF:INVALID_NAME') || '»',
    jsonb_build_object('amount_minor', p_amount_minor, 'currency', v_currency)
  );
  return v_project;
end;
$$;

create or replace function public.update_project(
  p_project uuid,
  p_client uuid,
  p_name text,
  p_description text,
  p_currency text,
  p_start date,
  p_end date,
  p_billing_rate numeric,
  p_labor_rate numeric,
  p_rounds integer,
  p_status text,
  p_show_baseline boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.projects%rowtype;
  v_client public.clients%rowtype;
  v_name text;
  v_description text := trim(coalesce(p_description, ''));
  v_currency text;
  v_billing numeric;
  v_labor numeric;
  v_changes text[] := array[]::text[];
begin
  select * into v from public.projects where id = p_project for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v.organization_id);
  select * into v_client
  from public.clients
  where id = p_client and organization_id = v.organization_id;
  if not found then
    raise exception 'SF:CLIENT_NOT_FOUND';
  end if;
  if v_client.is_demo is distinct from v.is_demo then
    raise exception 'SF:DEMO_MIX';
  end if;
  if v.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if p_status not in ('draft', 'active', 'on_hold', 'completed', 'cancelled') then
    raise exception 'SF:INVALID_STATUS';
  end if;
  if p_rounds is null or p_rounds < 0 or p_rounds > 99 then
    raise exception 'SF:INVALID_ROUNDS';
  end if;
  if v.baseline_locked_at is not null and p_rounds <> v.included_revision_rounds then
    raise exception 'SF:ROUNDS_LOCKED';
  end if;
  if char_length(v_description) > 8000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  if p_start is not null and p_end is not null and p_end < p_start then
    raise exception 'SF:INVALID_DATE';
  end if;
  v_currency := public.sf_currency(p_currency);
  if v.baseline_locked_at is not null and v_currency <> v.currency then
    raise exception 'SF:CURRENCY_LOCKED';
  end if;
  v_name := public.sf_bounded(p_name, 2, 200, 'SF:INVALID_NAME');
  v_billing := public.sf_rate(p_billing_rate, true);
  v_labor := public.sf_rate(p_labor_rate, false);

  if v_name is distinct from v.name then v_changes := array_append(v_changes, 'название'); end if;
  if v_description is distinct from v.description then v_changes := array_append(v_changes, 'описание'); end if;
  if p_client is distinct from v.client_id then v_changes := array_append(v_changes, 'клиент'); end if;
  if v_currency is distinct from v.currency then v_changes := array_append(v_changes, 'валюта'); end if;
  if p_start is distinct from v.start_date or p_end is distinct from v.end_date then
    v_changes := array_append(v_changes, 'даты');
  end if;
  if p_status::public.project_status is distinct from v.status then v_changes := array_append(v_changes, 'статус'); end if;
  if p_show_baseline is distinct from v.show_baseline_to_client then
    v_changes := array_append(v_changes, 'показ исходного объёма клиенту');
  end if;
  if p_rounds is distinct from v.included_revision_rounds then
    v_changes := array_append(v_changes, 'раунды правок');
  end if;

  update public.projects
  set
    client_id = p_client,
    name = v_name,
    description = v_description,
    currency = v_currency,
    start_date = p_start,
    end_date = p_end,
    billing_rate = v_billing,
    labor_cost_rate = v_labor,
    included_revision_rounds = p_rounds,
    status = p_status::public.project_status,
    show_baseline_to_client = coalesce(p_show_baseline, false)
  where id = p_project;

  if v.baseline_locked_at is null and v_currency is distinct from v.currency then
    update public.scope_versions
    set currency = v_currency
    where project_id = p_project and status = 'draft';
    update public.change_request_versions
    set currency = v_currency
    where project_id = p_project and status = 'draft';
  end if;

  if cardinality(v_changes) > 0 then
    perform public.sf_log(
      v.organization_id, v.id, p_client, null,
      'project.updated',
      'Изменён проект: ' || array_to_string(v_changes, ', '),
      '{}'::jsonb
    );
  end if;

  if v_billing is distinct from v.billing_rate or v_labor is distinct from v.labor_cost_rate then
    perform public.sf_log(
      v.organization_id, v.id, p_client, null,
      'budget.rate_changed',
      'Изменена ставка проекта. Новые списания часов используют новую ставку, старые записи сохраняют прежнюю.',
      jsonb_build_object(
        'billing_rate', v_billing,
        'labor_cost_rate', v_labor,
        'previous_billing_rate', v.billing_rate,
        'previous_labor_cost_rate', v.labor_cost_rate
      )
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scope
-- ---------------------------------------------------------------------------

create or replace function public.save_scope_draft(
  p_version uuid,
  p_included text,
  p_excluded text,
  p_rounds integer,
  p_amount_minor bigint,
  p_change_note text,
  p_items jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.scope_versions%rowtype;
  v_project public.projects%rowtype;
  v_included text;
  v_excluded text;
  v_note text;
  v_amount bigint;
  v_item jsonb;
  v_title text;
  v_desc text;
  v_kind text;
  v_ord integer := 0;
begin
  select * into v from public.scope_versions where id = p_version for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v.organization_id);
  if v.status <> 'draft' then
    raise exception 'SF:SCOPE_LOCKED';
  end if;
  select * into v_project from public.projects where id = v.project_id for update;
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if p_rounds is null or p_rounds < 0 or p_rounds > 99 then
    raise exception 'SF:INVALID_ROUNDS';
  end if;
  if p_amount_minor is null or p_amount_minor < 0 then
    raise exception 'SF:INVALID_AMOUNT';
  end if;
  v_included := trim(coalesce(p_included, ''));
  v_excluded := trim(coalesce(p_excluded, ''));
  v_note := trim(coalesce(p_change_note, ''));
  if char_length(v_included) > 8000 or char_length(v_excluded) > 8000 or char_length(v_note) > 2000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  if v_project.baseline_locked_at is not null then
    v_amount := v_project.baseline_amount_minor;
  else
    v_amount := p_amount_minor;
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 80 then
    raise exception 'SF:INVALID_ITEMS';
  end if;

  update public.scope_versions
  set
    included_summary = v_included,
    excluded_summary = v_excluded,
    revision_rounds = p_rounds,
    contract_amount_minor = v_amount,
    change_note = v_note
  where id = v.id;

  if v_project.baseline_locked_at is null then
    update public.projects
    set included_revision_rounds = p_rounds
    where id = v.project_id;
  end if;

  delete from public.scope_items where scope_version_id = v.id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_kind := coalesce(v_item ->> 'kind', '');
    if v_kind not in ('task', 'deliverable') then
      raise exception 'SF:INVALID_ITEMS';
    end if;
    v_title := trim(coalesce(v_item ->> 'title', ''));
    v_desc := trim(coalesce(v_item ->> 'description', ''));
    if char_length(v_title) < 1 or char_length(v_title) > 200 or char_length(v_desc) > 2000 then
      raise exception 'SF:INVALID_ITEMS';
    end if;
    insert into public.scope_items (
      organization_id, project_id, scope_version_id, kind, title, description, sort_order
    )
    values (
      v.organization_id, v.project_id, v.id, v_kind::public.scope_item_kind, v_title, v_desc, v_ord
    );
    v_ord := v_ord + 1;
  end loop;
end;
$$;

create or replace function public.lock_scope_baseline(p_version uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.scope_versions%rowtype;
  v_project public.projects%rowtype;
begin
  select * into v from public.scope_versions where id = p_version for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v.organization_id);
  select * into v_project from public.projects where id = v.project_id for update;
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if v.status <> 'draft' or v.version_number <> 1 then
    raise exception 'SF:NOT_BASELINE';
  end if;
  if v_project.baseline_locked_at is not null then
    raise exception 'SF:BASELINE_EXISTS';
  end if;
  if char_length(trim(v.included_summary)) < 1 or char_length(trim(v.excluded_summary)) < 1 then
    raise exception 'SF:SCOPE_INCOMPLETE';
  end if;
  if not exists (select 1 from public.scope_items where scope_version_id = v.id) then
    raise exception 'SF:SCOPE_INCOMPLETE';
  end if;

  update public.scope_versions
  set status = 'locked', is_baseline = true, locked_at = now(), locked_by = auth.uid()
  where id = v.id;

  update public.projects
  set
    baseline_amount_minor = v.contract_amount_minor,
    baseline_locked_at = now(),
    baseline_scope_version_id = v.id,
    included_revision_rounds = v.revision_rounds
  where id = v.project_id and baseline_locked_at is null;

  if not found then
    raise exception 'SF:BASELINE_LOCKED';
  end if;

  perform public.sf_log(
    v.organization_id, v.project_id, v_project.client_id, null,
    'scope.baseline_locked',
    'Зафиксирован исходный объём, версия 1. Эта версия больше не редактируется.',
    jsonb_build_object('amount_minor', v.contract_amount_minor, 'currency', v.currency)
  );
end;
$$;

create or replace function public.create_scope_amendment(p_project uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.projects%rowtype;
  v_source public.scope_versions%rowtype;
  v_existing uuid;
  v_id uuid;
  v_next integer;
begin
  select * into v_project from public.projects where id = p_project for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v_project.organization_id);
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if v_project.baseline_locked_at is null then
    raise exception 'SF:BASELINE_REQUIRED';
  end if;
  select id into v_existing
  from public.scope_versions
  where project_id = p_project and status = 'draft';
  if v_existing is not null then
    return v_existing;
  end if;

  select * into v_source
  from public.scope_versions
  where project_id = p_project and status = 'locked'
  order by version_number desc
  limit 1;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.scope_versions where project_id = p_project;

  insert into public.scope_versions (
    organization_id, project_id, version_number, status, is_baseline,
    included_summary, excluded_summary, revision_rounds, contract_amount_minor,
    currency, created_by
  )
  values (
    v_project.organization_id, p_project, v_next, 'draft', false,
    v_source.included_summary, v_source.excluded_summary, v_source.revision_rounds,
    v_project.baseline_amount_minor, v_project.currency, auth.uid()
  )
  returning id into v_id;

  insert into public.scope_items (
    organization_id, project_id, scope_version_id, kind, title, description, sort_order
  )
  select organization_id, project_id, v_id, kind, title, description, sort_order
  from public.scope_items
  where scope_version_id = v_source.id;

  return v_id;
end;
$$;

create or replace function public.lock_scope_amendment(p_version uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.scope_versions%rowtype;
  v_project public.projects%rowtype;
begin
  select * into v from public.scope_versions where id = p_version for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v.organization_id);
  select * into v_project from public.projects where id = v.project_id;
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if v.status <> 'draft' or v.version_number = 1 or v_project.baseline_locked_at is null then
    raise exception 'SF:NOT_AMENDMENT';
  end if;
  if char_length(trim(v.change_note)) < 5 then
    raise exception 'SF:AMENDMENT_NOTE';
  end if;
  if char_length(trim(v.included_summary)) < 1 or char_length(trim(v.excluded_summary)) < 1 then
    raise exception 'SF:SCOPE_INCOMPLETE';
  end if;

  update public.scope_versions
  set status = 'locked', locked_at = now(), locked_by = auth.uid()
  where id = v.id;

  perform public.sf_log(
    v.organization_id, v.project_id, v_project.client_id, null,
    'scope.amended',
    'Зафиксировано текстовое изменение объёма, версия ' || v.version_number || '. Исходная цена не изменилась.',
    jsonb_build_object('version', v.version_number, 'note', v.change_note)
  );
end;
$$;
