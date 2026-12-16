import Link from "next/link";
import { ChangeForm } from "@/components/ChangeForm";
import styles from "@/components/ui.module.css";
import { loadProjects, requireWorkspace } from "@/lib/data";

export default async function NewChangePage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const query = await searchParams;
  const workspace = await requireWorkspace();
  const projects = (await loadProjects(workspace.supabase, workspace.org.id, false)).filter(
    (project) => project.status !== "completed" && project.status !== "cancelled",
  );
  const selected = projects.find((project) => project.id === query.project) ?? projects[0];
  return (
    <div>
      <p className={styles.back}><Link href="/app/changes">Все запросы</Link></p>
      <h1 className={styles.title}>Новый запрос</h1>
      <p className={styles.lede}>Черновик можно править. После отправки клиенту эта версия фиксируется.</p>
      {projects.length === 0 ? (
        <p className={styles.empty}>Нет открытого рабочего проекта. <Link href="/app/projects/new">Создать проект</Link></p>
      ) : selected ? (
        <ChangeForm
          projects={projects.map((project) => ({ id: project.id, name: project.name }))}
          rates={Object.fromEntries(projects.map((project) => [project.id, { billingRate: project.billingRate, currency: project.currency }]))}
          defaults={{
            projectId: selected.id,
            title: "",
            description: "",
            initiator: "client",
            initiatorName: "",
            category: "feature",
            hours: "",
            amount: "",
            waived: "",
            days: "0",
            scheduleNote: "",
            clientComment: "",
            internalNote: "",
            complimentary: false,
          }}
        />
      ) : null}
    </div>
  );
}
