import Link from "next/link";
import styles from "@/components/ui.module.css";
import { economicsFor, loadChanges, loadClients, loadProjects, loadTime, requireWorkspace } from "@/lib/data";
import { formatMoney } from "@/lib/money";

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  const demo = (await searchParams).scope === "demo";
  const workspace = await requireWorkspace();
  const clients = await loadClients(workspace.supabase, workspace.org.id, demo);
  const projects = await loadProjects(workspace.supabase, workspace.org.id, demo);
  const { requests, versions } = await loadChanges(workspace.supabase, projects.map((project) => project.id));
  const time = await loadTime(workspace.supabase, projects.map((project) => project.id));
  return (
    <div>
      {demo ? <p className={styles.banner}>Клиенты образцов. Они не смешиваются с рабочими.</p> : null}
      <div className={styles.pageHead}>
        <div>
          <h1 className={styles.title}>{demo ? "Клиенты образцов" : "Клиенты"}</h1>
          <p className={styles.lede}>Контакт и сумма зафиксированных проектов. Прогноз сюда не входит.</p>
        </div>
        <Link className={styles.button} href="/app/clients/new">Новый клиент</Link>
      </div>
      <nav className={styles.filters} aria-label="Каких клиентов показать">
        <Link href="/app/clients" aria-current={demo ? undefined : "page"}>Рабочие</Link>
        <Link href="/app/clients?scope=demo" aria-current={demo ? "page" : undefined}>Образцы</Link>
      </nav>
      {clients.length === 0 ? (
        <p className={styles.empty}>{demo ? "Образцов нет." : "Клиентов нет."} {!demo ? <Link href="/app/clients/new">Добавить клиента</Link> : null}</p>
      ) : (
        <div className={styles.scroll} tabIndex={0}>
          <table className={styles.table}>
            <caption>Клиенты</caption>
            <thead>
              <tr>
                <th>Клиент</th>
                <th>Почта</th>
                <th className={styles.num}>Проекты</th>
                <th className={styles.num}>Согласованная выручка</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => {
                const own = projects.filter((project) => project.clientId === client.id);
                const byCurrency = new Map<string, number>();
                let unlocked = 0;
                for (const project of own) {
                  const economics = economicsFor(project, requests, versions, time);
                  if (economics.agreedMinor === null) unlocked += 1;
                  else byCurrency.set(project.currency, (byCurrency.get(project.currency) ?? 0) + economics.agreedMinor);
                }
                const money = [...byCurrency.entries()].map(([currency, amount]) => formatMoney(amount, currency)).join(", ");
                return (
                  <tr key={client.id}>
                    <td>
                      <Link href={`/app/clients/${client.id}`}>{client.name}</Link>
                      {client.company ? <div className={styles.meta}>{client.company}</div> : null}
                    </td>
                    <td>{client.email || "Не указана"}</td>
                    <td className={styles.num}>{own.length}</td>
                    <td className={styles.num}>
                      {money || "Не считается"}
                      {unlocked > 0 ? <div className={styles.meta}>Без фиксации объёма: {unlocked}</div> : null}
                    </td>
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
