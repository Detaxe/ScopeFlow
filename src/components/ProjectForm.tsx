"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createProjectAction, updateProjectAction } from "@/actions/mutations";
import { CURRENCIES, PROJECT_STATUS } from "@/lib/labels";
import { projectCreateSchema, projectEditSchema } from "@/lib/validation";
import styles from "./ui.module.css";
import type { z } from "zod";

type ClientOption = { id: string; name: string };
type CreateValues = z.infer<typeof projectCreateSchema>;
type EditValues = z.infer<typeof projectEditSchema>;

const input = styles.input;
const select = styles.select;

export function ProjectCreateForm({
  clients,
  currency,
  billingRate,
  laborRate,
}: {
  clients: ClientOption[];
  currency: string;
  billingRate: string;
  laborRate: string;
}) {
  const form = useForm<CreateValues>({
    resolver: zodResolver(projectCreateSchema),
    defaultValues: {
      name: "",
      description: "",
      clientId: clients[0]?.id ?? "",
      currency: (CURRENCIES as readonly string[]).includes(currency) ? (currency as CreateValues["currency"]) : "RUB",
      startDate: "",
      endDate: "",
      billingRate,
      laborRate,
      rounds: "2",
      status: "active",
      amount: "",
    },
  });
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className={styles.form}
      onSubmit={form.handleSubmit(async (values) => {
        setError(null);
        const result = await createProjectAction(values);
        if (result && !result.ok) setError(result.error);
      })}
    >
      <ProjectFields form={form} clients={clients} locked={false} amount />
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button className={styles.button} type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Сохраняю…" : "Создать проект"}
      </button>
    </form>
  );
}

export function ProjectEditForm({
  projectId,
  clients,
  values,
  locked,
}: {
  projectId: string;
  clients: ClientOption[];
  locked: boolean;
  values: EditValues;
}) {
  const form = useForm<EditValues>({ resolver: zodResolver(projectEditSchema), defaultValues: values });
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className={styles.form}
      onSubmit={form.handleSubmit(async (next) => {
        setError(null);
        const result = await updateProjectAction({ ...next, projectId });
        if (result && !result.ok) setError(result.error);
      })}
    >
      <ProjectFields form={form} clients={clients} locked={locked} amount={false} />
      <label className={styles.check}>
        <input type="checkbox" {...form.register("showBaseline")} />
        <span>Показывать клиенту исходный объём на странице запроса</span>
      </label>
      {locked ? (
        <p className={styles.hint}>
          Валюта и число включённых раундов после фиксации исходного объёма не меняются здесь. Текст объёма можно
          зафиксировать новой версией, цена исходной версии останется прежней.
        </p>
      ) : null}
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      <button className={styles.button} type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Сохраняю…" : "Сохранить проект"}
      </button>
    </form>
  );
}

function ProjectFields({
  form,
  clients,
  locked,
  amount,
}: {
  form: ReturnType<typeof useForm<CreateValues>> | ReturnType<typeof useForm<EditValues>>;
  clients: ClientOption[];
  locked: boolean;
  amount: boolean;
}) {
  const typed = form as ReturnType<typeof useForm<CreateValues>>;
  const errors = typed.formState.errors;
  return (
    <>
      <label className={styles.field}>
        <span className={styles.label}>Название</span>
        <input className={input} {...typed.register("name")} />
        {errors.name ? <span className={styles.error}>{errors.name.message}</span> : null}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Описание</span>
        <textarea className={styles.textarea} {...typed.register("description")} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Клиент</span>
        <select className={select} {...typed.register("clientId")}>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Валюта</span>
        {locked ? (
          <>
            <input type="hidden" {...typed.register("currency")} />
            <span>{typed.getValues("currency")}</span>
          </>
        ) : (
          <select className={select} {...typed.register("currency")}>
            {CURRENCIES.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        )}
      </label>
      {amount ? (
        <label className={styles.field}>
          <span className={styles.label}>Исходная стоимость</span>
          <input className={input} inputMode="decimal" {...typed.register("amount")} />
          <span className={styles.hint}>Сумма, которую вы собираетесь зафиксировать. До фиксации её ещё можно поправить в объёме.</span>
          {errors.amount ? <span className={styles.error}>{errors.amount.message}</span> : null}
        </label>
      ) : null}
      <label className={styles.field}>
        <span className={styles.label}>Ставка для клиента, за час</span>
        <input className={input} inputMode="decimal" {...typed.register("billingRate")} />
        <span className={styles.hint}>Новые записи времени запомнят эту ставку. Старые записи не пересчитываются.</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Внутренняя ставка, за час</span>
        <input className={input} inputMode="decimal" {...typed.register("laborRate")} />
        <span className={styles.hint}>Нужна для маржи. Клиенту не показывается. Пустое поле значит, что маржа по новым часам не будет посчитана.</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Дата начала</span>
        <input className={input} type="date" {...typed.register("startDate")} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Дата завершения</span>
        <input className={input} type="date" {...typed.register("endDate")} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Включённые раунды правок</span>
        <input className={input} inputMode="numeric" {...typed.register("rounds")} readOnly={locked} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Статус</span>
        <select className={select} {...typed.register("status")}>
          {Object.entries(PROJECT_STATUS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
