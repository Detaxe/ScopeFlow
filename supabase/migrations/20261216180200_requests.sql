-- Change requests, time, client decisions, demo data, and grants.

create or replace function public.sf_require_open_project(p_project uuid)
returns public.projects
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.projects%rowtype;
begin
  select * into v from public.projects where id = p_project;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v.organization_id);
  if v.status in ('completed', 'cancelled') then
    raise exception 'SF:PROJECT_CLOSED';
  end if;
  return v;
end;
$$;

create or replace function public.create_change_request(
  p_project uuid,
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
  p_complimentary boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.projects%rowtype;
  v_client_name text;
  v_fields public.cr_field_set;
  v_cr uuid;
  v_version uuid;
begin
  v_project := public.sf_require_open_project(p_project);
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  select name into v_client_name from public.clients where id = v_project.client_id;
  v_fields := public.sf_cr_fields(
    p_title, p_description, p_initiator, p_initiator_name, p_category,
    p_hours, p_amount, p_waived, p_days, p_schedule_note, p_client_comment,
    p_internal_note, p_complimentary,
    case when p_initiator = 'client' then v_client_name else public.sf_actor_name() end
  );

  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name,
    category, is_complimentary, is_demo, created_by
  )
  values (
    v_project.organization_id, v_project.id, v_fields.title, 'draft',
    v_fields.initiator, v_fields.initiator_name, v_fields.category,
    v_fields.is_complimentary, v_project.is_demo, auth.uid()
  )
  returning id into v_cr;

  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status,
    title, description, additional_hours, amount_minor, waived_amount_minor,
    currency, schedule_impact_days, schedule_impact_note, client_comment,
    internal_note, is_complimentary, created_by
  )
  values (
    v_project.organization_id, v_project.id, v_cr, 1, 'draft',
    v_fields.title, v_fields.description, v_fields.hours, v_fields.amount_minor,
    v_fields.waived_amount_minor, v_project.currency, v_fields.days,
    v_fields.schedule_note, v_fields.client_comment, v_fields.internal_note,
    v_fields.is_complimentary, auth.uid()
  )
  returning id into v_version;

  update public.change_requests set current_version_id = v_version where id = v_cr;

  perform public.sf_log(
    v_project.organization_id, v_project.id, v_project.client_id, v_cr,
    'change_request.created',
    'Создан черновик запроса «' || v_fields.title || '»',
    jsonb_build_object('version', 1)
  );
  return v_cr;
end;
$$;

create or replace function public.update_change_request_draft(
  p_version uuid,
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
  p_complimentary boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.change_request_versions%rowtype;
  v_cr public.change_requests%rowtype;
  v_project public.projects%rowtype;
  v_client_name text;
  v_fields public.cr_field_set;
begin
  select * into v from public.change_request_versions where id = p_version for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  select * into v_cr from public.change_requests where id = v.change_request_id for update;
  perform public.sf_assert_member(v.organization_id);
  if v.status <> 'draft' or v_cr.status <> 'draft' or v_cr.current_version_id is distinct from v.id then
    raise exception 'SF:NOT_DRAFT';
  end if;
  select * into v_project from public.projects where id = v.project_id;
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  select name into v_client_name from public.clients where id = v_project.client_id;
  v_fields := public.sf_cr_fields(
    p_title, p_description, p_initiator, p_initiator_name, p_category,
    p_hours, p_amount, p_waived, p_days, p_schedule_note, p_client_comment,
    p_internal_note, p_complimentary,
    case when p_initiator = 'client' then v_client_name else public.sf_actor_name() end
  );

  update public.change_request_versions
  set
    title = v_fields.title,
    description = v_fields.description,
    additional_hours = v_fields.hours,
    amount_minor = v_fields.amount_minor,
    waived_amount_minor = v_fields.waived_amount_minor,
    schedule_impact_days = v_fields.days,
    schedule_impact_note = v_fields.schedule_note,
    client_comment = v_fields.client_comment,
    internal_note = v_fields.internal_note,
    is_complimentary = v_fields.is_complimentary
  where id = v.id;

  update public.change_requests
  set
    title = v_fields.title,
    initiator = v_fields.initiator,
    initiator_name = v_fields.initiator_name,
    category = v_fields.category,
    is_complimentary = v_fields.is_complimentary
  where id = v_cr.id;
end;
$$;

create or replace function public.send_change_request(p_version uuid, p_days integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.change_request_versions%rowtype;
  v_cr public.change_requests%rowtype;
  v_project public.projects%rowtype;
  v_token text;
begin
  select * into v from public.change_request_versions where id = p_version for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  select * into v_cr from public.change_requests where id = v.change_request_id for update;
  select * into v_project from public.projects where id = v.project_id for update;
  perform public.sf_assert_member(v.organization_id);
  if v_project.status in ('completed', 'cancelled') then
    raise exception 'SF:PROJECT_CLOSED';
  end if;
  if v_project.baseline_locked_at is null then
    raise exception 'SF:BASELINE_REQUIRED';
  end if;
  if v.status <> 'draft' or v_cr.status <> 'draft' or v_cr.current_version_id is distinct from v.id then
    raise exception 'SF:NOT_DRAFT';
  end if;
  if char_length(trim(v.title)) < 2 or char_length(trim(v.description)) < 2 then
    raise exception 'SF:REQUEST_INCOMPLETE';
  end if;
  if v.is_complimentary and v.waived_amount_minor <= 0 then
    raise exception 'SF:WAIVED_REQUIRED';
  end if;
  if p_days is null or p_days < 1 or p_days > 90 then
    raise exception 'SF:INVALID_EXPIRY';
  end if;

  v_token := encode(gen_random_bytes(32), 'hex');

  update public.change_request_versions
  set status = 'sent', locked_at = now()
  where id = v.id;

  update public.change_requests
  set status = 'pending_approval', title = v.title, is_complimentary = v.is_complimentary
  where id = v_cr.id;

  insert into public.approval_links (
    organization_id, project_id, change_request_id, change_request_version_id,
    token, expires_at, created_by
  )
  values (
    v.organization_id, v.project_id, v_cr.id, v.id,
    v_token, now() + make_interval(days => p_days), auth.uid()
  );

  perform public.sf_log(
    v.organization_id, v.project_id, v_project.client_id, v_cr.id,
    'change_request.sent',
    'Версия ' || v.version_number || ' отправлена клиенту. Условия этой версии зафиксированы.',
    jsonb_build_object(
      'version', v.version_number,
      'amount_minor', v.amount_minor,
      'expires_days', p_days
    )
  );
  return v_token;
end;
$$;

create or replace function public.sf_replace_with_draft(p_cr uuid, p_expected text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cr public.change_requests%rowtype;
  v public.change_request_versions%rowtype;
  v_new uuid;
begin
  select * into v_cr from public.change_requests where id = p_cr for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v_cr.organization_id);
  if p_expected = 'pending_approval' and v_cr.status <> 'pending_approval' then
    raise exception 'SF:NOT_PENDING';
  end if;
  if p_expected = 'decided' and v_cr.status not in ('approved', 'declined') then
    raise exception 'SF:NOT_REVISABLE';
  end if;
  select * into v from public.change_request_versions where id = v_cr.current_version_id for update;
  if v.status = 'draft' then
    raise exception 'SF:NOT_DRAFT';
  end if;

  update public.approval_links
  set revoked_at = now()
  where change_request_id = v_cr.id
    and revoked_at is null
    and consumed_at is null;

  update public.change_request_versions
  set status = 'superseded'
  where id = v.id;

  v_new := public.sf_clone_draft(v.id);

  update public.change_requests
  set status = 'draft', current_version_id = v_new, title = v.title
  where id = v_cr.id;

  return v_new;
end;
$$;

create or replace function public.withdraw_change_request(p_cr uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cr public.change_requests%rowtype;
  v_project public.projects%rowtype;
  v_new uuid;
begin
  select * into v_cr from public.change_requests where id = p_cr;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  if v_cr.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  v_new := public.sf_replace_with_draft(p_cr, 'pending_approval');
  select * into v_project from public.projects where id = v_cr.project_id;
  perform public.sf_log(
    v_cr.organization_id, v_cr.project_id, v_project.client_id, v_cr.id,
    'change_request.withdrawn',
    'Ссылка отозвана до решения клиента. Для новых условий нужна новая отправка.',
    jsonb_build_object('version_id', v_new)
  );
end;
$$;

create or replace function public.revise_change_request(p_cr uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cr public.change_requests%rowtype;
  v_project public.projects%rowtype;
  v_new uuid;
begin
  select * into v_cr from public.change_requests where id = p_cr;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  if v_cr.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  v_new := public.sf_replace_with_draft(p_cr, 'decided');
  select * into v_project from public.projects where id = v_cr.project_id;
  perform public.sf_log(
    v_cr.organization_id, v_cr.project_id, v_project.client_id, v_cr.id,
    'change_request.revised',
    'Начата новая версия условий. Предыдущее решение остаётся в истории и не действует для новых условий, пока клиент не ответит снова.',
    jsonb_build_object('version_id', v_new)
  );
  return v_new;
end;
$$;

create or replace function public.cancel_change_request(p_cr uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cr public.change_requests%rowtype;
  v public.change_request_versions%rowtype;
  v_project public.projects%rowtype;
begin
  select * into v_cr from public.change_requests where id = p_cr for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v_cr.organization_id);
  if v_cr.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if v_cr.status in ('completed', 'cancelled') then
    raise exception 'SF:REQUEST_TERMINAL';
  end if;
  select * into v from public.change_request_versions where id = v_cr.current_version_id for update;
  update public.approval_links
  set revoked_at = now()
  where change_request_id = v_cr.id and revoked_at is null and consumed_at is null;
  if v.status = 'sent' then
    update public.change_request_versions set status = 'superseded' where id = v.id;
  end if;
  update public.change_requests set status = 'cancelled' where id = v_cr.id;
  select * into v_project from public.projects where id = v_cr.project_id;
  perform public.sf_log(
    v_cr.organization_id, v_cr.project_id, v_project.client_id, v_cr.id,
    'change_request.cancelled',
    'Запрос отменён. Если по нему уже была согласованная сумма, она больше не входит в выручку.',
    '{}'::jsonb
  );
end;
$$;

create or replace function public.complete_change_request(p_cr uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cr public.change_requests%rowtype;
  v_project public.projects%rowtype;
begin
  select * into v_cr from public.change_requests where id = p_cr for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v_cr.organization_id);
  if v_cr.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if v_cr.status <> 'approved' then
    raise exception 'SF:NOT_APPROVED';
  end if;
  update public.change_requests set status = 'completed' where id = v_cr.id;
  select * into v_project from public.projects where id = v_cr.project_id;
  perform public.sf_log(
    v_cr.organization_id, v_cr.project_id, v_project.client_id, v_cr.id,
    'change_request.completed',
    'Дополнительная работа отмечена как сделанная.',
    '{}'::jsonb
  );
end;
$$;

create or replace function public.record_complimentary(p_version uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.change_request_versions%rowtype;
  v_cr public.change_requests%rowtype;
  v_project public.projects%rowtype;
begin
  select * into v from public.change_request_versions where id = p_version for update;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  select * into v_cr from public.change_requests where id = v.change_request_id for update;
  select * into v_project from public.projects where id = v.project_id for update;
  perform public.sf_assert_member(v.organization_id);
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if v_project.baseline_locked_at is null then
    raise exception 'SF:BASELINE_REQUIRED';
  end if;
  if v_project.status in ('completed', 'cancelled') then
    raise exception 'SF:PROJECT_CLOSED';
  end if;
  if v.status <> 'draft' or v_cr.status <> 'draft' or v_cr.current_version_id is distinct from v.id then
    raise exception 'SF:NOT_DRAFT';
  end if;
  if not v.is_complimentary or v.amount_minor <> 0 or v.waived_amount_minor <= 0 then
    raise exception 'SF:WAIVED_REQUIRED';
  end if;
  if char_length(trim(v.title)) < 2 or char_length(trim(v.description)) < 2 then
    raise exception 'SF:REQUEST_INCOMPLETE';
  end if;

  update public.change_request_versions
  set status = 'approved', locked_at = now()
  where id = v.id;

  update public.change_requests
  set status = 'approved', is_complimentary = true, title = v.title
  where id = v_cr.id;

  perform public.sf_log(
    v.organization_id, v.project_id, v_project.client_id, v_cr.id,
    'change_request.complimentary_recorded',
    'Зафиксирована бесплатная дополнительная работа без отправки клиенту. Невыставленная сумма не входит в выручку.',
    jsonb_build_object('waived_amount_minor', v.waived_amount_minor, 'hours', v.additional_hours)
  );
end;
$$;

create or replace function public.revoke_approval_link(p_link uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.approval_links%rowtype;
begin
  select * into v from public.approval_links where id = p_link;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.withdraw_change_request(v.change_request_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Time
-- ---------------------------------------------------------------------------

create or replace function public.create_time_entry(
  p_project uuid,
  p_change_request uuid,
  p_hours numeric,
  p_work_date date,
  p_description text,
  p_complimentary boolean
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project public.projects%rowtype;
  v_cr public.change_requests%rowtype;
  v_hours numeric;
  v_desc text := trim(coalesce(p_description, ''));
  v_id uuid;
begin
  select * into v_project from public.projects where id = p_project;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v_project.organization_id);
  if v_project.status = 'cancelled' then
    raise exception 'SF:PROJECT_CLOSED';
  end if;
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  if p_hours is null or p_hours <= 0 or p_hours > 1000 then
    raise exception 'SF:INVALID_HOURS';
  end if;
  v_hours := round(p_hours, 2);
  if p_work_date is null
     or p_work_date < date '2000-01-01'
     or p_work_date > ((now() at time zone 'Europe/Moscow')::date + 1) then
    raise exception 'SF:INVALID_DATE';
  end if;
  if char_length(v_desc) > 2000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;
  if p_change_request is not null then
    select * into v_cr from public.change_requests where id = p_change_request and project_id = p_project;
    if not found then
      raise exception 'SF:NOT_FOUND';
    end if;
  end if;

  insert into public.time_entries (
    organization_id, project_id, change_request_id, hours, work_date, description,
    is_complimentary, billing_rate_snapshot, labor_cost_rate_snapshot, created_by
  )
  values (
    v_project.organization_id, v_project.id, p_change_request, v_hours, p_work_date, v_desc,
    coalesce(p_complimentary, false), v_project.billing_rate, v_project.labor_cost_rate, auth.uid()
  )
  returning id into v_id;

  perform public.sf_log(
    v_project.organization_id, v_project.id, v_project.client_id, p_change_request,
    'time.logged',
    'Списано ' || trim(to_char(v_hours, 'FM999990.00')) || ' ч за ' || to_char(p_work_date, 'DD.MM.YYYY') || '.',
    jsonb_build_object(
      'hours', v_hours,
      'complimentary', coalesce(p_complimentary, false),
      'billing_rate', v_project.billing_rate,
      'labor_cost_rate', v_project.labor_cost_rate
    )
  );
  return v_id;
end;
$$;

create or replace function public.delete_time_entry(p_entry uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.time_entries%rowtype;
  v_project public.projects%rowtype;
begin
  select * into v from public.time_entries where id = p_entry;
  if not found then
    raise exception 'SF:NOT_FOUND';
  end if;
  perform public.sf_assert_member(v.organization_id);
  select * into v_project from public.projects where id = v.project_id;
  if v_project.is_demo then
    raise exception 'SF:DEMO_LOCKED';
  end if;
  delete from public.time_entries where id = p_entry;
  perform public.sf_log(
    v.organization_id, v.project_id, v_project.client_id, v.change_request_id,
    'time.deleted',
    'Удалена запись времени: ' || trim(to_char(v.hours, 'FM999990.00')) || ' ч за ' || to_char(v.work_date, 'DD.MM.YYYY') || '.',
    jsonb_build_object('hours', v.hours, 'work_date', v.work_date)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Public approval portal
-- ---------------------------------------------------------------------------

create or replace function public.sf_portal_request(p_version public.change_request_versions)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'title', p_version.title,
    'description', p_version.description,
    'amount_minor', p_version.amount_minor,
    'waived_amount_minor', p_version.waived_amount_minor,
    'currency', p_version.currency,
    'additional_hours', (p_version.additional_hours)::float8,
    'schedule_impact_days', p_version.schedule_impact_days,
    'schedule_impact_note', p_version.schedule_impact_note,
    'client_comment', p_version.client_comment,
    'is_complimentary', p_version.is_complimentary,
    'version_number', p_version.version_number
  );
$$;

create or replace function public.preview_approval(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.approval_links%rowtype;
  v_ver public.change_request_versions%rowtype;
  v_project public.projects%rowtype;
  v_org public.organizations%rowtype;
  v_approval public.approvals%rowtype;
  v_base public.scope_versions%rowtype;
  v_items jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('state', 'invalid');
  end if;
  select * into v_link from public.approval_links where token = p_token;
  if not found then
    return jsonb_build_object('state', 'invalid');
  end if;
  select * into v_ver from public.change_request_versions where id = v_link.change_request_version_id;
  select * into v_project from public.projects where id = v_link.project_id;
  select * into v_org from public.organizations where id = v_link.organization_id;
  select * into v_approval from public.approvals where change_request_version_id = v_ver.id;

  if v_approval.id is not null then
    return jsonb_build_object(
      'state', 'decided',
      'fresh', false,
      'decision', v_approval.decision,
      'decided_at', v_approval.decided_at,
      'client_name', v_approval.client_name,
      'organization_name', v_org.name,
      'project_name', v_project.name,
      'request', public.sf_portal_request(v_ver)
    );
  end if;
  if v_link.revoked_at is not null then
    return jsonb_build_object(
      'state', 'revoked',
      'organization_name', v_org.name,
      'project_name', v_project.name
    );
  end if;
  if v_link.expires_at <= now() then
    return jsonb_build_object(
      'state', 'expired',
      'organization_name', v_org.name,
      'project_name', v_project.name
    );
  end if;

  v_items := '[]'::jsonb;
  if v_project.show_baseline_to_client then
    select * into v_base
    from public.scope_versions
    where project_id = v_project.id and is_baseline
    limit 1;
    if v_base.id is not null then
      select coalesce(jsonb_agg(
        jsonb_build_object('kind', kind, 'title', title, 'description', description)
        order by sort_order
      ), '[]'::jsonb)
      into v_items
      from public.scope_items
      where scope_version_id = v_base.id;
    end if;
  end if;

  return jsonb_build_object(
    'state', 'open',
    'organization_name', v_org.name,
    'project_name', v_project.name,
    'expires_at', v_link.expires_at,
    'request', public.sf_portal_request(v_ver),
    'baseline', case
      when v_project.show_baseline_to_client and v_base.id is not null then jsonb_build_object(
        'included_summary', v_base.included_summary,
        'excluded_summary', v_base.excluded_summary,
        'revision_rounds', v_base.revision_rounds,
        'contract_amount_minor', v_base.contract_amount_minor,
        'currency', v_base.currency,
        'items', v_items
      )
      else null
    end
  );
end;
$$;

create or replace function public.touch_approval_view(p_token text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.approval_links%rowtype;
  v_ver public.change_request_versions%rowtype;
  v_project public.projects%rowtype;
  v_count integer;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return;
  end if;
  select * into v_link from public.approval_links where token = p_token for update;
  if not found or v_link.consumed_at is not null or v_link.revoked_at is not null or v_link.expires_at <= now() then
    return;
  end if;
  if exists (select 1 from public.approvals where change_request_version_id = v_link.change_request_version_id) then
    return;
  end if;

  update public.approval_links
  set view_count = view_count + 1, last_viewed_at = now()
  where id = v_link.id
    and (last_viewed_at is null or last_viewed_at < now() - interval '15 seconds')
  returning view_count into v_count;

  if v_count = 1 then
    select * into v_ver from public.change_request_versions where id = v_link.change_request_version_id;
    select * into v_project from public.projects where id = v_link.project_id;
    perform public.sf_log(
      v_link.organization_id, v_link.project_id, v_project.client_id, v_link.change_request_id,
      'approval.viewed',
      'Клиент открыл ссылку на версию ' || v_ver.version_number || '.',
      jsonb_build_object('version', v_ver.version_number),
      'client',
      'Клиент'
    );
  end if;
end;
$$;

create or replace function public.decide_approval(
  p_token text,
  p_name text,
  p_email text,
  p_decision text,
  p_comment text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.approval_links%rowtype;
  v_cr public.change_requests%rowtype;
  v_ver public.change_request_versions%rowtype;
  v_project public.projects%rowtype;
  v_org public.organizations%rowtype;
  v_approval public.approvals%rowtype;
  v_name text;
  v_email text;
  v_comment text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('state', 'invalid');
  end if;
  if p_decision not in ('approved', 'declined') then
    raise exception 'SF:INVALID_DECISION';
  end if;

  select * into v_link from public.approval_links where token = p_token;
  if not found then
    return jsonb_build_object('state', 'invalid');
  end if;

  select * into v_cr from public.change_requests where id = v_link.change_request_id for update;
  select * into v_ver from public.change_request_versions where id = v_link.change_request_version_id for update;
  select * into v_link from public.approval_links where id = v_link.id for update;
  select * into v_project from public.projects where id = v_link.project_id;
  select * into v_org from public.organizations where id = v_link.organization_id;
  select * into v_approval from public.approvals where change_request_version_id = v_ver.id;

  if v_approval.id is not null then
    return jsonb_build_object(
      'state', 'decided',
      'fresh', false,
      'decision', v_approval.decision,
      'decided_at', v_approval.decided_at,
      'client_name', v_approval.client_name,
      'organization_name', v_org.name,
      'project_name', v_project.name,
      'request', public.sf_portal_request(v_ver)
    );
  end if;
  if v_link.revoked_at is not null then
    return jsonb_build_object('state', 'revoked', 'organization_name', v_org.name, 'project_name', v_project.name);
  end if;
  if v_link.expires_at <= now() then
    return jsonb_build_object('state', 'expired', 'organization_name', v_org.name, 'project_name', v_project.name);
  end if;
  if v_cr.status <> 'pending_approval' or v_ver.status <> 'sent' or v_cr.current_version_id is distinct from v_ver.id then
    return jsonb_build_object('state', 'revoked', 'organization_name', v_org.name, 'project_name', v_project.name);
  end if;

  v_name := public.sf_bounded(p_name, 2, 120, 'SF:INVALID_NAME');
  v_email := public.sf_email(p_email);
  v_comment := trim(coalesce(p_comment, ''));
  if char_length(v_comment) > 2000 then
    raise exception 'SF:TEXT_TOO_LONG';
  end if;

  insert into public.approvals (
    organization_id, project_id, change_request_id, change_request_version_id,
    approval_link_id, decision, client_name, client_email, comment
  )
  values (
    v_link.organization_id, v_link.project_id, v_cr.id, v_ver.id,
    v_link.id, p_decision::public.approval_decision, v_name, v_email, v_comment
  )
  returning * into v_approval;

  update public.change_request_versions
  set status = p_decision::public.cr_version_status
  where id = v_ver.id;

  update public.change_requests
  set status = p_decision::public.cr_status
  where id = v_cr.id;

  update public.approval_links set consumed_at = v_approval.decided_at where id = v_link.id;

  perform public.sf_log(
    v_link.organization_id, v_link.project_id, v_project.client_id, v_cr.id,
    case when p_decision = 'approved' then 'approval.approved' else 'approval.declined' end,
    case
      when p_decision = 'approved' then 'Клиент согласовал версию ' || v_ver.version_number || '.'
      else 'Клиент отклонил версию ' || v_ver.version_number || '.'
    end,
    jsonb_build_object('version', v_ver.version_number, 'client_name', v_name),
    'client',
    v_name
  );

  return jsonb_build_object(
    'state', 'decided',
    'fresh', true,
    'decision', v_approval.decision,
    'decided_at', v_approval.decided_at,
    'client_name', v_approval.client_name,
    'organization_name', v_org.name,
    'project_name', v_project.name,
    'request', public.sf_portal_request(v_ver)
  );
end;
$$;
