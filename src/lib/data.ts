import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "./config";
import { mapDbError } from "./errors";
import { projectEconomics, type ChangeSnapshot, type Economics, type TimeSnapshot } from "./profitability";
import { createClient } from "./supabase/server";

export type Db = Awaited<ReturnType<typeof createClient>>;

export type Role = "owner" | "admin" | "member";

export type Workspace = {
  user: { id: string; email: string };
  profile: { fullName: string; email: string };
  org: {
    id: string;
    name: string;
    currency: string;
    billingRate: number | null;
    laborRate: number | null;
    role: Role;
  };
  organizations: Array<{ id: string; name: string; role: Role }>;
};

type ProjectRow = {
  id: string;
  organization_id: string;
  client_id: string;
  name: string;
  description: string;
  status: "draft" | "active" | "on_hold" | "completed" | "cancelled";
  currency: string;
  start_date: string | null;
  end_date: string | null;
  billing_rate: number | string;
  labor_cost_rate: number | string | null;
  included_revision_rounds: number;
  show_baseline_to_client: boolean;
  baseline_amount_minor: number | string | null;
  baseline_locked_at: string | null;
  baseline_scope_version_id: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
};

export type Project = {
  id: string;
  organizationId: string;
  clientId: string;
  name: string;
  description: string;
  status: ProjectRow["status"];
  currency: string;
  startDate: string | null;
  endDate: string | null;
  billingRate: number;
  laborRate: number | null;
  rounds: number;
  showBaseline: boolean;
  baselineMinor: number | null;
  baselineLockedAt: string | null;
  baselineVersionId: string | null;
  isDemo: boolean;
};

export type Client = {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  notes: string;
  isDemo: boolean;
};

export type ScopeVersion = {
  id: string;
  projectId: string;
  versionNumber: number;
  status: "draft" | "locked";
  isBaseline: boolean;
  included: string;
  excluded: string;
  rounds: number;
  amountMinor: number;
  changeNote: string;
  currency: string;
  lockedAt: string | null;
};

export type ScopeItem = {
  id: string;
  versionId: string;
  kind: "task" | "deliverable";
  title: string;
  description: string;
  sortOrder: number;
};

export type ChangeRequest = {
  id: string;
  projectId: string;
  title: string;
  status: ChangeSnapshot["status"];
  initiator: "client" | "studio";
  initiatorName: string;
  category: string;
  isComplimentary: boolean;
  currentVersionId: string | null;
  isDemo: boolean;
  createdAt: string;
};

export type ChangeVersion = {
  id: string;
  changeRequestId: string;
  projectId: string;
  versionNumber: number;
  status: "draft" | "sent" | "superseded" | "approved" | "declined";
  title: string;
  description: string;
  hours: number;
  amountMinor: number;
  waivedMinor: number;
  currency: string;
  days: number;
  scheduleNote: string;
  clientComment: string;
  internalNote: string;
  isComplimentary: boolean;
  lockedAt: string | null;
  createdAt: string;
};

export type Approval = {
  id: string;
  changeRequestId: string;
  versionId: string;
  decision: "approved" | "declined";
  decidedAt: string;
  clientName: string;
  clientEmail: string;
  comment: string;
};

export type ApprovalLink = {
  id: string;
  changeRequestId: string;
  versionId: string;
  token: string;
  expiresAt: string;
  revokedAt: string | null;
  consumedAt: string | null;
  viewCount: number;
  lastViewedAt: string | null;
};

export type TimeEntry = {
  id: string;
  projectId: string;
  changeRequestId: string | null;
  hours: number;
  workDate: string;
  description: string;
  isComplimentary: boolean;
  billingRate: number;
  laborRate: number | null;
};

export type Activity = {
  id: string;
  projectId: string | null;
  changeRequestId: string | null;
  actorType: string;
  actorName: string;
  eventType: string;
  summary: string;
  createdAt: string;
};

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function numOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = num(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function fail(error: { message: string } | null): asserts error is null {
  if (error) throw new Error(mapDbError(error.message));
}

export function normalizeProject(row: ProjectRow): Project {
  return {
    id: row.id,
    organizationId: row.organization_id,
    clientId: row.client_id,
    name: row.name,
    description: row.description,
    status: row.status,
    currency: row.currency,
    startDate: row.start_date,
    endDate: row.end_date,
    billingRate: num(row.billing_rate),
    laborRate: numOrNull(row.labor_cost_rate),
    rounds: row.included_revision_rounds,
    showBaseline: row.show_baseline_to_client,
    baselineMinor: numOrNull(row.baseline_amount_minor),
    baselineLockedAt: row.baseline_locked_at,
    baselineVersionId: row.baseline_scope_version_id,
    isDemo: row.is_demo,
  };
}

export async function requireWorkspace(): Promise<Workspace & { supabase: Db }> {
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");
  const user = data.user;

  const membershipResult = await supabase
    .from("organization_members")
    .select("role, organization_id, organizations(id, name, slug, default_currency, default_billing_rate, default_labor_cost_rate)")
    .eq("user_id", user.id);
  fail(membershipResult.error);

  const memberships = (membershipResult.data ?? []) as unknown as Array<{
    role: Role;
    organization_id: string;
    organizations: {
      id: string;
      name: string;
      default_currency: string;
      default_billing_rate: number | string | null;
      default_labor_cost_rate: number | string | null;
    } | null;
  }>;
  if (memberships.length === 0) redirect("/onboarding");

  const cookie = (await cookies()).get("sf-org")?.value;
  const current = memberships.find((item) => item.organization_id === cookie) ?? memberships[0];
  const organization = current.organizations;
  if (!organization) redirect("/onboarding");

  const profileResult = await supabase.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle();
  fail(profileResult.error);

  return {
    supabase,
    user: { id: user.id, email: user.email ?? "" },
    profile: {
      fullName: profileResult.data?.full_name ?? "",
      email: profileResult.data?.email ?? user.email ?? "",
    },
    org: {
      id: organization.id,
      name: organization.name,
      currency: organization.default_currency,
      billingRate: numOrNull(organization.default_billing_rate),
      laborRate: numOrNull(organization.default_labor_cost_rate),
      role: current.role,
    },
    organizations: memberships.flatMap((item) =>
      item.organizations ? [{ id: item.organizations.id, name: item.organizations.name, role: item.role }] : [],
    ),
  };
}

export async function loadClients(supabase: Db, orgId: string, demo: boolean): Promise<Client[]> {
  const result = await supabase
    .from("clients")
    .select("id, name, company, email, phone, notes, is_demo")
    .eq("organization_id", orgId)
    .eq("is_demo", demo)
    .order("name");
  fail(result.error);
  return (result.data ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    company: row.company,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    isDemo: row.is_demo,
  }));
}

export async function loadProjects(supabase: Db, orgId: string, demo: boolean): Promise<Project[]> {
  const result = await supabase
    .from("projects")
    .select("*")
    .eq("organization_id", orgId)
    .eq("is_demo", demo)
    .order("updated_at", { ascending: false });
  fail(result.error);
  return ((result.data ?? []) as ProjectRow[]).map(normalizeProject);
}

export async function loadProject(supabase: Db, orgId: string, projectId: string): Promise<Project | null> {
  const result = await supabase.from("projects").select("*").eq("id", projectId).eq("organization_id", orgId).maybeSingle();
  fail(result.error);
  return result.data ? normalizeProject(result.data as ProjectRow) : null;
}

export async function loadScope(supabase: Db, projectId: string): Promise<{ versions: ScopeVersion[]; items: ScopeItem[] }> {
  const [versions, items] = await Promise.all([
    supabase.from("scope_versions").select("*").eq("project_id", projectId).order("version_number"),
    supabase.from("scope_items").select("*").eq("project_id", projectId).order("sort_order"),
  ]);
  fail(versions.error);
  fail(items.error);
  return {
    versions: (versions.data ?? []).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      versionNumber: row.version_number,
      status: row.status,
      isBaseline: row.is_baseline,
      included: row.included_summary,
      excluded: row.excluded_summary,
      rounds: row.revision_rounds,
      amountMinor: num(row.contract_amount_minor),
      changeNote: row.change_note,
      currency: row.currency,
      lockedAt: row.locked_at,
    })),
    items: (items.data ?? []).map((row) => ({
      id: row.id,
      versionId: row.scope_version_id,
      kind: row.kind,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
    })),
  };
}

export async function loadChanges(supabase: Db, projectIds: string[]): Promise<{ requests: ChangeRequest[]; versions: ChangeVersion[] }> {
  if (projectIds.length === 0) return { requests: [], versions: [] };
  const [requests, versions] = await Promise.all([
    supabase.from("change_requests").select("*").in("project_id", projectIds).order("updated_at", { ascending: false }),
    supabase.from("change_request_versions").select("*").in("project_id", projectIds).order("version_number"),
  ]);
  fail(requests.error);
  fail(versions.error);
  return {
    requests: (requests.data ?? []).map(normalizeRequest),
    versions: (versions.data ?? []).map(normalizeVersion),
  };
}

function normalizeRequest(row: {
  id: string;
  project_id: string;
  title: string;
  status: ChangeRequest["status"];
  initiator: ChangeRequest["initiator"];
  initiator_name: string;
  category: string;
  is_complimentary: boolean;
  current_version_id: string | null;
  is_demo: boolean;
  created_at: string;
}): ChangeRequest {
  return {
    id: row.id,
    projectId: row.project_id,
    title: row.title,
    status: row.status,
    initiator: row.initiator,
    initiatorName: row.initiator_name,
    category: row.category,
    isComplimentary: row.is_complimentary,
    currentVersionId: row.current_version_id,
    isDemo: row.is_demo,
    createdAt: row.created_at,
  };
}

function normalizeVersion(row: {
  id: string;
  change_request_id: string;
  project_id: string;
  version_number: number;
  status: ChangeVersion["status"];
  title: string;
  description: string;
  additional_hours: number | string;
  amount_minor: number | string;
  waived_amount_minor: number | string;
  currency: string;
  schedule_impact_days: number;
  schedule_impact_note: string;
  client_comment: string;
  internal_note: string;
  is_complimentary: boolean;
  locked_at: string | null;
  created_at: string;
}): ChangeVersion {
  return {
    id: row.id,
    changeRequestId: row.change_request_id,
    projectId: row.project_id,
    versionNumber: row.version_number,
    status: row.status,
    title: row.title,
    description: row.description,
    hours: num(row.additional_hours),
    amountMinor: num(row.amount_minor),
    waivedMinor: num(row.waived_amount_minor),
    currency: row.currency,
    days: row.schedule_impact_days,
    scheduleNote: row.schedule_impact_note,
    clientComment: row.client_comment,
    internalNote: row.internal_note,
    isComplimentary: row.is_complimentary,
    lockedAt: row.locked_at,
    createdAt: row.created_at,
  };
}

export async function loadTime(supabase: Db, projectIds: string[]): Promise<TimeEntry[]> {
  if (projectIds.length === 0) return [];
  const result = await supabase.from("time_entries").select("*").in("project_id", projectIds).order("work_date", { ascending: false });
  fail(result.error);
  return (result.data ?? []).map((row) => ({
    id: row.id,
    projectId: row.project_id,
    changeRequestId: row.change_request_id,
    hours: num(row.hours),
    workDate: row.work_date,
    description: row.description,
    isComplimentary: row.is_complimentary,
    billingRate: num(row.billing_rate_snapshot),
    laborRate: numOrNull(row.labor_cost_rate_snapshot),
  }));
}

export async function loadApprovals(supabase: Db, projectIds: string[]): Promise<Approval[]> {
  if (projectIds.length === 0) return [];
  const result = await supabase.from("approvals").select("*").in("project_id", projectIds).order("decided_at", { ascending: false });
  fail(result.error);
  return (result.data ?? []).map((row) => ({
    id: row.id,
    changeRequestId: row.change_request_id,
    versionId: row.change_request_version_id,
    decision: row.decision,
    decidedAt: row.decided_at,
    clientName: row.client_name,
    clientEmail: row.client_email,
    comment: row.comment,
  }));
}

export async function loadLinks(supabase: Db, changeRequestId: string): Promise<ApprovalLink[]> {
  const result = await supabase
    .from("approval_links")
    .select("*")
    .eq("change_request_id", changeRequestId)
    .order("created_at", { ascending: false });
  fail(result.error);
  return (result.data ?? []).map((row) => ({
    id: row.id,
    changeRequestId: row.change_request_id,
    versionId: row.change_request_version_id,
    token: row.token,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    consumedAt: row.consumed_at,
    viewCount: row.view_count,
    lastViewedAt: row.last_viewed_at,
  }));
}

export async function loadActivity(supabase: Db, projectId: string): Promise<Activity[]> {
  const result = await supabase
    .from("activity_logs")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(200);
  fail(result.error);
  return (result.data ?? []).map((row) => ({
    id: row.id,
    projectId: row.project_id,
    changeRequestId: row.change_request_id,
    actorType: row.actor_type,
    actorName: row.actor_name,
    eventType: row.event_type,
    summary: row.summary,
    createdAt: row.created_at,
  }));
}

export function economicsFor(
  project: Project,
  requests: ChangeRequest[],
  versions: ChangeVersion[],
  time: TimeEntry[],
): Economics {
  const byId = new Map(versions.map((version) => [version.id, version]));
  const changes: ChangeSnapshot[] = requests
    .filter((request) => request.projectId === project.id)
    .flatMap((request) => {
      const version = request.currentVersionId ? byId.get(request.currentVersionId) : undefined;
      if (!version) return [];
      return [
        {
          id: request.id,
          status: request.status,
          amountMinor: version.amountMinor,
          waivedAmountMinor: version.waivedMinor,
          additionalHours: version.hours,
          isComplimentary: version.isComplimentary,
        },
      ];
    });
  const entries: TimeSnapshot[] = time
    .filter((entry) => entry.projectId === project.id)
    .map((entry) => ({
      hours: entry.hours,
      isComplimentary: entry.isComplimentary,
      billingRate: entry.billingRate,
      laborCostRate: entry.laborRate,
      changeRequestId: entry.changeRequestId,
    }));
  return projectEconomics({
    baselineLocked: project.baselineLockedAt !== null,
    baselineMinor: project.baselineMinor,
    changes,
    time: entries,
  });
}

export function currentVersion(request: ChangeRequest, versions: ChangeVersion[]): ChangeVersion | undefined {
  return versions.find((version) => version.id === request.currentVersionId);
}

export async function loadClient(supabase: Db, orgId: string, clientId: string): Promise<Client | null> {
  const result = await supabase
    .from("clients")
    .select("id, name, company, email, phone, notes, is_demo")
    .eq("organization_id", orgId)
    .eq("id", clientId)
    .maybeSingle();
  fail(result.error);
  if (!result.data) return null;
  const row = result.data;
  return {
    id: row.id,
    name: row.name,
    company: row.company,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    isDemo: row.is_demo,
  };
}

export async function projectContext(projectId: string) {
  const workspace = await requireWorkspace();
  const project = await loadProject(workspace.supabase, workspace.org.id, projectId);
  if (!project) return { workspace, project: null };
  const [client, scope, changes, time, approvals] = await Promise.all([
    loadClient(workspace.supabase, workspace.org.id, project.clientId),
    loadScope(workspace.supabase, project.id),
    loadChanges(workspace.supabase, [project.id]),
    loadTime(workspace.supabase, [project.id]),
    loadApprovals(workspace.supabase, [project.id]),
  ]);
  return {
    workspace,
    project,
    client,
    scope,
    ...changes,
    time,
    approvals,
    economics: economicsFor(project, changes.requests, changes.versions, time),
  };
}

export function openRequestCount(requests: ChangeRequest[]): number {
  return requests.filter((request) => request.status === "draft" || request.status === "pending_approval").length;
}
