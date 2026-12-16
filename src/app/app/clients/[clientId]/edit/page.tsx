import Link from "next/link";
import { notFound } from "next/navigation";
import { ClientForm } from "@/components/simple-forms";
import styles from "@/components/ui.module.css";
import { loadClient, requireWorkspace } from "@/lib/data";

export default async function EditClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const workspace = await requireWorkspace();
  const client = await loadClient(workspace.supabase, workspace.org.id, clientId);
  if (!client) notFound();
  if (client.isDemo) {
    return (
      <div>
        <p className={styles.back}><Link href={`/app/clients/${client.id}`}>К клиенту</Link></p>
        <h1 className={styles.title}>Клиент не редактируется</h1>
        <p>Демонстрационные записи можно удалить целиком в настройках.</p>
      </div>
    );
  }
  return (
    <div>
      <p className={styles.back}><Link href={`/app/clients/${client.id}`}>К клиенту</Link></p>
      <h1 className={styles.title}>Изменить клиента</h1>
      <ClientForm
        mode="edit"
        defaults={{
          clientId: client.id,
          name: client.name,
          company: client.company,
          email: client.email,
          phone: client.phone,
          notes: client.notes,
        }}
      />
    </div>
  );
}
