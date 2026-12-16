import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Proposal, type ProposalBaseline } from "@/components/Proposal";
import { DecisionForm, ViewPing } from "@/components/simple-forms";
import { isSupabaseConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import styles from "@/components/portal.module.css";
import ui from "@/components/ui.module.css";

export const metadata: Metadata = {
  title: "Запрос на дополнительную работу",
  robots: { index: false, follow: false },
};

type PortalRequest = {
  title: string;
  description: string;
  amount_minor: number;
  waived_amount_minor: number;
  currency: string;
  additional_hours: number;
  schedule_impact_days: number;
  schedule_impact_note: string;
  client_comment: string;
  is_complimentary: boolean;
  version_number: number;
};

type PortalPayload = {
  state: "open" | "decided" | "revoked" | "expired" | "invalid";
  fresh?: boolean;
  decision?: "approved" | "declined";
  decided_at?: string;
  client_name?: string;
  organization_name?: string;
  project_name?: string;
  expires_at?: string;
  request?: PortalRequest;
  baseline?: {
    included_summary: string;
    excluded_summary: string;
    revision_rounds: number;
    contract_amount_minor: number;
    currency: string;
    items: Array<{ kind: string; title: string; description: string }>;
  } | null;
};

export default async function ApprovalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  if (!isSupabaseConfigured()) {
    return (
      <main className={styles.page}>
        <h1 className={styles.title}>Ссылка не открывается</h1>
        <p>Страница ответа ещё не подключена к базе. Попросите студию прислать ссылку, когда подключение будет готово.</p>
      </main>
    );
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("preview_approval", { p_token: token });
  if (error) {
    console.error("preview_approval", error.message);
    return (
      <main className={styles.page}>
        <h1 className={styles.title}>Ссылку не удалось открыть</h1>
        <p>Повторите попытку позже или попросите новую ссылку.</p>
      </main>
    );
  }
  const payload = data as PortalPayload;
  if (payload.state === "invalid") notFound();
  const request = payload.request;
  const baseline: ProposalBaseline | null = payload.baseline
    ? {
        included: payload.baseline.included_summary,
        excluded: payload.baseline.excluded_summary,
        rounds: payload.baseline.revision_rounds,
        amountMinor: Number(payload.baseline.contract_amount_minor),
        currency: payload.baseline.currency,
        items: payload.baseline.items ?? [],
      }
    : null;
  return (
    <main className={styles.page}>
      <Link className={styles.mark} href="/">ScopeFlow</Link>
      {payload.state === "open" && request ? <ViewPing token={token} /> : null}
      {payload.state === "revoked" ? (
        <>
          <h1 className={styles.title}>{payload.project_name}</h1>
          <p>Ссылка отозвана. Решение по ней не записывается. Если работа ещё актуальна, попросите новую ссылку.</p>
        </>
      ) : null}
      {payload.state === "expired" ? (
        <>
          <h1 className={styles.title}>{payload.project_name}</h1>
          <p>Срок ссылки прошёл. Решение не записывается. Попросите новую.</p>
        </>
      ) : null}
      {payload.state === "decided" && request ? (
        <>
          <p className={styles.org}>{payload.organization_name}</p>
          <h1 className={styles.title}>{payload.decision === "approved" ? "Согласовано" : "Отклонено"}</h1>
          <p>
            {payload.client_name}
            {payload.decided_at ? ` · ${formatDateTime(payload.decided_at)}` : ""} · версия {request.version_number}
          </p>
          <p>{payload.fresh ? "Ответ записан." : "Этот ответ уже был записан. Повторно он не меняется."}</p>
          <Proposal
            organization={payload.organization_name ?? ""}
            project={payload.project_name ?? ""}
            version={request.version_number}
            title={request.title}
            description={request.description}
            amountMinor={Number(request.amount_minor)}
            waivedMinor={Number(request.waived_amount_minor)}
            currency={request.currency}
            hours={Number(request.additional_hours)}
            days={request.schedule_impact_days}
            scheduleNote={request.schedule_impact_note}
            comment={request.client_comment}
            complimentary={request.is_complimentary}
            baseline={null}
            heading="h2"
          />
        </>
      ) : null}
      {payload.state === "open" && request ? (
        <>
          <Proposal
            organization={payload.organization_name ?? ""}
            project={payload.project_name ?? ""}
            version={request.version_number}
            title={request.title}
            description={request.description}
            amountMinor={Number(request.amount_minor)}
            waivedMinor={Number(request.waived_amount_minor)}
            currency={request.currency}
            hours={Number(request.additional_hours)}
            days={request.schedule_impact_days}
            scheduleNote={request.schedule_impact_note}
            comment={request.client_comment}
            complimentary={request.is_complimentary}
            baseline={baseline}
            heading="h1"
          />
          {payload.expires_at ? <p className={ui.meta}>Ссылка действует до {formatDateTime(payload.expires_at)}.</p> : null}
          <DecisionForm token={token} />
        </>
      ) : null}
      <p className={styles.disclaimer}>
        Это запись в ходе работы: кто ответил, когда и по какой версии. Это не электронная подпись и не договор.
      </p>
    </main>
  );
}
