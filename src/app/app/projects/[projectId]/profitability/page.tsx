import { notFound } from "next/navigation";
import { Ledger } from "@/components/Ledger";
import { ProjectFrame } from "@/components/project-frame";
import { RevenueChart } from "@/components/RevenueChart";
import styles from "@/components/ui.module.css";
import { projectContext } from "@/lib/data";
import { projectFigureRows, riskSentences } from "@/lib/figures";
import { METHODS } from "@/lib/methods";

export default async function ProfitabilityPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const data = await projectContext(projectId);
  if (!data.project || !data.client) notFound();
  const economics = data.economics;
  const showChart = economics.baselineLocked && (economics.agreedMinor !== null || economics.pendingMinor > 0);
  return (
    <ProjectFrame project={data.project} clientName={data.client.name} section="economics">
      <h2 className={styles.blockTitle}>Факт</h2>
      <p className={styles.lede}>{METHODS.forecast} Строка «Ждёт ответа» ниже помечена как прогноз и в маржу не входит.</p>
      <Ledger rows={projectFigureRows(economics, data.project.currency)} />
      {riskSentences(economics).map((sentence) => (
        <p key={sentence} className={styles.notice} data-tone="danger">{sentence}</p>
      ))}
      {showChart ? (
        <section className={styles.section}>
          <h2 className={styles.blockTitle}>Та же раскладка столбиками</h2>
          <p className={styles.chartNote}>Диаграмма повторяет строки выше и для расчёта не нужна. Серый столбик — прогноз.</p>
          <RevenueChart
            agreed={economics.agreedMinor}
            pending={economics.pendingMinor}
            waived={economics.waivedMinor}
            labor={economics.laborMinor}
          />
        </section>
      ) : null}
    </ProjectFrame>
  );
}
