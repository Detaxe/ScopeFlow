-- Demo workspace and explicit grants. The anon key can only preview, record a view, and decide.

create or replace function public.seed_demo_workspace(p_org uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_c1 uuid; v_c2 uuid; v_c3 uuid;
  v_p1 uuid; v_p2 uuid; v_p3 uuid;
  v_s1 uuid; v_s2 uuid; v_s3 uuid;
  v_cr uuid; v_ver uuid; v_link uuid;
  v_token_shop text; v_token_course text;
  v_uid uuid := auth.uid();
begin
  perform public.sf_assert_manager(p_org);
  if exists (select 1 from public.clients where organization_id = p_org and is_demo) then
    raise exception 'SF:DEMO_EXISTS';
  end if;

  insert into public.clients (organization_id, name, company, email, phone, notes, is_demo, created_by)
  values
    (p_org, 'Анна Сорокина', 'ИП Сорокина', 'anna.sorokina@example.com', '+7 900 000-00-11', 'Демонстрационный контакт магазина.', true, v_uid),
    (p_org, 'Павел Лесницкий', 'ООО «Бюро Лес»', 'pavel.lesnitskiy@example.com', '+7 900 000-00-22', 'Демонстрационный контакт бюро.', true, v_uid),
    (p_org, 'Марина Ким', 'Глина и круг', 'marina.kim@example.com', '+7 900 000-00-33', 'Демонстрационный контакт курса.', true, v_uid);
  select id into v_c1 from public.clients where organization_id = p_org and email = 'anna.sorokina@example.com';
  select id into v_c2 from public.clients where organization_id = p_org and email = 'pavel.lesnitskiy@example.com';
  select id into v_c3 from public.clients where organization_id = p_org and email = 'marina.kim@example.com';

  insert into public.projects (
    organization_id, client_id, name, description, status, currency, start_date, end_date,
    billing_rate, labor_cost_rate, included_revision_rounds, show_baseline_to_client,
    is_demo, created_by, created_at
  )
  values
    (p_org, v_c1, 'Интернет-магазин «Северная полка»',
     'Фиксированная стоимость на запуск витрины: каталог, корзина и один способ оплаты.',
     'active', 'RUB', date '2026-09-01', date '2026-12-20', 3500, 1800, 2, true, true, v_uid, now() - interval '40 days'),
    (p_org, v_c2, 'Корпоративный сайт бюро «Лес»',
     'Шесть страниц, адаптив и простая лента новостей. Копирайтинг не входит.',
     'active', 'RUB', date '2026-10-01', date '2027-01-15', 3000, 1700, 2, false, true, v_uid, now() - interval '30 days'),
    (p_org, v_c3, 'Лендинг курса керамики',
     'Один экран курса: программа, преподаватель, запись. Один раунд правок включён.',
     'active', 'RUB', date '2026-11-01', date '2026-12-10', 2800, 1600, 1, false, true, v_uid, now() - interval '20 days');
  select id into v_p1 from public.projects where client_id = v_c1;
  select id into v_p2 from public.projects where client_id = v_c2;
  select id into v_p3 from public.projects where client_id = v_c3;

  insert into public.scope_versions (
    organization_id, project_id, version_number, status, included_summary, excluded_summary,
    revision_rounds, contract_amount_minor, currency, created_by
  ) values
    (p_org, v_p1, 1, 'draft',
     'Каталог, карточка товара, корзина, один платёжный провайдер, адаптивная вёрстка и два раунда правок по согласованным макетам.',
     'Личный кабинет, программа лояльности, складские интеграции, фотосъёмка, тексты товаров и правки сверх двух раундов.',
     2, 48000000, 'RUB', v_uid),
    (p_org, v_p2, 1, 'draft',
     'Шесть страниц, адаптивная вёрстка и базовая публикация новостей. Два раунда правок.',
     'Трёхмерный тур, английская версия, фотосъёмка, копирайтинг и анимация.',
     2, 22000000, 'RUB', v_uid),
    (p_org, v_p3, 1, 'draft',
     'Один лендинг курса: первый экран, программа, преподаватель, форма записи. Один раунд правок.',
     'Иллюстрации на заказ, дополнительные экраны, личный кабинет ученика и правки сверх одного раунда.',
     1, 9000000, 'RUB', v_uid);
  select id into v_s1 from public.scope_versions where project_id = v_p1;
  select id into v_s2 from public.scope_versions where project_id = v_p2;
  select id into v_s3 from public.scope_versions where project_id = v_p3;

  insert into public.scope_items (organization_id, project_id, scope_version_id, kind, title, description, sort_order)
  values
    (p_org, v_p1, v_s1, 'deliverable', 'Каталог и карточка товара', 'Список, фильтр по категории, карточка.', 0),
    (p_org, v_p1, v_s1, 'deliverable', 'Корзина и оплата', 'Один платёжный провайдер.', 1),
    (p_org, v_p1, v_s1, 'task', 'Два раунда правок', 'В пределах согласованных макетов.', 2),
    (p_org, v_p2, v_s2, 'deliverable', 'Шесть страниц сайта', 'Главная, бюро, проекты, новости, контакты, страница проекта.', 0),
    (p_org, v_p2, v_s2, 'deliverable', 'Лента новостей', 'Публикация без отдельной редакции.', 1),
    (p_org, v_p3, v_s3, 'deliverable', 'Лендинг курса', 'Программа, преподаватель и форма записи.', 0),
    (p_org, v_p3, v_s3, 'task', 'Один раунд правок', 'Один проход по собранному макету.', 1);

  update public.scope_versions
  set status = 'locked', is_baseline = true, locked_at = now() - interval '39 days', locked_by = v_uid
  where id = v_s1;
  update public.projects
  set baseline_amount_minor = 48000000, baseline_locked_at = now() - interval '39 days', baseline_scope_version_id = v_s1
  where id = v_p1;
  update public.scope_versions
  set status = 'locked', is_baseline = true, locked_at = now() - interval '29 days', locked_by = v_uid
  where id = v_s2;
  update public.projects
  set baseline_amount_minor = 22000000, baseline_locked_at = now() - interval '29 days', baseline_scope_version_id = v_s2
  where id = v_p2;
  update public.scope_versions
  set status = 'locked', is_baseline = true, locked_at = now() - interval '19 days', locked_by = v_uid
  where id = v_s3;
  update public.projects
  set baseline_amount_minor = 9000000, baseline_locked_at = now() - interval '19 days', baseline_scope_version_id = v_s3
  where id = v_p3;

  -- Shop: approved delivery request.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p1, 'Расчёт доставки по зонам', 'draft', 'client', 'Анна Сорокина', 'feature', false, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    schedule_impact_note, client_comment, is_complimentary, created_by
  ) values (
    p_org, v_p1, v_cr, 1, 'draft', 'Расчёт доставки по зонам',
    'Три зоны доставки и стоимость в корзине. Складская система не подключается.',
    24, 8400000, 0, 'RUB', 5, 'Старт после согласования схемы зон.',
    'Можно включить в ближайший цикл после подтверждения.', false, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;
  update public.change_request_versions set status = 'sent', locked_at = now() - interval '18 days' where id = v_ver;
  update public.change_requests set status = 'pending_approval' where id = v_cr;
  insert into public.approval_links (
    organization_id, project_id, change_request_id, change_request_version_id, token, expires_at, created_by, created_at
  ) values (
    p_org, v_p1, v_cr, v_ver, encode(gen_random_bytes(32), 'hex'), now() + interval '14 days', v_uid, now() - interval '18 days'
  ) returning id into v_link;
  insert into public.approvals (
    organization_id, project_id, change_request_id, change_request_version_id, approval_link_id,
    decision, decided_at, client_name, client_email, comment
  ) values (
    p_org, v_p1, v_cr, v_ver, v_link, 'approved', now() - interval '12 days',
    'Анна Сорокина', 'anna.sorokina@example.com', 'Согласовано, можно делать.'
  );
  update public.change_request_versions set status = 'approved' where id = v_ver;
  update public.change_requests set status = 'approved' where id = v_cr;
  update public.approval_links set consumed_at = now() - interval '12 days' where id = v_link;

  -- Shop: pending cabinet request, with a hidden internal note.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p1, 'Личный кабинет и бонусы', 'draft', 'client', 'Анна Сорокина', 'feature', false, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    schedule_impact_note, client_comment, internal_note, is_complimentary, created_by
  ) values (
    p_org, v_p1, v_cr, 1, 'draft', 'Личный кабинет и бонусы',
    'Вход покупателя, история заказов и начисление бонусов. Это не входило в исходную витрину.',
    40, 14000000, 0, 'RUB', 10, 'Срок запуска магазина сдвигается на десять дней.',
    'КОММЕНТАРИЙ-КЛИЕНТУ', 'СКРЫТАЯ-ЗАМЕТКА', false, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;
  update public.change_request_versions set status = 'sent', locked_at = now() - interval '2 days' where id = v_ver;
  update public.change_requests set status = 'pending_approval' where id = v_cr;
  v_token_shop := encode(gen_random_bytes(32), 'hex');
  insert into public.approval_links (
    organization_id, project_id, change_request_id, change_request_version_id, token, expires_at,
    view_count, last_viewed_at, created_by, created_at
  ) values (
    p_org, v_p1, v_cr, v_ver, v_token_shop, now() + interval '14 days',
    1, now() - interval '1 day', v_uid, now() - interval '2 days'
  );

  -- Shop: complimentary revision.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p1, 'Дополнительный раунд главной', 'draft', 'studio', 'Студия', 'revision_overage', true, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    is_complimentary, created_by
  ) values (
    p_org, v_p1, v_cr, 1, 'draft', 'Дополнительный раунд главной',
    'Третий проход по главной после двух включённых раундов. Счёт клиенту не выставляли.',
    6, 0, 2100000, 'RUB', 0, true, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;
  update public.change_request_versions set status = 'approved', locked_at = now() - interval '8 days' where id = v_ver;
  update public.change_requests set status = 'approved' where id = v_cr;

  -- Bureau: declined 3D tour.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p2, 'Трёхмерный тур по объекту', 'draft', 'client', 'Павел Лесницкий', 'feature', false, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    schedule_impact_note, is_complimentary, created_by
  ) values (
    p_org, v_p2, v_cr, 1, 'draft', 'Трёхмерный тур по объекту',
    'Сборка тура по одному построенному объекту. Съёмка не входит.',
    18, 6000000, 0, 'RUB', 8, 'Добавляет восемь дней после получения кадров.', false, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;
  update public.change_request_versions set status = 'sent', locked_at = now() - interval '15 days' where id = v_ver;
  update public.change_requests set status = 'pending_approval' where id = v_cr;
  insert into public.approval_links (
    organization_id, project_id, change_request_id, change_request_version_id, token, expires_at, created_by
  ) values (
    p_org, v_p2, v_cr, v_ver, encode(gen_random_bytes(32), 'hex'), now() + interval '10 days', v_uid
  ) returning id into v_link;
  insert into public.approvals (
    organization_id, project_id, change_request_id, change_request_version_id, approval_link_id,
    decision, decided_at, client_name, client_email, comment
  ) values (
    p_org, v_p2, v_cr, v_ver, v_link, 'declined', now() - interval '11 days',
    'Павел Лесницкий', 'pavel.lesnitskiy@example.com', 'Пока не берём, это другой бюджет.'
  );
  update public.change_request_versions set status = 'declined' where id = v_ver;
  update public.change_requests set status = 'declined' where id = v_cr;
  update public.approval_links set consumed_at = now() - interval '11 days' where id = v_link;

  -- Bureau: approved translation.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p2, 'Английская версия основных страниц', 'draft', 'client', 'Павел Лесницкий', 'content', false, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    schedule_impact_note, is_complimentary, created_by
  ) values (
    p_org, v_p2, v_cr, 1, 'draft', 'Английская версия основных страниц',
    'Вторая языковая версия главной, бюро, проектов и контактов. Перевод текста делает заказчик.',
    12, 3600000, 0, 'RUB', 4, 'Четыре дня после получения перевода.', false, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;
  update public.change_request_versions set status = 'sent', locked_at = now() - interval '9 days' where id = v_ver;
  update public.change_requests set status = 'pending_approval' where id = v_cr;
  insert into public.approval_links (
    organization_id, project_id, change_request_id, change_request_version_id, token, expires_at, created_by
  ) values (
    p_org, v_p2, v_cr, v_ver, encode(gen_random_bytes(32), 'hex'), now() + interval '20 days', v_uid
  ) returning id into v_link;
  insert into public.approvals (
    organization_id, project_id, change_request_id, change_request_version_id, approval_link_id,
    decision, decided_at, client_name, client_email, comment
  ) values (
    p_org, v_p2, v_cr, v_ver, v_link, 'approved', now() - interval '7 days',
    'Павел Лесницкий', 'pavel.lesnitskiy@example.com', 'Делаем английскую версию.'
  );
  update public.change_request_versions set status = 'approved' where id = v_ver;
  update public.change_requests set status = 'approved' where id = v_cr;
  update public.approval_links set consumed_at = now() - interval '7 days' where id = v_link;

  -- Bureau: draft animation, not sent.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p2, 'Анимация первого экрана', 'draft', 'studio', 'Студия', 'design', false, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    is_complimentary, created_by
  ) values (
    p_org, v_p2, v_cr, 1, 'draft', 'Анимация первого экрана',
    'Короткое движение на главной. Черновик ещё не отправляли.',
    16, 4800000, 0, 'RUB', 3, false, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;

  -- Course: pending illustrations.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p3, 'Серия иллюстраций для курса', 'draft', 'client', 'Марина Ким', 'design', false, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    schedule_impact_note, is_complimentary, created_by
  ) values (
    p_org, v_p3, v_cr, 1, 'draft', 'Серия иллюстраций для курса',
    'Четыре иллюстрации для блоков программы. В исходный лендинг они не входили.',
    8, 1800000, 0, 'RUB', 3, 'Три дня после согласования сюжетов.', false, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;
  update public.change_request_versions set status = 'sent', locked_at = now() - interval '1 day' where id = v_ver;
  update public.change_requests set status = 'pending_approval' where id = v_cr;
  v_token_course := encode(gen_random_bytes(32), 'hex');
  insert into public.approval_links (
    organization_id, project_id, change_request_id, change_request_version_id, token, expires_at, created_by
  ) values (
    p_org, v_p3, v_cr, v_ver, v_token_course, now() + interval '14 days', v_uid
  );

  -- Course: complimentary extra revision.
  insert into public.change_requests (
    organization_id, project_id, title, status, initiator, initiator_name, category, is_complimentary, is_demo, created_by
  ) values (
    p_org, v_p3, 'Ещё один заход по первому экрану', 'draft', 'studio', 'Студия', 'revision_overage', true, true, v_uid
  ) returning id into v_cr;
  insert into public.change_request_versions (
    organization_id, project_id, change_request_id, version_number, status, title, description,
    additional_hours, amount_minor, waived_amount_minor, currency, schedule_impact_days,
    is_complimentary, created_by
  ) values (
    p_org, v_p3, v_cr, 1, 'draft', 'Ещё один заход по первому экрану',
    'Повторная правка первого экрана сверх включённого раунда. Клиенту не выставляли.',
    8, 0, 2240000, 'RUB', 0, true, v_uid
  ) returning id into v_ver;
  update public.change_requests set current_version_id = v_ver where id = v_cr;
  update public.change_request_versions set status = 'approved', locked_at = now() - interval '4 days' where id = v_ver;
  update public.change_requests set status = 'approved' where id = v_cr;

  insert into public.time_entries (
    organization_id, project_id, change_request_id, hours, work_date, description,
    is_complimentary, billing_rate_snapshot, labor_cost_rate_snapshot, created_by
  )
  select p.organization_id, p.id, null, t.hours, t.work_date, t.description, false, p.billing_rate, p.labor_cost_rate, v_uid
  from public.projects p
  join (values
    (v_p1, 40::numeric, date '2026-09-15', 'Каталог'),
    (v_p1, 30::numeric, date '2026-10-06', 'Корзина'),
    (v_p1, 20::numeric, date '2026-10-20', 'Вёрстка'),
    (v_p2, 20::numeric, date '2026-10-12', 'Структура страниц'),
    (v_p2, 20::numeric, date '2026-10-26', 'Вёрстка'),
    (v_p2, 20::numeric, date '2026-11-09', 'Новости'),
    (v_p2, 20::numeric, date '2026-11-23', 'Сборка'),
    (v_p3, 40::numeric, date '2026-11-20', 'Сборка лендинга')
  ) as t(project_id, hours, work_date, description) on t.project_id = p.id;

  insert into public.time_entries (
    organization_id, project_id, change_request_id, hours, work_date, description,
    is_complimentary, billing_rate_snapshot, labor_cost_rate_snapshot, created_by
  )
  select v.organization_id, v.project_id, v.change_request_id, 20::numeric, date '2026-11-18',
    'Часы по согласованной доставке', false, 3500, 1800, v_uid
  from public.change_request_versions v
  where v.project_id = v_p1 and v.title = 'Расчёт доставки по зонам';

  insert into public.time_entries (
    organization_id, project_id, change_request_id, hours, work_date, description,
    is_complimentary, billing_rate_snapshot, labor_cost_rate_snapshot, created_by
  )
  select v.organization_id, v.project_id, v.change_request_id, v.additional_hours, date '2026-11-25',
    'Бесплатный раунд', true, p.billing_rate, p.labor_cost_rate, v_uid
  from public.change_request_versions v
  join public.projects p on p.id = v.project_id
  where v.title in ('Дополнительный раунд главной', 'Ещё один заход по первому экрану');

  insert into public.activity_logs (
    organization_id, project_id, client_id, actor_type, actor_name, event_type, summary, created_at
  )
  select organization_id, id, client_id, 'system', 'Демонстрационные данные', 'project.created',
    'Демонстрационный проект создан как образец, не как живая договорённость.', created_at
  from public.projects where organization_id = p_org and is_demo;

  insert into public.activity_logs (
    organization_id, project_id, client_id, actor_type, actor_name, event_type, summary, created_at
  )
  select p.organization_id, p.id, p.client_id, 'system', 'Демонстрационные данные', 'scope.baseline_locked',
    'В образце зафиксирован исходный объём. Это не документ вашей студии.', p.baseline_locked_at
  from public.projects p where p.organization_id = p_org and p.is_demo;

  return jsonb_build_object('shop_token', v_token_shop, 'course_token', v_token_course);
end;
$$;

create or replace function public.clear_demo_workspace(p_org uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sf_assert_manager(p_org);
  update public.change_requests
  set current_version_id = null
  where organization_id = p_org and is_demo and current_version_id is not null;
  delete from public.clients where organization_id = p_org and is_demo;
end;
$$;

revoke all on all functions in schema public from public;
revoke all on all functions in schema public from anon;
revoke all on all functions in schema public from authenticated;

grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.is_manager(uuid) to authenticated;

grant execute on function public.preview_approval(text) to anon, authenticated;
grant execute on function public.touch_approval_view(text) to anon, authenticated;
grant execute on function public.decide_approval(text, text, text, text, text) to anon, authenticated;

grant execute on function public.create_organization(text, text, numeric, numeric) to authenticated;
grant execute on function public.update_organization(uuid, text, text, numeric, numeric) to authenticated;
grant execute on function public.update_profile(text) to authenticated;
grant execute on function public.add_organization_member(uuid, text, text) to authenticated;
grant execute on function public.remove_organization_member(uuid, uuid) to authenticated;
grant execute on function public.create_client(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.update_client(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.create_project(uuid, uuid, text, text, text, date, date, numeric, numeric, integer, text, bigint) to authenticated;
grant execute on function public.update_project(uuid, uuid, text, text, text, date, date, numeric, numeric, integer, text, boolean) to authenticated;
grant execute on function public.save_scope_draft(uuid, text, text, integer, bigint, text, jsonb) to authenticated;
grant execute on function public.lock_scope_baseline(uuid) to authenticated;
grant execute on function public.create_scope_amendment(uuid) to authenticated;
grant execute on function public.lock_scope_amendment(uuid) to authenticated;
grant execute on function public.create_change_request(uuid, text, text, text, text, text, numeric, bigint, bigint, integer, text, text, text, boolean) to authenticated;
grant execute on function public.update_change_request_draft(uuid, text, text, text, text, text, numeric, bigint, bigint, integer, text, text, text, boolean) to authenticated;
grant execute on function public.send_change_request(uuid, integer) to authenticated;
grant execute on function public.withdraw_change_request(uuid) to authenticated;
grant execute on function public.revise_change_request(uuid) to authenticated;
grant execute on function public.cancel_change_request(uuid) to authenticated;
grant execute on function public.complete_change_request(uuid) to authenticated;
grant execute on function public.record_complimentary(uuid) to authenticated;
grant execute on function public.revoke_approval_link(uuid) to authenticated;
grant execute on function public.create_time_entry(uuid, uuid, numeric, date, text, boolean) to authenticated;
grant execute on function public.delete_time_entry(uuid) to authenticated;
grant execute on function public.seed_demo_workspace(uuid) to authenticated;
grant execute on function public.clear_demo_workspace(uuid) to authenticated;
