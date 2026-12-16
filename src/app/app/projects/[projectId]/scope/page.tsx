import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/controls";
import { Flash } from "@/components/flash";
import { ProjectFrame } from "@/components/project-frame";
import { ScopeForm } from "@/components/ScopeForm";
import styles from "@/components/ui.module.css";
import { lockAmendmentAction, lockBaselineAction, startAmendmentAction } from "@/actions/mutations";
import { projectContext, type ScopeItem, type ScopeVersion } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { ITEM_KINDS } from "@/lib/labels";
import { formatMoney, minorToMajorInput } from "@/lib/money";

export default async function ScopePage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { projectId } = await params;
  const query = await searchParams;
  const data = await projectContext(projectId);
  if (!data.project || !data.client) notFound();
  const project = data.project;
  const draft = data.scope.versions.find((version) => version.status === "draft");
  const locked = data.scope.versions.filter((version) => version.status === "locked");
  return (
    <ProjectFrame project={project} clientName={data.client.name} section="scope">
      <Flash notice={query.notice} />
      <h2 className={styles.blockTitle}>Исходный объём и его версии</h2>
      <p className={styles.lede}>
        Первая зафиксированная версия больше не меняется. Следующие версии могут уточнить текст. Цена исходной версии при этом остаётся прежней.
      </p>
      {project.isDemo ? null : draft ? (
        <section className={styles.section}>
          <h2 className={styles.blockTitle}>{draft.versionNumber === 1 ? "Черновик исходного объёма" : `Черновик версии ${draft.versionNumber}`}</h2>
          <ScopeForm
            versionId={draft.id}
            amendment={draft.versionNumber !== 1}
            currency={project.currency}
            defaults={{
              included: draft.included,
              excluded: draft.excluded,
              rounds: String(draft.rounds),
              amount: minorToMajorInput(draft.versionNumber === 1 ? draft.amountMinor : project.baselineMinor ?? draft.amountMinor),
              changeNote: draft.changeNote,
              items: itemsOf(data.scope.items, draft.id),
            }}
          />
          <div className={styles.section}>
            {draft.versionNumber === 1 ? (
              <ActionForm action={lockBaselineAction}>
                <input type="hidden" name="versionId" value={draft.id} />
                <input type="hidden" name="projectId" value={project.id} />
                <p className={styles.hint}>Фиксируется последняя сохранённая версия. Несохранённый текст в полях в неё не попадёт.</p>
                <Submit>Зафиксировать исходный объём</Submit>
              </ActionForm>
            ) : (
              <ActionForm action={lockAmendmentAction}>
                <input type="hidden" name="versionId" value={draft.id} />
                <input type="hidden" name="projectId" value={project.id} />
                <p className={styles.hint}>Фиксируется сохранённый текст. Исходная цена не изменится.</p>
                <Submit>Зафиксировать текстовое изменение</Submit>
              </ActionForm>
            )}
          </div>
        </section>
      ) : (
        <ActionForm action={startAmendmentAction} className={styles.section}>
          <input type="hidden" name="projectId" value={project.id} />
          <p className={styles.hint}>Новая версия копирует последний зафиксированный текст. Исходная версия останется как была.</p>
          <Submit tone="secondary">Начать текстовое изменение</Submit>
        </ActionForm>
      )}
      {locked.map((version) => (
        <VersionView key={version.id} version={version} items={data.scope.items.filter((item) => item.versionId === version.id)} />
      ))}
    </ProjectFrame>
  );
}

function itemsOf(items: ScopeItem[], versionId: string) {
  return items
    .filter((item) => item.versionId === versionId)
    .map((item) => ({ kind: item.kind, title: item.title, description: item.description }));
}

function VersionView({ version, items }: { version: ScopeVersion; items: ScopeItem[] }) {
  return (
    <article className={styles.section}>
      <h2 className={styles.blockTitle}>
        Версия {version.versionNumber}
        {version.isBaseline ? ", исходная" : ""}, зафиксирована
      </h2>
      <p className={styles.meta}>{version.lockedAt ? formatDateTime(version.lockedAt) : ""}</p>
      <p>Сумма {formatMoney(version.amountMinor, version.currency)}. Раундов правок: {version.rounds}.</p>
      {version.changeNote ? <p className={styles.prose}>{version.changeNote}</p> : null}
      <h3>Входит</h3>
      <p className={styles.prose}>{version.included || "Не заполнено"}</p>
      <h3>Не входит</h3>
      <p className={styles.prose}>{version.excluded || "Не заполнено"}</p>
      {items.length > 0 ? (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              {ITEM_KINDS[item.kind]}. {item.title}
              {item.description ? `. ${item.description}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
