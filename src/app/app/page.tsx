import Link from "next/link";
import { Flash } from "@/components/flash";
import { Ledger } from "@/components/Ledger";
import styles from "@/components/ui.module.css";
import {
  economicsFor,
  loadChanges,
  loadClients,
  loadProjects,
  loadTime,
  openRequestCount,
  requireWorkspace,
  type Project,
} from "@/lib/data";
import { projectFigureRows, riskSentences, type FigureRow } from "@/lib/figures";
import { isPastDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { PROJECT_STATUS } from "@/lib/labels";
import { sumEconomics } from "@/lib/profitability";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; notice?: string }>;
}) {
  const query = await searchParams;
  const demo = query.scope === "demo";
  const workspace = await requireWorkspace();
  const projects = await loadProjects(workspace.supabase, workspace.org.id, demo);
  const clients = await loadClients(workspace.supabase, workspace.org.id, demo);
  const clientName = new Map(clients.map((client) => [client.id, client.name]));
  const ids = projects.map((project) => project.id);
  const [{ requests, versions }, time] = await Promise.all([
    loadChanges(workspace.supabase, ids),
    loadTime(workspace.supabase, ids),
  ]);
  const rows = projects.map((project) => ({
    project,
    economics: economicsFor(project, requests, versions, time),
  }));
  const book = rows.filter((row) => row.project.status !== "cancelled");
  const active = projects.filter((project) => project.status === "active").length;
  const open = openRequestCount(requests);
  const risks = book.filter((row) => row.economics.riskReasons.length > 0);
  const currencies = [...new Set(book.map((row) => row.project.currency))];

  return (
    <div>
      <Flash notice={query.notice} />
      {demo ? (
        <p className={styles.banner}>
          Это демонстрационные данные. Они не входят в рабочие суммы. Рабочий обзор их не показывает.
        </p>
      ) : null}
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.title}>{demo ? "Образцы" : "Обзор"}</h1>
          <p className={styles.lede}>
            {demo
              ? "Три образца проектов. Суммы ниже посчитаны только по ним."
              : "Суммы ниже — только рабочие проекты. Образцы сюда не входят."}
          </p>
        </div>
        <div className={styles.actions}>
          <Link className={styles.button} href="/app/projects/new">
            Новый проект
          </Link>
        </div>
      </div>
      <nav className={styles.filters} aria-label="Какие данные считать">
        <Link href="/app" aria-current={demo ? undefined : "page"}>
          Рабочие
        </Link>
        <Link href="/app?scope=demo" aria-current={demo ? "page" : undefined}>
          Образцы
        </Link>
      </nav>
      {projects.length === 0 ? (
        <div className={styles.empty}>
          <p>{demo ? "Демонстрационные проекты не загружены." : "Рабочих проектов пока нет."}</p>
          {demo ? (
            <p>
              Загрузить образцы можно в <Link href="/app/settings">настройках</Link>. Они не смешаются с рабочими суммами.
            </p>
          ) : (
            <p>
              Сначала <Link href="/app/clients/new">добавьте клиента</Link>, затем проект и зафиксируйте исходный объём.
            </p>
          )}
        </div>
      ) : (
        <>
          <Ledger
            rows={[
              {
                label: "Активные проекты",
                value: String(active),
                method: "Проекты в статусе «В работе». Пауза, черновик, завершённые и отменённые не входят.",
              },
              {
                label: "Открытые запросы",
                value: String(open),
                method: "Черновики и запросы, которые ждут ответа.",
              },
              {
                label: "Проекты с риском превышения",
                value: String(risks.length),
                method:
                  "Риск есть, только если объём зафиксирован и списаны часы: себестоимость или оценка по ставке для клиента выше согласованной выручки. Просроченная дата сама по себе риском бюджета не считается.",
              },
            ]}
          />
          {currencies.map((currency) => {
            const group = book.filter((row) => row.project.currency === currency);
            const totals = sumEconomics(group.map((row) => row.economics));
            const moneyRows: FigureRow[] = [
              {
                label: "Общая исходная стоимость",
                value: totals.lockedCount === 0 ? "Не считается" : formatMoney(totals.activeBaselineMinor, currency),
                method: `Сумма зафиксированных исходных стоимостей в ${currency}, без отменённых проектов. Незафиксированных в этой валюте: ${totals.unlockedCount}. Это не согласованная выручка.`,
              },
              {
                label: "Согласованная дополнительная выручка",
                value: formatMoney(totals.approvedExtraMinor, currency),
                method: "Суммы текущих версий запросов в статусах «Согласован» и «Сделан».",
              },
              {
                label: "Ждёт согласования",
                value: formatMoney(totals.pendingMinor, currency),
                method: "Прогноз. В выручку и маржу не входит.",
                forecast: true,
              },
              {
                label: "Бесплатные дополнительные работы",
                value: formatMoney(totals.waivedMinor, currency),
                method: "Невыставленная сумма согласованных бесплатных запросов. В выручку не входит.",
              },
            ];
            return <Ledger key={currency} title={currencies.length > 1 ? currency : "Суммы"} rows={moneyRows} />;
          })}
          {risks.length > 0 ? (
            <section className={styles.section}>
              <h2 className={styles.blockTitle}>Где сумма уже не покрывает работу</h2>
              <ul className={styles.list}>
                {risks.map((row) => (
                  <li key={row.project.id}>
                    <Link href={`/app/projects/${row.project.id}`}>{row.project.name}</Link>
                    <div className={styles.meta}>{riskSentences(row.economics).join(" ")}</div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className={styles.section}>
            <div className={styles.scroll} tabIndex={0}>
              <table className={styles.table}>
                <caption>Проекты</caption>
                <thead>
                  <tr>
                    <th>Проект</th>
                    <th>Клиент</th>
                    <th>Статус</th>
                    <th className={styles.num}>Исходная</th>
                    <th className={styles.num}>Согласовано сверху</th>
                    <th className={styles.num}>Ждёт ответа</th>
                    <th>Маржа</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ project, economics }) => (
                    <tr key={project.id}>
                      <td>
                        <Link href={`/app/projects/${project.id}`}>{project.name}</Link>
                        {dateNote(project) ? <div className={styles.meta}>{dateNote(project)}</div> : null}
                      </td>
                      <td>{clientName.get(project.clientId) ?? "Клиент"}</td>
                      <td>{PROJECT_STATUS[project.status]}</td>
                      <td className={styles.num}>
                        {economics.baselineMinor === null ? "Не считается" : formatMoney(economics.baselineMinor, project.currency)}
                      </td>
                      <td className={styles.num}>{formatMoney(economics.approvedExtraMinor, project.currency)}</td>
                      <td className={styles.num}>{formatMoney(economics.pendingMinor, project.currency)}</td>
                      <td>{projectFigureRows(economics, project.currency).find((row) => row.label === "Маржа")?.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function dateNote(project: Project): string | null {
  if (project.status === "completed" || project.status === "cancelled") return null;
  if (!isPastDate(project.endDate)) return null;
  return "Дата завершения уже прошла. Это факт календаря, не риск бюджета.";
}
