"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAction, switchOrganization } from "@/actions/mutations";
import type { Workspace } from "@/lib/data";
import styles from "./ui.module.css";

const LINKS = [
  { href: "/app", label: "Обзор", match: (path: string) => path === "/app" },
  { href: "/app/projects", label: "Проекты", match: (path: string) => path.startsWith("/app/projects") },
  { href: "/app/changes", label: "Запросы", match: (path: string) => path.startsWith("/app/changes") },
  { href: "/app/clients", label: "Клиенты", match: (path: string) => path.startsWith("/app/clients") },
  { href: "/app/settings", label: "Настройки", match: (path: string) => path.startsWith("/app/settings") },
];

export function AppShell({ workspace, children }: { workspace: Workspace; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#content">
        К содержанию
      </a>
      <header className={styles.header}>
        <Link className={styles.word} href="/app">
          ScopeFlow
        </Link>
        <nav className={styles.nav} aria-label="Разделы">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={link.match(path) ? "page" : undefined}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className={styles.account}>
          {workspace.organizations.length > 1 ? (
            <form className={styles.switcher} action={switchOrganization}>
              <label>
                <span className={styles.meta}>Организация</span>
                <select name="organizationId" defaultValue={workspace.org.id}>
                  {workspace.organizations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className={styles.quiet} type="submit">
                Открыть
              </button>
            </form>
          ) : (
            <span className={styles.orgName}>{workspace.org.name}</span>
          )}
          <form action={logoutAction}>
            <button className={styles.quiet} type="submit">
              Выйти
            </button>
          </form>
        </div>
      </header>
      <main id="content" className={styles.main}>
        {children}
      </main>
    </div>
  );
}

