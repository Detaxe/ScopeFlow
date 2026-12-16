import Link from "next/link";
import type { Project } from "@/lib/data";
import styles from "./ui.module.css";

const SECTIONS = [
  { id: "summary", href: "", label: "Сводка" },
  { id: "scope", href: "/scope", label: "Объём" },
  { id: "economics", href: "/profitability", label: "Экономика" },
  { id: "time", href: "/time", label: "Время" },
  { id: "activity", href: "/activity", label: "История" },
] as const;

export function ProjectFrame({
  project,
  clientName,
  section,
  children,
}: {
  project: Project;
  clientName: string;
  section: (typeof SECTIONS)[number]["id"];
  children: React.ReactNode;
}) {
  const base = `/app/projects/${project.id}`;
  const list = project.isDemo ? "/app/projects?scope=demo" : "/app/projects";
  return (
    <div>
      <p className={styles.back}>
        <Link href={list}>Все проекты</Link>
      </p>
      {project.isDemo ? (
        <p className={styles.banner}>
          Это демонстрационный проект. Его нельзя редактировать, и он не входит в рабочие суммы.
        </p>
      ) : null}
      <h1 className={styles.documentTitle}>{project.name}</h1>
      <p className={styles.lede}>
        <Link href={`/app/clients/${project.clientId}`}>{clientName}</Link>
      </p>
      <nav className={styles.subnav} aria-label="Разделы проекта">
        {SECTIONS.map((item) => (
          <Link key={item.id} href={`${base}${item.href}`} aria-current={item.id === section ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}
