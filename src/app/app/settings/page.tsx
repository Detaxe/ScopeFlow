import { ActionForm, Submit } from "@/components/controls";
import { Flash } from "@/components/flash";
import { DemoButtons, MemberForm, OrganizationForm, ProfileForm } from "@/components/simple-forms";
import styles from "@/components/ui.module.css";
import { removeMemberAction } from "@/actions/mutations";
import { loadClients, requireWorkspace, type Role } from "@/lib/data";

const ROLE: Record<Role, string> = {
  owner: "Владелец",
  admin: "Администратор",
  member: "Участник",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const query = await searchParams;
  const workspace = await requireWorkspace();
  const manager = workspace.org.role === "owner" || workspace.org.role === "admin";
  const demoClients = await loadClients(workspace.supabase, workspace.org.id, true);
  const members = await workspace.supabase
    .from("organization_members")
    .select("user_id, role, profiles(full_name, email)")
    .eq("organization_id", workspace.org.id);
  if (members.error) throw new Error("Не удалось загрузить участников.");
  return (
    <div>
      <Flash notice={query.notice} />
      <h1 className={styles.title}>Настройки</h1>
      <p className={styles.lede}>{workspace.org.name}. Ваша роль: {ROLE[workspace.org.role]}.</p>
      <section className={styles.section}>
        <h2 className={styles.blockTitle}>Имя</h2>
        <ProfileForm name={workspace.profile.fullName} />
      </section>
      {manager ? (
        <section className={styles.section}>
          <h2 className={styles.blockTitle}>Организация</h2>
          <p className={styles.hint}>Валюта и ставки по умолчанию влияют только на новые проекты. Уже зафиксированные суммы не пересчитываются.</p>
          <OrganizationForm
            mode="edit"
            defaults={{
              name: workspace.org.name,
              currency: workspace.org.currency,
              billingRate: workspace.org.billingRate === null ? "" : String(workspace.org.billingRate),
              laborRate: workspace.org.laborRate === null ? "" : String(workspace.org.laborRate),
            }}
          />
        </section>
      ) : null}
      <section className={styles.section}>
        <h2 className={styles.blockTitle}>Участники</h2>
        <ul className={styles.list}>
          {(members.data ?? []).map((member) => {
            const profile = readProfile(member.profiles);
            return (
              <li key={member.user_id} className={styles.split}>
                <span>
                  {profile?.full_name || profile?.email || "Участник"} · {ROLE[member.role as Role] ?? member.role}
                  {profile?.email ? <span className={styles.meta}> · {profile.email}</span> : null}
                </span>
                {manager && member.role !== "owner" ? (
                  <ActionForm action={removeMemberAction}>
                    <input type="hidden" name="userId" value={member.user_id} />
                    <Submit tone="danger" pendingLabel="Удаляю…">Удалить</Submit>
                  </ActionForm>
                ) : null}
              </li>
            );
          })}
        </ul>
        {manager ? <MemberForm /> : <p className={styles.hint}>Добавлять людей могут владелец и администратор.</p>}
      </section>
      {manager ? (
        <section className={styles.section}>
          <h2 className={styles.blockTitle}>Демонстрационные данные</h2>
          <DemoButtons hasDemo={demoClients.length > 0} />
        </section>
      ) : null}
    </div>
  );
}

function readProfile(value: unknown): { full_name: string; email: string } | null {
  if (Array.isArray(value)) return readProfile(value[0]);
  if (value && typeof value === "object" && "email" in value && "full_name" in value) {
    const row = value as { full_name: unknown; email: unknown };
    return { full_name: String(row.full_name ?? ""), email: String(row.email ?? "") };
  }
  return null;
}
