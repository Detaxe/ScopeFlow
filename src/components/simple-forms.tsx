"use client";

import { useActionState, useEffect } from "react";
import { touchApproval } from "@/actions/mutations";
import {
  addMemberAction,
  clearDemoAction,
  createClientAction,
  createOrganizationAction,
  createTimeAction,
  decideAction,
  loginAction,
  recordComplimentaryAction,
  seedDemoAction,
  sendChangeAction,
  signupAction,
  updateClientAction,
  updateOrganizationAction,
  updateProfileAction,
} from "@/actions/mutations";
import { CURRENCIES } from "@/lib/labels";
import type { ActionResult } from "@/lib/validation";
import { Field, Submit } from "./controls";
import styles from "./ui.module.css";

function Alert({ state }: { state: ActionResult<string> | ActionResult | undefined }) {
  if (!state || state.ok) return null;
  return (
    <p className={styles.error} role="alert">
      {state.error}
    </p>
  );
}

export function LoginForm() {
  const [state, action] = useActionState(loginAction, undefined);
  return (
    <form className={styles.form} action={action}>
      <Field label="Почта">
        <input className={styles.input} name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Пароль">
        <input className={styles.input} name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Alert state={state} />
      <Submit>Войти</Submit>
    </form>
  );
}

export function SignupForm() {
  const [state, action] = useActionState(signupAction, undefined);
  if (state?.ok && state.data === "confirm") {
    return <p role="status">Аккаунт создан. Подтвердите почту по письму, затем войдите. Пока письмо не подтверждено, сессия может не открыться.</p>;
  }
  return (
    <form className={styles.form} action={action}>
      <Field label="Имя">
        <input className={styles.input} name="fullName" autoComplete="name" required minLength={2} />
      </Field>
      <Field label="Почта">
        <input className={styles.input} name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Пароль" hint="Не короче 8 символов.">
        <input className={styles.input} name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Alert state={state} />
      <Submit>Зарегистрироваться</Submit>
    </form>
  );
}

export function OrganizationForm({
  mode,
  defaults,
}: {
  mode: "create" | "edit";
  defaults?: { name: string; currency: string; billingRate: string; laborRate: string };
}) {
  const [state, action] = useActionState(mode === "create" ? createOrganizationAction : updateOrganizationAction, undefined);
  return (
    <form className={styles.form} action={action}>
      <Field label="Название организации">
        <input className={styles.input} name="name" defaultValue={defaults?.name} required minLength={2} />
      </Field>
      <Field label="Валюта по умолчанию">
        <select className={styles.select} name="currency" defaultValue={defaults?.currency ?? "RUB"}>
          {CURRENCIES.map((currency) => (
            <option key={currency} value={currency}>{currency}</option>
          ))}
        </select>
      </Field>
      <Field label="Ставка для клиента, за час" hint="Подставится в новый проект. В проекте её можно изменить.">
        <input className={styles.input} name="billingRate" inputMode="decimal" defaultValue={defaults?.billingRate} required />
      </Field>
      <Field label="Внутренняя ставка, за час" hint="Можно оставить пустой. Тогда маржа по часам без ставки не считается.">
        <input className={styles.input} name="laborRate" inputMode="decimal" defaultValue={defaults?.laborRate} />
      </Field>
      <Alert state={state} />
      <Submit>{mode === "create" ? "Создать организацию" : "Сохранить организацию"}</Submit>
    </form>
  );
}

export function ClientForm({
  mode,
  defaults,
}: {
  mode: "create" | "edit";
  defaults?: { clientId?: string; name: string; company: string; email: string; phone: string; notes: string };
}) {
  const [state, action] = useActionState(mode === "create" ? createClientAction : updateClientAction, undefined);
  return (
    <form className={styles.form} action={action}>
      {defaults?.clientId ? <input type="hidden" name="clientId" value={defaults.clientId} /> : null}
      <Field label="Имя или название">
        <input className={styles.input} name="name" defaultValue={defaults?.name} required minLength={2} />
      </Field>
      <Field label="Компания">
        <input className={styles.input} name="company" defaultValue={defaults?.company} />
      </Field>
      <Field label="Почта">
        <input className={styles.input} name="email" type="email" defaultValue={defaults?.email} />
      </Field>
      <Field label="Телефон">
        <input className={styles.input} name="phone" defaultValue={defaults?.phone} />
      </Field>
      <Field label="Заметки">
        <textarea className={styles.textarea} name="notes" defaultValue={defaults?.notes} />
      </Field>
      <Alert state={state} />
      <Submit>{mode === "create" ? "Сохранить клиента" : "Сохранить изменения"}</Submit>
    </form>
  );
}

export function ProfileForm({ name }: { name: string }) {
  const [state, action] = useActionState(updateProfileAction, undefined);
  return (
    <form className={styles.form} action={action}>
      <Field label="Ваше имя" hint="Попадает в историю событий и в инициатора, если запрос создаёт студия.">
        <input className={styles.input} name="fullName" defaultValue={name} required minLength={2} />
      </Field>
      <Alert state={state} />
      <Submit>Сохранить имя</Submit>
    </form>
  );
}

export function MemberForm() {
  const [state, action] = useActionState(addMemberAction, undefined);
  return (
    <form className={styles.form} action={action}>
      <Field label="Почта" hint="Человек должен уже зарегистрироваться в ScopeFlow. Приглашение по почте само не отправляется.">
        <input className={styles.input} name="email" type="email" required />
      </Field>
      <Field label="Роль">
        <select className={styles.select} name="role" defaultValue="member">
          <option value="member">Участник</option>
          <option value="admin">Администратор</option>
        </select>
      </Field>
      <Alert state={state} />
      <Submit>Добавить участника</Submit>
    </form>
  );
}

export function DemoButtons({ hasDemo }: { hasDemo: boolean }) {
  const [seedState, seed] = useActionState(seedDemoAction, undefined);
  const [clearState, clear] = useActionState(clearDemoAction, undefined);
  if (hasDemo) {
    return (
      <form action={clear}>
        <p className={styles.hint}>Удалятся только записи с пометкой демонстрации. Рабочие клиенты и проекты останутся.</p>
        <Alert state={clearState} />
        <Submit tone="danger" pendingLabel="Удаляю…">Удалить демонстрационные данные</Submit>
      </form>
    );
  }
  return (
    <form action={seed}>
      <p className={styles.hint}>Три образца: магазин, корпоративный сайт и лендинг. Они помечены и не входят в рабочие суммы.</p>
      <Alert state={seedState} />
      <Submit tone="secondary">Загрузить демонстрационные проекты</Submit>
    </form>
  );
}

export function SendForm({ versionId, requestId, disabled }: { versionId: string; requestId: string; disabled: boolean }) {
  const [state, action] = useActionState(sendChangeAction, undefined);
  return (
    <form className={styles.inlineForm} action={action}>
      <input type="hidden" name="versionId" value={versionId} />
      <input type="hidden" name="requestId" value={requestId} />
      <Field label="Ссылка действует, дней">
        <input className={`${styles.input} ${styles.narrow}`} name="days" type="number" min={1} max={90} defaultValue={14} required />
      </Field>
      <button className={styles.button} type="submit" disabled={disabled}>
        Отправить клиенту
      </button>
      {disabled ? <p className={styles.hint}>Отправка откроется после фиксации исходного объёма. Клиент получит последнюю сохранённую версию.</p> : <p className={styles.hint}>После отправки стоимость и условия этой версии менять нельзя. Клиент получит последнюю сохранённую версию.</p>}
      <Alert state={state} />
    </form>
  );
}

export function ComplimentaryForm({ versionId, requestId }: { versionId: string; requestId: string }) {
  const [state, action] = useActionState(recordComplimentaryAction, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="versionId" value={versionId} />
      <input type="hidden" name="requestId" value={requestId} />
      <p className={styles.hint}>Фиксация без ссылки клиенту. В выручку сумма не войдёт, невыставленная сумма попадёт в оценку упущенной выручки. Нужна сохранённая невыставленная сумма больше нуля.</p>
      <Alert state={state} />
      <Submit tone="secondary">Зафиксировать бесплатную работу</Submit>
    </form>
  );
}

export function TimeForm({
  projectId,
  requests,
  today,
}: {
  projectId: string;
  requests: Array<{ id: string; title: string }>;
  today: string;
}) {
  const [state, action] = useActionState(createTimeAction, undefined);
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="projectId" value={projectId} />
      <Field label="Часы" hint="Больше нуля. Ставки проекта запишутся в эту строку и потом не изменятся.">
        <input className={styles.input} name="hours" inputMode="decimal" required />
      </Field>
      <Field label="Дата">
        <input className={styles.input} name="workDate" type="date" defaultValue={today} required />
      </Field>
      <Field label="Что делали">
        <input className={styles.input} name="description" />
      </Field>
      <Field label="Связать с запросом" hint="Необязательно. Бесплатные часы без согласованного бесплатного запроса попадут в оценку упущенной выручки отдельно.">
        <select className={styles.select} name="changeRequestId" defaultValue="">
          <option value="">Не связывать</option>
          {requests.map((request) => (
            <option key={request.id} value={request.id}>{request.title}</option>
          ))}
        </select>
      </Field>
      <label className={styles.check}>
        <input type="checkbox" name="complimentary" />
        <span>Эти часы не выставляются клиенту</span>
      </label>
      <Alert state={state} />
      <Submit>Записать время</Submit>
    </form>
  );
}

export function DecisionForm({ token }: { token: string }) {
  const [state, action] = useActionState(decideAction, undefined);
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="token" value={token} />
      <Field label="Ваше имя">
        <input className={styles.input} name="name" required minLength={2} autoComplete="name" />
      </Field>
      <Field label="Почта" hint="Можно не указывать.">
        <input className={styles.input} name="email" type="email" autoComplete="email" />
      </Field>
      <Field label="Комментарий">
        <textarea className={styles.textarea} name="comment" />
      </Field>
      <div className={styles.actions}>
        <button className={styles.button} type="submit" name="decision" value="approved">Согласовать</button>
        <button className={styles.danger} type="submit" name="decision" value="declined">Отклонить</button>
      </div>
      <Alert state={state} />
    </form>
  );
}

export function ViewPing({ token }: { token: string }) {
  useEffect(() => {
    void touchApproval(token);
  }, [token]);
  return null;
}
