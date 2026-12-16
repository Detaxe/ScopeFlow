import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OrganizationForm } from "@/components/simple-forms";
import { isSupabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import styles from "@/components/ui.module.css";

export const metadata: Metadata = { title: "Организация", robots: { index: false, follow: false } };

export default async function OnboardingPage() {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const existing = await supabase.from("organization_members").select("organization_id").eq("user_id", data.user.id).limit(1);
  if ((existing.data ?? []).length > 0) redirect("/app");
  return (
    <main className={styles.siteMain}>
      <h1 className={styles.title}>Организация</h1>
      <p className={styles.lede}>
        Проекты, клиенты и суммы видны только участникам этой организации. Ставки по умолчанию подставятся в новый
        проект, в самом проекте их можно изменить.
      </p>
      <OrganizationForm mode="create" />
    </main>
  );
}
