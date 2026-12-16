import type { FigureRow } from "@/lib/figures";
import styles from "./ui.module.css";

export function Ledger({ rows, title }: { rows: FigureRow[]; title?: string }) {
  return (
    <section>
      {title ? <h2 className={styles.blockTitle}>{title}</h2> : null}
      <dl className={styles.ledger}>
        {rows.map((row) => (
          <div className={styles.row} key={row.label}>
            <dt>{row.forecast ? `Прогноз. ${row.label}` : row.label}</dt>
            <dd className={styles.figure}>{row.value}</dd>
            <dd className={styles.method}>{row.method}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
