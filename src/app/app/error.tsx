"use client";

import { useEffect } from "react";
import styles from "@/components/ui.module.css";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div>
      <h1 className={styles.title}>Не удалось загрузить раздел</h1>
      <p>Проверьте соединение и повторите. Если база не подключена, вход покажет, каких данных не хватает.</p>
      <button className={styles.button} type="button" onClick={() => reset()}>
        Повторить
      </button>
    </div>
  );
}
