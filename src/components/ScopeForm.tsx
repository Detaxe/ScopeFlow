"use client";

import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { saveScopeAction } from "@/actions/mutations";
import { ITEM_KINDS } from "@/lib/labels";
import { scopeSchema } from "@/lib/validation";
import styles from "./ui.module.css";
import type { z } from "zod";

type Values = z.infer<typeof scopeSchema>;

export function ScopeForm({
  versionId,
  amendment,
  currency,
  defaults,
}: {
  versionId: string;
  amendment: boolean;
  currency: string;
  defaults: Values;
}) {
  const form = useForm<Values>({ resolver: zodResolver(scopeSchema), defaultValues: defaults });
  const items = useFieldArray({ control: form.control, name: "items" });
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className={styles.form}
      onSubmit={form.handleSubmit(async (values) => {
        setError(null);
        setMessage(null);
        const result = await saveScopeAction({ ...values, versionId, amendment });
        if (!result.ok) setError(result.error);
        else setMessage("Черновик объёма сохранён. Фиксация использует эту сохранённую версию, а не текст, который ещё не отправлен.");
      })}
    >
      <label className={styles.field}>
        <span className={styles.label}>Что входит в стоимость</span>
        <textarea className={styles.textarea} {...form.register("included")} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Что не входит в стоимость</span>
        <textarea className={styles.textarea} {...form.register("excluded")} />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Раунды правок в этой версии</span>
        <input className={styles.input} inputMode="numeric" {...form.register("rounds")} />
      </label>
      {amendment ? (
        <p className={styles.hint}>
          Исходная цена этой правкой не меняется. В версии останется уже зафиксированная сумма. Если меняете число
          раундов, оно запишется в эту версию текста.
        </p>
      ) : (
        <label className={styles.field}>
          <span className={styles.label}>Сумма, {currency}</span>
          <input className={styles.input} inputMode="decimal" {...form.register("amount")} />
        </label>
      )}
      {amendment ? <input type="hidden" {...form.register("amount")} /> : null}
      {amendment ? (
        <label className={styles.field}>
          <span className={styles.label}>Что изменилось в тексте</span>
          <textarea className={styles.textarea} {...form.register("changeNote")} />
          <span className={styles.hint}>Нужно перед фиксацией этой версии. Исходная версия при этом не переписывается.</span>
        </label>
      ) : null}
      <div className={styles.section}>
        <h2 className={styles.blockTitle}>Пункты</h2>
        {items.fields.map((field, index) => (
          <div className={styles.itemRow} key={field.id}>
            <label className={styles.field}>
              <span className={styles.label}>Тип</span>
              <select className={styles.select} {...form.register(`items.${index}.kind`)}>
                {Object.entries(ITEM_KINDS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Название</span>
              <input className={styles.input} {...form.register(`items.${index}.title`)} />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Пояснение</span>
              <input className={styles.input} {...form.register(`items.${index}.description`)} />
            </label>
            <button className={styles.quiet} type="button" onClick={() => items.remove(index)}>
              Убрать пункт
            </button>
          </div>
        ))}
        <button
          className={styles.buttonSecondary}
          type="button"
          onClick={() => items.append({ kind: "deliverable", title: "", description: "" })}
        >
          Добавить пункт
        </button>
      </div>
      {error ? <p className={styles.error} role="alert">{error}</p> : null}
      {message ? <p className={styles.notice} role="status">{message}</p> : null}
      <button className={styles.button} type="submit" disabled={form.formState.isSubmitting}>
        {form.formState.isSubmitting ? "Сохраняю…" : "Сохранить черновик объёма"}
      </button>
    </form>
  );
}
