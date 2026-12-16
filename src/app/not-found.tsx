import Link from "next/link";
import styles from "@/components/ui.module.css";

export default function NotFound() {
  return (
    <main className={styles.siteMain}>
      <h1 className={styles.title}>Страница не найдена</h1>
      <p>
        <Link href="/">На главную</Link>
      </p>
    </main>
  );
}
