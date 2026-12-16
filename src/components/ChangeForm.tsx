"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { saveChangeAction } from "@/actions/mutations";
import { CATEGORIES, INITIATORS } from "@/lib/labels";
import { formatMoney, formatRate, parseHours } from "@/lib/money";
import { changeSchema } from "@/lib/validation";
import styles from "./ui.module.css";
import type { z } from "zod";

type Values = z.infer<typeof changeSchema>;

export function ChangeForm({
  versionId,
  projects,
  rates,
  defaults,
}: {
  versionId?: string;
  projects: Array<{ id: string; name: string }>;
  rates: Record<string, { billingRate: number; currency: string }>;
  defaults: Values;
}) {
  const form = useForm<Values>({ resolver: zodResolver(changeSchema), defaultValues: defaults });
  const complimentary = form.watch("complimentary");
  const projectId = form.watch("projectId");
  const rate = rates[projectId];
  const billingRate = rate?.billingRate ?? null;
  const currency = rate?.currency ?? "RUB";
  const hoursText = form.watch("hours");
  const hours = parseHours(hoursText || "0", true);
  const suggestion =
    complimentary && billingRate && hours !== null && hours > 0
      ? `По ставке проекта ${formatRate(billingRate, currency)} за ${hours} ч это ${formatMoney(Math.round(hours * Math.round(billingRate * 100)), currency)}. Можно указать другую невыставленную сумму.`
      : null;
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  return (
    <form
      className={styles.form}
      onSubmit={form.handleSubmit(async (values) => {
        setError(null);
        setSaved(false);
        const result = await saveChangeAction(versionId ? { ...values, versionId } : values);
        if (result && !result.ok) setError(result.error);
        else if (versionId) setSaved(true);
      })}
    >
      {versionId ? null : (
        <label className={styles.field}>
          <span className={styles.label}>Проект</span>
          <select className={styles.select} {...form.register("projectId")}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {versionId ? <input type="hidden" {...form.register("projectId")} /> : null}
      <label className={styles.field}>
        <span className={styles.label}>Название</span>
        <input className={styles.input} {...form.register("title")} />
        {form.formState.errors.title ? <span className={styles.error}>{form.formState.errors.title.message}</span> : null}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Описание</span>
        <textarea className={styles.textarea} {...form.register("description")} />
        <span className={styles.hint}>Перед отправкой клиенту нужно хотя бы два символа описания.</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Кто инициировал</span>
        <select className={styles.select} {...form.register("initiator")}>
          {Object.entries(INITIATORS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Имя инициатора</span>
        <input className={styles.input} {...form.register("initiatorName")} />
        <span className={styles.hint}>Если пусто, подставится имя клиента или ваше имя.</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Категория</span>
        <select className={styles.select} {...form.register("category")}>
          {Object.entries(CATEGORIES).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Дополнительные часы</span>
        <input className={styles.input} inputMode="decimal" {...form.register("hours")} />
      </label>
      <label className={styles.check}>
        <input type="checkbox" {...form.register("complimentary")} />
        <span>Это бесплатная дополнительная работа. Сумма к оплате будет нулевой.</span>
      </label>
      {complimentary ? (
        <label className={styles.field}>
          <span className={styles.label}>Невыставленная сумма, {currency}</span>
          <input className={styles.input} inputMode="decimal" {...form.register("waived")} />
          {suggestion ? <span className={styles.hint}>{suggestion}</span> : null}
          <span className={styles.hint}>Перед фиксацией или отправкой сумма должна быть больше нуля. В выручку она не входит.</span>
        </label>
      ) : (
        <label className={styles.field}>
          <span className={styles.label}>Стоимость для клиента, {currency}</span>
          <input className={styles.input} inputMode="decimal" {...form.register("amount")} />
          <span className={styles.hint}>Ноль — это нулевая цена, а не бесплатная работа. Бесплатная работа отмечает невыставленную сумму отдельно.</span>
        </label>
      )}
      <label className={styles.field}>
        <span className={styles.label}>Влияние на срок, дней</span>
        <input className={styles.input} inputMode="numeric" {...form.register("days")} />
        <span className={styles.hint}>Положительное число сдвигает срок позже, отрицательное — раньше, ноль не меняет срок.</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Пояснение к сроку</span>
        <textarea className={styles.textarea} {...form.register("scheduleNote")} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Комментарий клиенту</span>
        <textarea className={styles.textarea} {...form.register("clientComment")} />
        <span className={styles.hint}>Этот текст уйдёт на страницу по ссылке.</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Внутренняя заметка</span>
        <textarea className={styles.textarea} {...form.register("internalNote")} />
        <span className={styles.hint}>Клиент эту заметку не видит.</span>
      </label>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {saved ? <p className={styles.notice} role="status">Черновик сохранён. Клиент получит последнюю сохранённую версию, не несохранённые поля.</p> : null}
      <button className={styles.button} type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Сохраняю…" : versionId ? "Сохранить черновик" : "Создать черновик"}
      </button>
    </form>
  );
}
