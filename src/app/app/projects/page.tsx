import Link from "next/link";
import styles from "@/components/ui.module.css";
import { economicsFor, loadChanges, loadClients, loadProjects, loadTime, requireWorkspace } from "@/lib/data";
import { formatMoney } from "@/lib/money";
import { PROJECT_STATUS } from "@/lib/labels";
import { formatPercent } from "@/lib/format";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const demo = (await searchParams).scope === "demo";
  const workspace = await requireWorkspace();
  const projects = await loadProjects(workspace.supabase, workspace.org.id, demo);
  const clients = await loadClients(workspace.supabase, workspace.org.id, demo);
  const names = new Map(clients.map((client) => [client.id, client.name]));
  const ids = projects.map((project) => project.id);
  const [{ requests, versions }, time] = await Promise.all([
    loadChanges(workspace.supabase, ids),
    loadTime(workspace.supabase, ids),
  ]);
  return (
    <div>
      {demo ? <p className={styles.banner}>Список образцов. Эти проекты не входят в рабочий обзор.</p> : null}
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.title}>{demo ? "Образцы проектов" : "Проекты"}</h1>
          <p className={styles.lede}>Фиксированная стоимость, исходный объём и то, что к нему прибавилось.</p>
        </div>
        <Link className={styles.button} href="/app/projects/new">Новый проект</Link>
      </div>
      <nav className={styles.filters} aria-label="Какие проекты показать">
        <Link href="/app/projects" aria-current={demo ? undefined : "page"}>Рабочие</Link>
        <Link href="/app/projects?scope=demo" aria-current={demo ? "page" : undefined}>Образцы</Link>
      </nav>
      {projects.length === 0 ? (
        <p className={styles.empty}>
          {demo ? "Образцов нет. Их можно загрузить в настройках." : "Проектов нет. Сначала нужен клиент, затем проект."}{" "}
          {!demo ? <Link href="/app/clients/new">Добавить клиента</Link> : <Link href="/app/settings">Открыть настройки</Link>}
        </p>
      ) : (
        <div className={styles.scroll} tabIndex={0}>
          <table className={styles.table}>
            <caption>Проекты организации</caption>
            <thead>
              <tr>
                <th>Проект</th>
                <th>Клиент</th>
                <th>Статус</th>
                <th className={styles.num}>Исходная стоимость</th>
                <th className={styles.num}>Маржа</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((project) => {
                const economics = economicsFor(project, requests, versions, time);
                return (
                  <tr key={project.id}>
                    <td><Link href={`/app/projects/${project.id}`}>{project.name}</Link></td>
                    <td>{names.get(project.clientId) ?? "Клиент"}</td>
                    <td>{PROJECT_STATUS[project.status]}</td>
                    <td className={styles.num}>
                      {project.baselineMinor === null ? "Не зафиксирована" : formatMoney(project.baselineMinor, project.currency)}
                    </td>
                    <td className={styles.num}>{economics.margin === null ? "Не считается" : formatPercent(economics.margin)}</td>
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
