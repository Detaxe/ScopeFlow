"use client";

import { useEffect } from "react";
import styles from "@/components/ui.module.css";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className={styles.siteMain}>
      <h1 className={styles.title}>Не удалось открыть страницу</h1>
      <p>Данные не загрузились. Повторите запрос.</p>
      <button className={styles.button} type="button" onClick={() => reset()}>
        Повторить
      </button>
    </main>
  );
}
