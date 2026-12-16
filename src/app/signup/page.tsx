import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing";
import { Setup } from "@/components/setup";
import { SignupForm } from "@/components/simple-forms";
import { isSupabaseConfigured } from "@/lib/config";
import styles from "@/components/ui.module.css";

export const metadata: Metadata = { title: "Регистрация", robots: { index: false, follow: false } };

export default function SignupPage() {
  return (
    <>
      <MarketingHeader />
      <main className={styles.siteMain}>
        <h1 className={styles.title}>Регистрация</h1>
        <p className={styles.lede}>После входа вы создадите организацию. Клиенту аккаунт не нужен: он отвечает по ссылке.</p>
        {isSupabaseConfigured() ? (
          <>
            <SignupForm />
            <p>
              Уже есть аккаунт? <Link href="/login">Войти</Link>
            </p>
          </>
        ) : (
          <Setup />
        )}
      </main>
    </>
  );
}
