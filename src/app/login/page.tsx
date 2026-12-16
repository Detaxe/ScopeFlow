import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing";
import { Setup } from "@/components/setup";
import { LoginForm } from "@/components/simple-forms";
import { isSupabaseConfigured } from "@/lib/config";
import styles from "@/components/ui.module.css";

export const metadata: Metadata = { title: "Вход", robots: { index: false, follow: false } };

export default function LoginPage() {
  return (
    <>
      <MarketingHeader />
      <main className={styles.siteMain}>
        <h1 className={styles.title}>Вход</h1>
        {isSupabaseConfigured() ? (
          <>
            <LoginForm />
            <p>
              Нет аккаунта? <Link href="/signup">Зарегистрироваться</Link>
            </p>
          </>
        ) : (
          <Setup />
        )}
      </main>
    </>
  );
}

