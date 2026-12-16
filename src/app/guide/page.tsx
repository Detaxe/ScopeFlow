import type { Metadata } from "next";
import Link from "next/link";
import { MarketingHeader } from "@/components/marketing";
import { METHODS } from "@/lib/methods";
import styles from "@/components/landing.module.css";

export const metadata: Metadata = {
  title: "Как считается маржа",
  description: "Какая сумма в ScopeFlow уже выручка, какая только прогноз, и когда маржа не показывается.",
  alternates: { canonical: "/guide" },
};

const TITLES: Record<keyof typeof METHODS, string> = {
  baseline: "Исходная стоимость",
  approvedExtra: "Согласованные дополнительные работы",
  agreed: "Согласованная выручка",
  pending: "Ждёт ответа",
  declined: "Отклонено",
  waived: "Не выставлено",
  unattached: "Бесплатные часы без запроса",
  lost: "Оценка упущенной выручки",
  lostIncomplete: "Когда оценка упущенной выручки скрыта",
  labor: "Оценка себестоимости труда",
  margin: "Маржа",
  billingValue: "Оценка объёма по ставке для клиента",
  billingRisk: "Риск по ставке для клиента",
  laborRisk: "Риск по себестоимости",
  noTime: "Нет часов",
  noLaborRate: "Нет внутренней ставки",
  noBaseline: "Объём ещё не зафиксирован",
  forecast: "Прогноз",
};

export default function GuidePage() {
  return (
    <>
      <MarketingHeader />
      <main className={styles.main}>
        <h1 className={styles.readTitle}>Как считается маржа</h1>
        <p className={styles.lead}>
          На экране проекта у каждой цифры написан тот же способ, что и здесь. Если данных не хватает, вместо суммы
          стоит «Не считается»: пустая ставка не подменяется нулём.
        </p>
        <dl>
          {(Object.keys(TITLES) as Array<keyof typeof METHODS>).map((key) => (
            <div className={styles.entry} key={key}>
              <dt>{TITLES[key]}</dt>
              <dd>{METHODS[key]}</dd>
            </div>
          ))}
        </dl>
        <p>
          <Link href="/signup">Создать организацию</Link>
        </p>
      </main>
    </>
  );
}
