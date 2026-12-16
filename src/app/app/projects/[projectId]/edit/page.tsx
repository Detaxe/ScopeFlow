import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectEditForm } from "@/components/ProjectForm";
import styles from "@/components/ui.module.css";
import { loadClients, projectContext } from "@/lib/data";
import { minorToMajorInput } from "@/lib/money";

export default async function EditProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const data = await projectContext(projectId);
  if (!data.project) notFound();
  if (data.project.isDemo) {
    return (
      <div>
        <p className={styles.back}><Link href={`/app/projects/${data.project.id}`}>К проекту</Link></p>
        <h1 className={styles.title}>Проект не редактируется</h1>
        <p>Демонстрационные записи можно только смотреть или удалить целиком в настройках.</p>
      </div>
    );
  }
  const clients = await loadClients(data.workspace.supabase, data.workspace.org.id, false);
  const project = data.project;
  return (
    <div>
      <p className={styles.back}><Link href={`/app/projects/${project.id}`}>К проекту</Link></p>
      <h1 className={styles.title}>Изменить проект</h1>
      <ProjectEditForm
        projectId={project.id}
        locked={project.baselineLockedAt !== null}
        clients={clients.map((client) => ({ id: client.id, name: client.name }))}
        values={{
          name: project.name,
          description: project.description,
          clientId: project.clientId,
          currency: project.currency as "RUB",
          startDate: project.startDate ?? "",
          endDate: project.endDate ?? "",
          billingRate: String(project.billingRate),
          laborRate: project.laborRate === null ? "" : String(project.laborRate),
          rounds: String(project.rounds),
          status: project.status,
          showBaseline: project.showBaseline,
        }}
      />
      <p className={styles.hint}>Исходная сумма {project.baselineMinor === null ? "ещё не зафиксирована" : minorToMajorInput(project.baselineMinor)} и живёт в объёме, не в этой форме.</p>
    </div>
  );
}
