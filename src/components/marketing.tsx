import Link from "next/link";
import styles from "./landing.module.css";

export function MarketingHeader() {
  return (
    <header className={styles.header}>
      <Link className={styles.word} href="/">
        ScopeFlow
      </Link>
      <nav className={styles.nav} aria-label="Страницы">
        <Link href="/guide">Как считается маржа</Link>
        <Link href="/login">Войти</Link>
        <Link href="/signup">Создать организацию</Link>
      </nav>
    </header>
  );
}
