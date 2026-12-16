import Link from "next/link";
import { ProjectCreateForm } from "@/components/ProjectForm";
import styles from "@/components/ui.module.css";
import { loadClients, requireWorkspace } from "@/lib/data";

export default async function NewProjectPage() {
  const workspace = await requireWorkspace();
  const clients = await loadClients(workspace.supabase, workspace.org.id, false);
  return (
    <div>
      <p className={styles.back}><Link href="/app/projects">Все проекты</Link></p>
      <h1 className={styles.title}>Новый проект</h1>
      <p className={styles.lede}>
        Исходная стоимость здесь ещё черновик. Она станет неизменяемой, когда вы зафиксируете объём.
      </p>
      {clients.length === 0 ? (
        <p className={styles.empty}>
          Сначала нужен клиент. Демонстрационного клиента к рабочему проекту привязать нельзя.{" "}
          <Link href="/app/clients/new">Добавить клиента</Link>
        </p>
      ) : (
        <ProjectCreateForm
          clients={clients.map((client) => ({ id: client.id, name: client.name }))}
          currency={workspace.org.currency}
          billingRate={workspace.org.billingRate === null ? "" : String(workspace.org.billingRate)}
          laborRate={workspace.org.laborRate === null ? "" : String(workspace.org.laborRate)}
        />
      )}
    </div>
  );
}
