import Link from "next/link";
import { notFound } from "next/navigation";
import styles from "@/components/ui.module.css";
import {
  currentVersion,
  economicsFor,
  loadApprovals,
  loadChanges,
  loadClient,
  loadProjects,
  loadTime,
  requireWorkspace,
} from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { requestLabel } from "@/lib/labels";
import { formatMoney } from "@/lib/money";

export default async function ClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const workspace = await requireWorkspace();
  const client = await loadClient(workspace.supabase, workspace.org.id, clientId);
  if (!client) notFound();
  const projects = (await loadProjects(workspace.supabase, workspace.org.id, client.isDemo)).filter((project) => project.clientId === client.id);
  const ids = projects.map((project) => project.id);
  const [{ requests, versions }, time, approvals] = await Promise.all([
    loadChanges(workspace.supabase, ids),
    loadTime(workspace.supabase, ids),
    loadApprovals(workspace.supabase, ids),
  ]);
  const decided = new Set(approvals.map((item) => item.changeRequestId));
  return (
    <div>
      <p className={styles.back}><Link href={client.isDemo ? "/app/clients?scope=demo" : "/app/clients"}>Все клиенты</Link></p>
      {client.isDemo ? <p className={styles.banner}>Демонстрационный клиент. Его нельзя редактировать, и его суммы не входят в рабочие итоги.</p> : null}
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.title}>{client.name}</h1>
          <p className={styles.lede}>{[client.company, client.email, client.phone].filter(Boolean).join(" · ") || "Контакты не указаны"}</p>
        </div>
        {client.isDemo ? null : <Link className={styles.buttonSecondary} href={`/app/clients/${client.id}/edit`}>Изменить</Link>}
      </div>
      {client.notes ? <p className={styles.prose}>{client.notes}</p> : null}
      <section className={styles.section}>
        <h2 className={styles.blockTitle}>Проекты</h2>
        {projects.length === 0 ? <p className={styles.empty}>Проектов нет.</p> : (
          <ul className={styles.list}>
            {projects.map((project) => {
              const economics = economicsFor(project, requests, versions, time);
              return (
                <li key={project.id}>
                  <Link href={`/app/projects/${project.id}`}>{project.name}</Link>
                  <div className={styles.meta}>
                    Согласованная выручка: {economics.agreedMinor === null ? "не считается" : formatMoney(economics.agreedMinor, project.currency)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className={styles.section}>
        <h2 className={styles.blockTitle}>Запросы</h2>
        {requests.length === 0 ? <p className={styles.empty}>Дополнительных запросов нет.</p> : (
          <ul className={styles.list}>
            {requests.map((request) => {
              const version = currentVersion(request, versions);
              return (
                <li key={request.id}>
                  <Link href={`/app/changes/${request.id}`}>{request.title}</Link>
                  <div className={styles.meta}>
                    {requestLabel(request.status, request.isComplimentary, decided.has(request.id))}
                    {version ? ` · ${formatMoney(version.isComplimentary ? version.waivedMinor : version.amountMinor, version.currency)}` : ""}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className={styles.section}>
        <h2 className={styles.blockTitle}>Согласования</h2>
        {approvals.length === 0 ? <p className={styles.empty}>Ответов по ссылке нет.</p> : (
          <ul className={styles.list}>
            {approvals.map((approval) => (
              <li key={approval.id}>
                {approval.decision === "approved" ? "Согласовано" : "Отклонено"} · {approval.clientName}
                {approval.clientEmail ? ` · ${approval.clientEmail}` : ""} · {formatDateTime(approval.decidedAt)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
