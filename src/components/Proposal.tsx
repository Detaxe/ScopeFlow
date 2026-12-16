import { formatDayImpact, formatHours } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import styles from "./portal.module.css";

export type ProposalBaseline = {
  included: string;
  excluded: string;
  rounds: number;
  amountMinor: number;
  currency: string;
  items: Array<{ kind: string; title: string; description: string }>;
};

export function Proposal({
  organization,
  project,
  version,
  title,
  description,
  amountMinor,
  waivedMinor,
  currency,
  hours,
  days,
  scheduleNote,
  comment,
  complimentary,
  baseline,
  heading = "h2",
}: {
  organization: string;
  project: string;
  version: number;
  title: string;
  description: string;
  amountMinor: number;
  waivedMinor: number;
  currency: string;
  hours: number;
  days: number;
  scheduleNote: string;
  comment: string;
  complimentary: boolean;
  baseline: ProposalBaseline | null;
  heading?: "h1" | "h2";
}) {
  const Title = heading;
  return (
    <article>
      <p className={styles.org}>{organization}</p>
      <Title className={styles.title}>{project}</Title>
      <h2 className={styles.requestTitle}>
        {title}, версия {version}
      </h2>
      {description ? <p className={styles.body}>{description}</p> : null}
      <dl className={styles.figures}>
        <div>
          <dt>{complimentary ? "К оплате" : "Дополнительная стоимость"}</dt>
          <dd>{formatMoney(amountMinor, currency)}</dd>
        </div>
        {complimentary ? (
          <div>
            <dt>Не выставляется</dt>
            <dd>{formatMoney(waivedMinor, currency)}</dd>
          </div>
        ) : null}
        <div>
          <dt>Срок</dt>
          <dd>{formatDayImpact(days)}</dd>
        </div>
        <div>
          <dt>Оценка часов</dt>
          <dd>{formatHours(hours)}</dd>
        </div>
      </dl>
      {scheduleNote ? <p className={styles.note}>{scheduleNote}</p> : null}
      {comment ? (
        <p className={styles.note}>
          <strong>Комментарий. </strong>
          {comment}
        </p>
      ) : null}
      {baseline ? (
        <section className={styles.baseline}>
          <h2>Исходный объём, с которым сравнивается этот запрос</h2>
          <p>
            Зафиксированная стоимость {formatMoney(baseline.amountMinor, baseline.currency)}. Включено раундов
            правок: {baseline.rounds}.
          </p>
          <h3>Входит</h3>
          <p className={styles.body}>{baseline.included}</p>
          <h3>Не входит</h3>
          <p className={styles.body}>{baseline.excluded}</p>
          {baseline.items.length > 0 ? (
            <ul>
              {baseline.items.map((item) => (
                <li key={`${item.kind}-${item.title}`}>
                  {item.title}
                  {item.description ? `. ${item.description}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </article>
  );
}
