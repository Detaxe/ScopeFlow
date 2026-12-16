import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/controls";
import { Flash } from "@/components/flash";
import { ProjectFrame } from "@/components/project-frame";
import { TimeForm } from "@/components/simple-forms";
import styles from "@/components/ui.module.css";
import { deleteTimeAction } from "@/actions/mutations";
import { projectContext } from "@/lib/data";
import { formatDate, formatHours, moscowToday } from "@/lib/format";
import { formatRate } from "@/lib/money";

export default async function TimePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { projectId } = await params;
  const query = await searchParams;
  const data = await projectContext(projectId);
  if (!data.project || !data.client) notFound();
  const project = data.project;
  return (
    <ProjectFrame project={project} clientName={data.client.name} section="time">
      <Flash notice={query.notice} />
      <h2 className={styles.blockTitle}>Списанные часы</h2>
      <p className={styles.lede}>Каждая запись хранит ставки на момент списания. Изменение ставки проекта старые строки не переписывает.</p>
      {project.isDemo || project.status === "cancelled" ? (
        <p className={styles.hint}>{project.isDemo ? "В образец время добавить нельзя." : "В отменённый проект время не списывается."}</p>
      ) : (
        <TimeForm
          projectId={project.id}
          today={moscowToday()}
          requests={data.requests.map((request) => ({ id: request.id, title: request.title }))}
        />
      )}
      {data.time.length === 0 ? <p className={styles.empty}>Записей времени нет. Пока их нет, маржа по труду не считается.</p> : (
        <div className={styles.scroll} tabIndex={0}>
          <table className={styles.table}>
            <caption>Записи</caption>
            <thead>
              <tr>
                <th>Дата</th>
                <th className={styles.num}>Часы</th>
                <th>Ставка для клиента</th>
                <th>Внутренняя ставка</th>
                <th>Пометка</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.time.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    {formatDate(entry.workDate)}
                    {entry.description ? <div className={styles.meta}>{entry.description}</div> : null}
                  </td>
                  <td className={styles.num}>{formatHours(entry.hours)}</td>
                  <td>{formatRate(entry.billingRate, project.currency)}</td>
                  <td>{entry.laborRate === null ? "Нет" : formatRate(entry.laborRate, project.currency)}</td>
                  <td>{entry.isComplimentary ? "Не выставляется" : "В объёме работы"}</td>
                  <td>
                    {project.isDemo ? null : (
                      <ActionForm action={deleteTimeAction}>
                        <input type="hidden" name="entryId" value={entry.id} />
                        <input type="hidden" name="projectId" value={project.id} />
                        <Submit tone="danger" pendingLabel="Удаляю…">Удалить</Submit>
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ProjectFrame>
  );
}
