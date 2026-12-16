"use client";

import { useState } from "react";
import styles from "./ui.module.css";

export function CopyLink({ href }: { href: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <div className={styles.stack}>
      <a href={href}>{href}</a>
      <button
        className={styles.quiet}
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(href);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
      >
        Скопировать ссылку
      </button>
      {state === "copied" ? <span role="status">Ссылка скопирована.</span> : null}
      {state === "failed" ? <span className={styles.hint}>Скопируйте адрес выше вручную.</span> : null}
    </div>
  );
}
