"use client";

import { useFormStatus } from "react-dom";
import styles from "./ui.module.css";
import type { ActionResult } from "@/lib/validation";
import { useActionState } from "react";

export function Submit({
  children,
  pendingLabel = "Сохраняю…",
  tone = "primary",
}: {
  children: string;
  pendingLabel?: string;
  tone?: "primary" | "secondary" | "danger";
}) {
  const { pending } = useFormStatus();
  const className = tone === "danger" ? styles.danger : tone === "secondary" ? styles.buttonSecondary : styles.button;
  return (
    <button className={className} type="submit" disabled={pending}>
      {pending ? pendingLabel : children}
    </button>
  );
}

export function ActionForm({
  action,
  children,
  className,
}: {
  action: (prev: ActionResult | undefined, formData: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  className?: string;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.ok === false ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      {children}
      {hint ? <span className={styles.hint}>{hint}</span> : null}
    </label>
  );
}
