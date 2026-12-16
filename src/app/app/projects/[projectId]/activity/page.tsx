import { notFound } from "next/navigation";
import { ProjectFrame } from "@/components/project-frame";
import styles from "@/components/ui.module.css";
import { loadActivity, projectContext } from "@/lib/data";
import { formatDateTime } from "@/lib/format";

export default async function ActivityPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const data = await projectContext(projectId);
  if (!data.project || !data.client) notFound();
  const events = await loadActivity(data.workspace.supabase, data.project.id);
  return (
    <ProjectFrame project={data.project} clientName={data.client.name} section="activity">
      <h2 className={styles.blockTitle}>История</h2>
      <p className={styles.lede}>События не переписываются. Время показано по Москве.</p>
      {events.length === 0 ? <p className={styles.empty}>Событий пока нет.</p> : (
        <ol className={styles.list}>
          {events.map((event) => (
            <li key={event.id}>
              <div>{event.summary}</div>
              <div className={styles.meta}>{formatDateTime(event.createdAt)} · {event.actorName}</div>
            </li>
          ))}
        </ol>
      )}
    </ProjectFrame>
  );
}
