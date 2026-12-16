import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/flash";
import { Ledger } from "@/components/Ledger";
import { ProjectFrame } from "@/components/project-frame";
import styles from "@/components/ui.module.css";
import { currentVersion, projectContext } from "@/lib/data";
import { formatDate, formatDateTime, isPastDate } from "@/lib/format";
import { projectFigureRows, riskSentences } from "@/lib/figures";
import { formatRate } from "@/lib/money";
import { PROJECT_STATUS, requestLabel } from "@/lib/labels";

export default async function ProjectSummaryPage({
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
  const { project, client } = data;
  const approvals = new Set(data.approvals.map((item) => item.changeRequestId));
  const open = data.requests.filter((request) => request.status === "draft" || request.status === "pending_approval");
  return (
    <ProjectFrame project={project} clientName={client.name} section="summary">
      <Flash notice={query.notice} />
      <div className={styles.sheet}>
        <div>
          <p>{PROJECT_STATUS[project.status]}</p>
          {project.description ? <p className={styles.prose}>{project.description}</p> : <p className={styles.meta}>Описания нет.</p>}
          <dl className={styles.ledger}>
            <div className={styles.row}>
              <dt>Начало</dt>
              <dd className={styles.figure}>{formatDate(project.startDate)}</dd>
              <dd className={styles.method}>Календарная дата проекта.</dd>
            </div>
            <div className={styles.row}>
              <dt>Завершение</dt>
              <dd className={styles.figure}>{formatDate(project.endDate)}</dd>
              <dd className={styles.method}>
                {isPastDate(project.endDate) && project.status !== "completed" && project.status !== "cancelled"
                  ? "Дата уже прошла. Это факт календаря, не риск бюджета."
                  : "Плановая дата. На маржу сама не влияет."}
              </dd>
            </div>
            <div className={styles.row}>
              <dt>Ставка для клиента</dt>
              <dd className={styles.figure}>{formatRate(project.billingRate, project.currency)}</dd>
              <dd className={styles.method}>Новые записи времени запомнят её. Старые записи хранят свою.</dd>
            </div>
            <div className={styles.row}>
              <dt>Внутренняя ставка</dt>
              <dd className={styles.figure}>{project.laborRate === null ? "Не задана" : formatRate(project.laborRate, project.currency)}</dd>
              <dd className={styles.method}>Клиенту не показывается. Без неё маржа по часам не считается.</dd>
            </div>
            <div className={styles.row}>
              <dt>Раунды правок в исходной фиксации</dt>
              <dd className={styles.figure}>{project.rounds}</dd>
              <dd className={styles.method}>
                {project.baselineLockedAt
                  ? `Зафиксировано ${formatDateTime(project.baselineLockedAt)}.`
                  : "Исходный объём ещё не зафиксирован."}
              </dd>
            </div>
          </dl>
          <div className={styles.actions}>
            {project.isDemo ? null : <Link className={styles.buttonSecondary} href={`/app/projects/${project.id}/edit`}>Изменить проект</Link>}
            {project.isDemo || project.status === "completed" || project.status === "cancelled" ? null : (
              <Link className={styles.button} href={`/app/changes/new?project=${project.id}`}>Новый запрос</Link>
            )}
          </div>
          <section className={styles.section}>
            <h2 className={styles.blockTitle}>Открытые запросы</h2>
            {open.length === 0 ? <p className={styles.empty}>Открытых запросов нет.</p> : (
              <ul className={styles.list}>
                {open.map((request) => {
                  const version = currentVersion(request, data.versions);
                  return (
                    <li key={request.id}>
                      <Link href={`/app/changes/${request.id}`}>{request.title}</Link>
                      <div className={styles.meta}>{requestLabel(request.status, request.isComplimentary, approvals.has(request.id))}{version ? ` · версия ${version.versionNumber}` : ""}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
        <div>
          <Ledger title="Экономика" rows={projectFigureRows(data.economics, project.currency)} />
          {riskSentences(data.economics).length > 0 ? (
            <p className={styles.notice} data-tone="danger">{riskSentences(data.economics).join(" ")}</p>
          ) : null}
          <p><Link href={`/app/projects/${project.id}/profitability`}>Подробный расчёт</Link></p>
        </div>
      </div>
    </ProjectFrame>
  );
}
