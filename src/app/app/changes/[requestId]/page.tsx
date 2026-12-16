import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Submit } from "@/components/controls";
import { ChangeForm } from "@/components/ChangeForm";
import { CopyLink } from "@/components/CopyLink";
import { Flash } from "@/components/flash";
import { ComplimentaryForm, SendForm } from "@/components/simple-forms";
import styles from "@/components/ui.module.css";
import {
  cancelChangeAction,
  completeChangeAction,
  reviseChangeAction,
  withdrawChangeAction,
} from "@/actions/mutations";
import { siteUrl } from "@/lib/config";
import { mapDbError } from "@/lib/errors";
import {
  currentVersion,
  loadApprovals,
  loadChanges,
  loadClient,
  loadLinks,
  loadProject,
  requireWorkspace,
} from "@/lib/data";
import { formatDateTime, formatDayImpact, formatHours } from "@/lib/format";
import { CATEGORIES, INITIATORS, VERSION_STATUS, requestLabel } from "@/lib/labels";
import { formatMoney, minorToMajorInput } from "@/lib/money";

export default async function ChangePage({
  params,
  searchParams,
}: {
  params: Promise<{ requestId: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { requestId } = await params;
  const query = await searchParams;
  const workspace = await requireWorkspace();
  const row = await workspace.supabase
    .from("change_requests")
    .select("*")
    .eq("id", requestId)
    .eq("organization_id", workspace.org.id)
    .maybeSingle();
  if (row.error) throw new Error(mapDbError(row.error.message));
  if (!row.data) notFound();
  const project = await loadProject(workspace.supabase, workspace.org.id, row.data.project_id);
  if (!project) notFound();
  const client = await loadClient(workspace.supabase, workspace.org.id, project.clientId);
  const { requests, versions } = await loadChanges(workspace.supabase, [project.id]);
  const request = requests.find((item) => item.id === requestId);
  if (!request) notFound();
  const version = currentVersion(request, versions);
  const history = versions.filter((item) => item.changeRequestId === request.id).sort((a, b) => b.versionNumber - a.versionNumber);
  const approvals = (await loadApprovals(workspace.supabase, [project.id])).filter((item) => item.changeRequestId === request.id);
  const links = await loadLinks(workspace.supabase, request.id);
  const live = links.find((link) => !link.revokedAt && !link.consumedAt && new Date(link.expiresAt).getTime() > Date.now());
  const editable = !project.isDemo && request.status === "draft" && version?.status === "draft";
  return (
    <div>
      <p className={styles.back}><Link href={project.isDemo ? "/app/changes?scope=demo" : "/app/changes"}>Все запросы</Link></p>
      <Flash notice={query.notice} />
      {project.isDemo ? <p className={styles.banner}>Это запрос образца. Его нельзя менять, и он не входит в рабочие суммы.</p> : null}
      <h1 className={styles.documentTitle}>{request.title}</h1>
      <p className={styles.lede}>
        <Link href={`/app/projects/${project.id}`}>{project.name}</Link>
        {client ? ` · ${client.name}` : ""} · {requestLabel(request.status, request.isComplimentary, approvals.length > 0)}
      </p>
      <dl className={styles.ledger}>
        <div className={styles.row}>
          <dt>Инициатор</dt>
          <dd className={styles.figure}>{INITIATORS[request.initiator]}{request.initiatorName ? `, ${request.initiatorName}` : ""}</dd>
          <dd className={styles.method}>Кто попросил эту работу.</dd>
        </div>
        <div className={styles.row}>
          <dt>Категория</dt>
          <dd className={styles.figure}>{CATEGORIES[request.category as keyof typeof CATEGORIES] ?? request.category}</dd>
          <dd className={styles.method}>Для разбора, не для расчёта денег.</dd>
        </div>
      </dl>
      {version?.internalNote ? (
        <p className={styles.notice}><strong>Не уходит клиенту. </strong>{version.internalNote}</p>
      ) : null}
      {editable && version ? (
        <section className={styles.section}>
          <h2 className={styles.blockTitle}>Черновик</h2>
          <ChangeForm
            versionId={version.id}
            projects={[{ id: project.id, name: project.name }]}
            rates={{ [project.id]: { billingRate: project.billingRate, currency: project.currency } }}
            defaults={{
              projectId: project.id,
              title: version.title,
              description: version.description,
              initiator: request.initiator,
              initiatorName: request.initiatorName,
              category: request.category as "feature" | "revision_overage" | "content" | "integration" | "design" | "out_of_scope_fix" | "timeline" | "other",
              hours: String(version.hours),
              amount: minorToMajorInput(version.amountMinor),
              waived: minorToMajorInput(version.waivedMinor),
              days: String(version.days),
              scheduleNote: version.scheduleNote,
              clientComment: version.clientComment,
              internalNote: version.internalNote,
              complimentary: version.isComplimentary,
            }}
          />
          <div className={styles.section}>
            <SendForm versionId={version.id} requestId={request.id} disabled={project.baselineLockedAt === null} />
          </div>
          {version.isComplimentary ? (
            <div className={styles.section}>
              <ComplimentaryForm versionId={version.id} requestId={request.id} />
            </div>
          ) : null}
        </section>
      ) : null}
      {request.status === "pending_approval" && live && !project.isDemo ? (
        <section className={styles.section}>
          <h2 className={styles.blockTitle}>Ссылка для клиента</h2>
          <CopyLink href={`${siteUrl()}/approve/${live.token}`} />
          <p className={styles.meta}>Действует до {formatDateTime(live.expiresAt)}. Открытий: {live.viewCount}.</p>
          <ActionForm action={withdrawChangeAction}>
            <input type="hidden" name="requestId" value={request.id} />
            <p className={styles.hint}>Отзыв гасит ссылку и возвращает запрос в черновик новой версии. Отправленная версия остаётся в истории.</p>
            <Submit tone="secondary">Отозвать ссылку</Submit>
          </ActionForm>
        </section>
      ) : null}
      {!project.isDemo && (request.status === "approved" || request.status === "declined") ? (
        <div className={styles.actions}>
          {request.status === "approved" ? (
            <ActionForm action={completeChangeAction}>
              <input type="hidden" name="requestId" value={request.id} />
              <Submit>Отметить сделанным</Submit>
            </ActionForm>
          ) : null}
          <ActionForm action={reviseChangeAction}>
            <input type="hidden" name="requestId" value={request.id} />
            <Submit tone="secondary">Новая версия условий</Submit>
          </ActionForm>
        </div>
      ) : null}
      {!project.isDemo && request.status !== "completed" && request.status !== "cancelled" ? (
        <div className={styles.section}>
          <ActionForm action={cancelChangeAction}>
            <input type="hidden" name="requestId" value={request.id} />
            <p className={styles.hint}>Отмена убирает запрос из выручки. Если клиент ещё не ответил, ссылка перестанет действовать.</p>
            <Submit tone="danger">Отменить запрос</Submit>
          </ActionForm>
        </div>
      ) : null}
      <section className={styles.section}>
        <h2 className={styles.blockTitle}>Версии</h2>
        {history.map((item) => (
          <article className={styles.version} key={item.id}>
            <h3>Версия {item.versionNumber} · {VERSION_STATUS[item.status]}</h3>
            <p>{item.isComplimentary ? `Не выставлено ${formatMoney(item.waivedMinor, item.currency)}` : formatMoney(item.amountMinor, item.currency)} · {formatHours(item.hours)} · {formatDayImpact(item.days)}</p>
            {item.lockedAt ? <p className={styles.meta}>Зафиксирована {formatDateTime(item.lockedAt)}</p> : null}
            {item.description ? <p className={styles.prose}>{item.description}</p> : null}
          </article>
        ))}
      </section>
      <section className={styles.section}>
        <h2 className={styles.blockTitle}>Ответы клиента</h2>
        {approvals.length === 0 ? <p className={styles.empty}>Ответа по ссылке ещё нет. Бесплатная работа, зафиксированная студией, ответа клиента не требует.</p> : (
          <ul className={styles.list}>
            {approvals.map((approval) => (
              <li key={approval.id}>
                {approval.decision === "approved" ? "Согласовано" : "Отклонено"} · {approval.clientName}
                {approval.clientEmail ? ` · ${approval.clientEmail}` : ""} · {formatDateTime(approval.decidedAt)}
                {approval.comment ? <div className={styles.prose}>{approval.comment}</div> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

