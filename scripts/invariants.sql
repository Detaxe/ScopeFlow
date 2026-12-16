-- Invariants for ScopeFlow. Runs as a superuser against the local test database.
-- Failures raise an exception so the shell script stops.

create or replace function pg_temp.assert_true(p_ok boolean, p_msg text)
returns void
language plpgsql
as $$
begin
  if not coalesce(p_ok, false) then
    raise exception 'FAIL: %', p_msg;
  end if;
end;
$$;

create temp table ids (key text primary key, val text);

insert into auth.users (id, email, raw_user_meta_data)
values
  (gen_random_uuid(), 'a@example.com', '{"full_name":"Аня Власова"}'::jsonb),
  (gen_random_uuid(), 'b@example.com', '{"full_name":"Борис Ким"}'::jsonb);

insert into ids
select 'user_a', id::text from auth.users where email = 'a@example.com';
insert into ids
select 'user_b', id::text from auth.users where email = 'b@example.com';

select pg_temp.assert_true(
  exists (select 1 from public.profiles where email = 'a@example.com' and full_name = 'Аня Власова'),
  'profile trigger'
);

select set_config('request.jwt.claim.sub', (select val from ids where key = 'user_a'), false);

insert into ids
select 'org_a', public.create_organization('Студия А', 'RUB', 3000, 1500)::text;
insert into ids
select 'client_a', public.create_client(
  (select val::uuid from ids where key = 'org_a'),
  'Живой клиент', 'ООО Ромашка', 'client@example.com', '', ''
)::text;
insert into ids
select 'project_a', public.create_project(
  (select val::uuid from ids where key = 'org_a'),
  (select val::uuid from ids where key = 'client_a'),
  'Сайт ромашки', 'Описание', 'RUB', date '2026-01-01', date '2026-06-01',
  3000, 1500, 2, 'active', 10000000
)::text;
insert into ids
select 'scope_a', id::text from public.scope_versions
where project_id = (select val::uuid from ids where key = 'project_a');

do $$
begin
  perform public.lock_scope_baseline((select val::uuid from ids where key = 'scope_a'));
  raise exception 'FAIL: locked an empty scope';
exception
  when others then
    if sqlerrm <> 'SF:SCOPE_INCOMPLETE' then
      raise exception 'FAIL: unexpected lock error %', sqlerrm;
    end if;
end $$;

select public.save_scope_draft(
  (select val::uuid from ids where key = 'scope_a'),
  'Входит главная и контакты.',
  'Не входит магазин.',
  2,
  10000000,
  '',
  '[{"kind":"deliverable","title":"Главная","description":"Один экран"}]'::jsonb
);

select public.lock_scope_baseline((select val::uuid from ids where key = 'scope_a'));

select pg_temp.assert_true(
  (select baseline_amount_minor = 10000000 and baseline_locked_at is not null
   from public.projects where id = (select val::uuid from ids where key = 'project_a')),
  'baseline stored once'
);

do $$
begin
  perform public.save_scope_draft(
    (select val::uuid from ids where key = 'scope_a'),
    'Другой текст', 'Другой', 1, 1, '', '[]'::jsonb
  );
  raise exception 'FAIL: edited a locked scope';
exception
  when others then
    if sqlerrm <> 'SF:SCOPE_LOCKED' then
      raise exception 'FAIL: unexpected scope edit error %', sqlerrm;
    end if;
end $$;

do $$
begin
  update public.projects
  set baseline_amount_minor = 1
  where id = (select val::uuid from ids where key = 'project_a');
  raise exception 'FAIL: baseline amount changed';
exception
  when others then
    if sqlerrm <> 'SF:BASELINE_LOCKED' then
      raise exception 'FAIL: unexpected baseline error %', sqlerrm;
    end if;
end $$;

do $$
begin
  update public.scope_items
  set title = 'Подмена'
  where scope_version_id = (select val::uuid from ids where key = 'scope_a');
  raise exception 'FAIL: item edited';
exception
  when others then
    if sqlerrm <> 'SF:SCOPE_LOCKED' then
      raise exception 'FAIL: unexpected item error %', sqlerrm;
    end if;
end $$;

insert into ids
select 'cr_a', public.create_change_request(
  (select val::uuid from ids where key = 'project_a'),
  'Дополнительный блок',
  'Блок отзывов, которого не было в исходном объёме.',
  'client', '', 'feature', 8, 2400000, 0, 3, 'Три дня.', 'Комментарий для клиента', 'Внутренняя пометка', false
)::text;

insert into ids
select 'ver_a', current_version_id::text from public.change_requests
where id = (select val::uuid from ids where key = 'cr_a');

insert into ids
select 'token_a', public.send_change_request((select val::uuid from ids where key = 'ver_a'), 14);

select public.update_project(
  (select val::uuid from ids where key = 'project_a'),
  (select val::uuid from ids where key = 'client_a'),
  'Сайт ромашки', 'Описание', 'RUB', date '2026-01-01', date '2026-06-01',
  3000, 1500, 2, 'active', true
);

do $$
begin
  perform public.update_change_request_draft(
    (select val::uuid from ids where key = 'ver_a'),
    'Другая цена', 'Текст', 'client', '', 'feature', 8, 999, 0, 3, '', '', '', false
  );
  raise exception 'FAIL: edited a sent version';
exception
  when others then
    if sqlerrm not in ('SF:NOT_DRAFT', 'SF:VERSION_LOCKED') then
      raise exception 'FAIL: unexpected version edit error %', sqlerrm;
    end if;
end $$;

select pg_temp.assert_true(
  (select public.preview_approval((select val from ids where key = 'token_a')) ->> 'state') = 'open',
  'preview open'
);
select pg_temp.assert_true(
  position('Внутренняя пометка' in public.preview_approval((select val from ids where key = 'token_a'))::text) = 0,
  'internal note hidden'
);
select pg_temp.assert_true(
  position('Комментарий для клиента' in public.preview_approval((select val from ids where key = 'token_a'))::text) > 0,
  'client comment visible'
);
select pg_temp.assert_true(
  (public.preview_approval((select val from ids where key = 'token_a')) -> 'baseline' ->> 'included_summary')
    like 'Входит%',
  'baseline shown when enabled'
);

select set_config('request.jwt.claim.sub', '', false);
select pg_temp.assert_true(
  (public.decide_approval(
    (select val from ids where key = 'token_a'),
    'Мария Ромашкина', 'maria@example.com', 'approved', 'Берём блок.'
  ) ->> 'fresh')::boolean,
  'first decision'
);
select pg_temp.assert_true(
  not (public.decide_approval(
    (select val from ids where key = 'token_a'),
    'Кто-то другой', 'other@example.com', 'declined', 'Нет'
  ) ->> 'fresh')::boolean,
  'replay does not change the decision'
);
select pg_temp.assert_true(
  (select status = 'approved' from public.change_requests
   where id = (select val::uuid from ids where key = 'cr_a')),
  'request approved once'
);
select pg_temp.assert_true(
  (select client_name = 'Мария Ромашкина' and decision = 'approved'
   from public.approvals where change_request_id = (select val::uuid from ids where key = 'cr_a')),
  'approval record kept'
);

select set_config('request.jwt.claim.sub', (select val from ids where key = 'user_a'), false);

insert into ids
select 'cr_free', public.create_change_request(
  (select val::uuid from ids where key = 'project_a'),
  'Лишний раунд', 'Сделали без счёта.', 'studio', '', 'revision_overage',
  3, 0, 900000, 0, '', '', '', true
)::text;
select public.record_complimentary(
  (select current_version_id from public.change_requests
   where id = (select val::uuid from ids where key = 'cr_free'))
);
select pg_temp.assert_true(
  (select status = 'approved' and is_complimentary
   from public.change_requests where id = (select val::uuid from ids where key = 'cr_free')),
  'complimentary recorded'
);
select pg_temp.assert_true(
  not exists (
    select 1 from public.approvals
    where change_request_id = (select val::uuid from ids where key = 'cr_free')
  ),
  'complimentary has no client approval'
);

insert into ids
select 'time_a', public.create_time_entry(
  (select val::uuid from ids where key = 'project_a'),
  null, 5, date '2026-12-01', 'Сборка', false
)::text;
select pg_temp.assert_true(
  (select billing_rate_snapshot = 3000 and labor_cost_rate_snapshot = 1500
   from public.time_entries where id = (select val::uuid from ids where key = 'time_a')),
  'rates snapshotted'
);

-- Isolation.
select set_config('request.jwt.claim.sub', (select val from ids where key = 'user_b'), false);
insert into ids
select 'org_b', public.create_organization('Студия Б', 'RUB', 2000, null)::text;

do $$
declare
  n integer;
  v_project uuid := (select val::uuid from ids where key = 'project_a');
  v_org uuid := (select val::uuid from ids where key = 'org_a');
  v_user uuid := (select val::uuid from ids where key = 'user_b');
begin
  perform set_config('request.jwt.claim.sub', v_user::text, true);
  set local role authenticated;
  select count(*) into n from public.projects where id = v_project;
  if n <> 0 then
    raise exception 'FAIL: other org project visible';
  end if;
  select count(*) into n from public.organizations where id = v_org;
  if n <> 0 then
    raise exception 'FAIL: other org hidden failed';
  end if;
  reset role;
end $$;

do $$
begin
  perform public.create_project(
    (select val::uuid from ids where key = 'org_a'),
    (select val::uuid from ids where key = 'client_a'),
    'Чужой проект', '', 'RUB', null, null, 2000, null, 0, 'draft', 100
  );
  raise exception 'FAIL: cross-org project created';
exception
  when others then
    if sqlerrm <> 'SF:FORBIDDEN' then
      raise exception 'FAIL: unexpected cross-org error %', sqlerrm;
    end if;
end $$;

set role anon;
do $$
begin
  perform count(*) from public.projects;
  raise exception 'FAIL: anon read projects';
exception
  when insufficient_privilege then
    null;
end $$;
reset role;

select pg_temp.assert_true(
  (public.preview_approval(repeat('ab', 32)) ->> 'state') = 'invalid',
  'bad token is invalid'
);

select set_config('request.jwt.claim.sub', (select val from ids where key = 'user_a'), false);
select public.seed_demo_workspace((select val::uuid from ids where key = 'org_a'));

select pg_temp.assert_true(
  (select count(*) = 3 from public.projects
   where organization_id = (select val::uuid from ids where key = 'org_a') and is_demo),
  'three demo projects'
);
select pg_temp.assert_true(
  position('СКРЫТАЯ-ЗАМЕТКА' in (
    public.preview_approval((
      select token from public.approval_links l
      join public.change_requests cr on cr.id = l.change_request_id
      where cr.title = 'Личный кабинет и бонусы'
    ))
  )::text) = 0,
  'demo internal note hidden'
);
select pg_temp.assert_true(
  (public.preview_approval((
    select token from public.approval_links l
    join public.change_requests cr on cr.id = l.change_request_id
    where cr.title = 'Серия иллюстраций для курса'
  )) -> 'baseline') = 'null'::jsonb,
  'baseline hidden when the studio turned it off'
);

do $$
begin
  perform public.create_project(
    (select val::uuid from ids where key = 'org_a'),
    (select id from public.clients where email = 'anna.sorokina@example.com'),
    'Смешение', '', 'RUB', null, null, 3000, null, 0, 'draft', 100
  );
  raise exception 'FAIL: demo client attached to a real project';
exception
  when others then
    if sqlerrm <> 'SF:DEMO_MIX' then
      raise exception 'FAIL: unexpected demo mix error %', sqlerrm;
    end if;
end $$;

select public.clear_demo_workspace((select val::uuid from ids where key = 'org_a'));
select pg_temp.assert_true(
  not exists (
    select 1 from public.projects
    where organization_id = (select val::uuid from ids where key = 'org_a') and is_demo
  ),
  'demo cleared'
);
select pg_temp.assert_true(
  exists (
    select 1 from public.clients
    where id = (select val::uuid from ids where key = 'client_a')
  ),
  'real client kept'
);

-- Amendment cannot rewrite the baseline price.
insert into ids
select 'amend', public.create_scope_amendment((select val::uuid from ids where key = 'project_a'))::text;
select public.save_scope_draft(
  (select val::uuid from ids where key = 'amend'),
  'Входит главная, контакты и уточнённый список.',
  'Не входит магазин.',
  2,
  1,
  'Уточнили формулировку списка, цену не меняли.',
  '[{"kind":"deliverable","title":"Главная","description":""}]'::jsonb
);
select pg_temp.assert_true(
  (select contract_amount_minor = 10000000 from public.scope_versions
   where id = (select val::uuid from ids where key = 'amend')),
  'amendment keeps the baseline price'
);
select public.lock_scope_amendment((select val::uuid from ids where key = 'amend'));
select pg_temp.assert_true(
  (select baseline_amount_minor = 10000000 from public.projects
   where id = (select val::uuid from ids where key = 'project_a')),
  'locked amendment does not move the baseline'
);
