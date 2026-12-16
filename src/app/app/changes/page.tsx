import Link from "next/link";
import styles from "@/components/ui.module.css";
import { currentVersion, loadApprovals, loadChanges, loadProjects, requireWorkspace } from "@/lib/data";
import { formatDayImpact } from "@/lib/format";
import { requestLabel } from "@/lib/labels";
import { formatMoney } from "@/lib/money";

export default async function ChangesPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const demo = (await searchParams).scope === "demo";
  const workspace = await requireWorkspace();
  const projects = await loadProjects(workspace.supabase, workspace.org.id, demo);
  const names = new Map(projects.map((project) => [project.id, project]));
  const { requests, versions } = await loadChanges(workspace.supabase, projects.map((project) => project.id));
  const approvals = await loadApprovals(workspace.supabase, projects.map((project) => project.id));
  const decided = new Set(approvals.map((item) => item.changeRequestId));
  return (
    <div>
      {demo ? <p className={styles.banner}>Запросы образцов. В рабочие суммы они не входят.</p> : null}
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.title}>{demo ? "Запросы образцов" : "Запросы"}</h1>
          <p className={styles.lede}>Дополнительная работа, которой не было в зафиксированном объёме.</p>
        </div>
        <Link className={styles.button} href="/app/changes/new">Новый запрос</Link>
      </div>
      <nav className={styles.filters} aria-label="Какие запросы показать">
        <Link href="/app/changes" aria-current={demo ? undefined : "page"}>Рабочие</Link>
        <Link href="/app/changes?scope=demo" aria-current={demo ? "page" : undefined}>Образцы</Link>
      </nav>
      {requests.length === 0 ? (
        <p className={styles.empty}>Запросов нет. Они нужны, когда работа выходит за исходную договорённость.</p>
      ) : (
        <div className={styles.scroll} tabIndex={0}>
          <table className={styles.table}>
            <caption>Дополнительные запросы</caption>
            <thead>
              <tr>
                <th>Запрос</th>
                <th>Проект</th>
                <th>Статус</th>
                <th className={styles.num}>Сумма</th>
                <th>Срок</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => {
                const version = currentVersion(request, versions);
                const project = names.get(request.projectId);
                return (
                  <tr key={request.id}>
                    <td><Link href={`/app/changes/${request.id}`}>{request.title}</Link></td>
                    <td>{project ? <Link href={`/app/projects/${project.id}`}>{project.name}</Link> : "Проект"}</td>
                    <td>{requestLabel(request.status, request.isComplimentary, decided.has(request.id))}</td>
                    <td className={styles.num}>
                      {version ? formatMoney(version.isComplimentary ? version.waivedMinor : version.amountMinor, version.currency) : "—"}
                      {version?.isComplimentary ? <div className={styles.meta}>не выставлено</div> : null}
                    </td>
                    <td>{version ? formatDayImpact(version.days) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
