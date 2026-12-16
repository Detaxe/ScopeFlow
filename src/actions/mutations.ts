"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured, siteUrl } from "@/lib/config";
import { mapAuthError, mapDbError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import {
  changeSchema,
  clientSchema,
  decisionSchema,
  loginSchema,
  organizationSchema,
  projectCreateSchema,
  projectEditSchema,
  readChange,
  readClient,
  readOrganization,
  readProjectCreate,
  readProjectEdit,
  readScope,
  scopeSchema,
  signupSchema,
  type ActionResult,
} from "@/lib/validation";

function issue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Проверьте поля формы.";
}

function refreshApp() {
  revalidatePath("/app", "layout");
}

async function db() {
  if (!isSupabaseConfigured()) return null;
  return createClient();
}

async function call<T>(name: string, args: Record<string, unknown>): Promise<ActionResult<T>> {
  const supabase = await db();
  if (!supabase) {
    return { ok: false, error: "База не подключена. Добавьте адрес проекта и anon-ключ Supabase." };
  }
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    console.error(name, error.message);
    return { ok: false, error: mapDbError(error.message) };
  }
  return { ok: true, data: data as T };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

async function actingOrg(): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const supabase = await db();
  if (!supabase) return { ok: false, error: "База не подключена. Добавьте адрес проекта и anon-ключ Supabase." };
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, error: "Нужно войти в аккаунт." };
  const id = (await cookies()).get("sf-org")?.value ?? "";
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Организация не выбрана." };
  const member = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", data.user.id)
    .eq("organization_id", id)
    .maybeSingle();
  if (member.error || !member.data) return { ok: false, error: "Недостаточно прав для этой организации." };
  return { ok: true, id };
}

export async function signupAction(_prev: ActionResult<string> | undefined, formData: FormData): Promise<ActionResult<string>> {
  const parsed = signupSchema.safeParse({
    fullName: text(formData, "fullName"),
    email: text(formData, "email"),
    password: text(formData, "password"),
  });
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const supabase = await db();
  if (!supabase) return { ok: false, error: "База не подключена. Добавьте адрес проекта и anon-ключ Supabase." };
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${siteUrl()}/auth/callback`,
    },
  });
  if (error) {
    console.error("signup", error.message);
    return { ok: false, error: mapAuthError(error.message) };
  }
  if (!data.session) return { ok: true, data: "confirm" };
  redirect("/onboarding");
}

export async function loginAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({
    email: text(formData, "email"),
    password: text(formData, "password"),
  });
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const supabase = await db();
  if (!supabase) return { ok: false, error: "База не подключена. Добавьте адрес проекта и anon-ключ Supabase." };
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    console.error("login", error.message);
    return { ok: false, error: mapAuthError(error.message) };
  }
  redirect("/app");
}

export async function logoutAction() {
  const supabase = await db();
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}

export async function switchOrganization(formData: FormData) {
  const id = text(formData, "organizationId");
  if (!z.string().uuid().safeParse(id).success) redirect("/app");
  const supabase = await db();
  if (!supabase) redirect("/login");
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");
  const member = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userData.user.id)
    .eq("organization_id", id)
    .maybeSingle();
  if (!member.data) redirect("/app");
  const jar = await cookies();
  jar.set("sf-org", id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
  redirect("/app");
}

export async function createOrganizationAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = organizationSchema.safeParse({
    name: text(formData, "name"),
    currency: text(formData, "currency"),
    billingRate: text(formData, "billingRate"),
    laborRate: text(formData, "laborRate"),
  });
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const read = readOrganization(parsed.data);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const result = await call<string>("create_organization", {
    p_name: read.value.name,
    p_currency: read.value.currency,
    p_billing_rate: read.value.billing,
    p_labor_rate: read.value.labor,
  });
  if (!result.ok || !result.data) return result.ok ? { ok: false, error: "Организация не создана." } : result;
  const jar = await cookies();
  jar.set("sf-org", result.data, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
  });
  redirect("/app");
}

export async function updateOrganizationAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = organizationSchema.safeParse({
    name: text(formData, "name"),
    currency: text(formData, "currency"),
    billingRate: text(formData, "billingRate"),
    laborRate: text(formData, "laborRate"),
  });
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const read = readOrganization(parsed.data);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const org = await actingOrg();
  if (!org.ok) return org;
  const result = await call("update_organization", {
    p_org: org.id,
    p_name: read.value.name,
    p_currency: read.value.currency,
    p_billing_rate: read.value.billing,
    p_labor_rate: read.value.labor,
  });
  if (!result.ok) return result;
  refreshApp();
  redirect("/app/settings?notice=saved");
}

export async function updateProfileAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const name = text(formData, "fullName").trim();
  if (name.length < 2 || name.length > 120) return { ok: false, error: "Укажите имя от 2 до 120 символов." };
  const result = await call("update_profile", { p_full_name: name });
  if (!result.ok) return result;
  refreshApp();
  redirect("/app/settings?notice=saved");
}

export async function addMemberAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const email = text(formData, "email").trim();
  const role = text(formData, "role");
  if (!z.string().email().safeParse(email).success) return { ok: false, error: "Проверьте почту." };
  if (role !== "admin" && role !== "member") return { ok: false, error: "Роль может быть администратор или участник." };
  const org = await actingOrg();
  if (!org.ok) return org;
  const result = await call("add_organization_member", { p_org: org.id, p_email: email, p_role: role });
  if (!result.ok) return result;
  refreshApp();
  redirect("/app/settings?notice=member");
}

export async function removeMemberAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const org = await actingOrg();
  if (!org.ok) return org;
  const userId = text(formData, "userId");
  if (!z.string().uuid().safeParse(userId).success) return { ok: false, error: "Участник не найден." };
  const result = await call("remove_organization_member", { p_org: org.id, p_user: userId });
  if (!result.ok) return result;
  refreshApp();
  redirect("/app/settings?notice=removed");
}

export async function createClientAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = clientSchema.safeParse({
    name: text(formData, "name"),
    company: text(formData, "company"),
    email: text(formData, "email"),
    phone: text(formData, "phone"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const read = readClient(parsed.data);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const org = await actingOrg();
  if (!org.ok) return org;
  const result = await call<string>("create_client", {
    p_org: org.id,
    p_name: read.value.name,
    p_company: read.value.company,
    p_email: read.value.email,
    p_phone: read.value.phone,
    p_notes: read.value.notes,
  });
  if (!result.ok || !result.data) return result.ok ? { ok: false, error: "Клиент не создан." } : result;
  refreshApp();
  redirect(`/app/clients/${result.data}`);
}

export async function updateClientAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = clientSchema.safeParse({
    name: text(formData, "name"),
    company: text(formData, "company"),
    email: text(formData, "email"),
    phone: text(formData, "phone"),
    notes: text(formData, "notes"),
  });
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const read = readClient(parsed.data);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const id = text(formData, "clientId");
  const result = await call("update_client", {
    p_client: id,
    p_name: read.value.name,
    p_company: read.value.company,
    p_email: read.value.email,
    p_phone: read.value.phone,
    p_notes: read.value.notes,
  });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/clients/${id}`);
}

export async function createProjectAction(input: unknown): Promise<ActionResult> {
  const parsed = projectCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const read = readProjectCreate(parsed.data);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const org = await actingOrg();
  if (!org.ok) return org;
  const result = await call<string>("create_project", {
    p_org: org.id,
    p_client: read.value.clientId,
    p_name: read.value.name,
    p_description: read.value.description,
    p_currency: read.value.currency,
    p_start: read.value.start,
    p_end: read.value.end,
    p_billing_rate: read.value.billing,
    p_labor_rate: read.value.labor,
    p_rounds: read.value.rounds,
    p_status: read.value.status,
    p_amount_minor: read.value.amount,
  });
  if (!result.ok || !result.data) return result.ok ? { ok: false, error: "Проект не создан." } : result;
  refreshApp();
  redirect(`/app/projects/${result.data}/scope`);
}

export async function updateProjectAction(input: unknown): Promise<ActionResult> {
  const parsed = projectEditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const read = readProjectEdit(parsed.data);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const projectId = typeof input === "object" && input && "projectId" in input ? String(input.projectId) : "";
  const result = await call("update_project", {
    p_project: projectId,
    p_client: read.value.clientId,
    p_name: read.value.name,
    p_description: read.value.description,
    p_currency: read.value.currency,
    p_start: read.value.start,
    p_end: read.value.end,
    p_billing_rate: read.value.billing,
    p_labor_rate: read.value.labor,
    p_rounds: read.value.rounds,
    p_status: read.value.status,
    p_show_baseline: read.value.showBaseline,
  });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/projects/${projectId}?notice=saved`);
}

export async function saveScopeAction(input: unknown): Promise<ActionResult> {
  const body = typeof input === "object" && input ? input : {};
  const versionId = "versionId" in body ? String(body.versionId) : "";
  const amendment = "amendment" in body ? Boolean(body.amendment) : false;
  const parsed = scopeSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  if (!z.string().uuid().safeParse(versionId).success) return { ok: false, error: "Версия объёма не найдена." };
  const items = parsed.data.items.filter((item) => item.title.trim() !== "" || item.description.trim() !== "");
  const read = readScope({ ...parsed.data, items }, amendment);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const result = await call("save_scope_draft", {
    p_version: versionId,
    p_included: read.value.included,
    p_excluded: read.value.excluded,
    p_rounds: read.value.rounds,
    p_amount_minor: read.value.amount,
    p_change_note: read.value.changeNote,
    p_items: read.value.items.map((item) => ({
      kind: item.kind,
      title: item.title,
      description: item.description,
    })),
  });
  if (!result.ok) return result;
  refreshApp();
  return { ok: true };
}

async function versionAction(formData: FormData, name: string, notice: string): Promise<ActionResult> {
  const versionId = text(formData, "versionId");
  const projectId = text(formData, "projectId");
  if (!z.string().uuid().safeParse(versionId).success) return { ok: false, error: "Версия не найдена." };
  const result = await call(name, { p_version: versionId });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/projects/${projectId}/scope?notice=${notice}`);
}

export async function lockBaselineAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  return versionAction(formData, "lock_scope_baseline", "locked");
}

export async function startAmendmentAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const projectId = text(formData, "projectId");
  const result = await call("create_scope_amendment", { p_project: projectId });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/projects/${projectId}/scope`);
}

export async function lockAmendmentAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  return versionAction(formData, "lock_scope_amendment", "amended");
}

export async function saveChangeAction(input: unknown): Promise<ActionResult> {
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  const read = readChange(parsed.data);
  if ("error" in read) return { ok: false, error: read.error ?? "Проверьте поля." };
  const versionId = typeof input === "object" && input && "versionId" in input ? String(input.versionId ?? "") : "";
  const args = {
    p_title: read.value.title,
    p_description: read.value.description,
    p_initiator: read.value.initiator,
    p_initiator_name: read.value.initiatorName,
    p_category: read.value.category,
    p_hours: read.value.hours,
    p_amount: read.value.amount,
    p_waived: read.value.waived,
    p_days: read.value.days,
    p_schedule_note: read.value.scheduleNote,
    p_client_comment: read.value.clientComment,
    p_internal_note: read.value.internalNote,
    p_complimentary: read.value.complimentary,
  };
  if (versionId) {
    const result = await call("update_change_request_draft", { p_version: versionId, ...args });
    if (!result.ok) return result;
    refreshApp();
    return { ok: true };
  }
  const result = await call<string>("create_change_request", { p_project: read.value.projectId, ...args });
  if (!result.ok || !result.data) return result.ok ? { ok: false, error: "Запрос не создан." } : result;
  refreshApp();
  redirect(`/app/changes/${result.data}`);
}

export async function sendChangeAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const versionId = text(formData, "versionId");
  const requestId = text(formData, "requestId");
  const days = Number(text(formData, "days"));
  if (!Number.isInteger(days) || days < 1 || days > 90) {
    return { ok: false, error: "Срок ссылки — от 1 до 90 дней." };
  }
  const result = await call("send_change_request", { p_version: versionId, p_days: days });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/changes/${requestId}?notice=sent`);
}

async function requestAction(formData: FormData, name: string, notice: string): Promise<ActionResult> {
  const requestId = text(formData, "requestId");
  if (!z.string().uuid().safeParse(requestId).success) return { ok: false, error: "Запрос не найден." };
  const result = await call(name, { p_cr: requestId });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/changes/${requestId}?notice=${notice}`);
}

export async function withdrawChangeAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  return requestAction(formData, "withdraw_change_request", "withdrawn");
}

export async function reviseChangeAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  return requestAction(formData, "revise_change_request", "revised");
}

export async function cancelChangeAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  return requestAction(formData, "cancel_change_request", "cancelled");
}

export async function completeChangeAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  return requestAction(formData, "complete_change_request", "completed");
}

export async function recordComplimentaryAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const versionId = text(formData, "versionId");
  const requestId = text(formData, "requestId");
  const result = await call("record_complimentary", { p_version: versionId });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/changes/${requestId}?notice=complimentary`);
}

export async function createTimeAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const hours = text(formData, "hours");
  const parsedHours = Number(hours.replace(",", "."));
  if (!Number.isFinite(parsedHours) || parsedHours <= 0 || parsedHours > 1000) {
    return { ok: false, error: "Часы должны быть больше нуля и не больше 1000." };
  }
  const projectId = text(formData, "projectId");
  const linked = text(formData, "changeRequestId");
  const result = await call("create_time_entry", {
    p_project: projectId,
    p_change_request: linked || null,
    p_hours: Math.round(parsedHours * 100) / 100,
    p_work_date: text(formData, "workDate"),
    p_description: text(formData, "description"),
    p_complimentary: formData.get("complimentary") === "on",
  });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/projects/${projectId}/time?notice=saved`);
}

export async function deleteTimeAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const projectId = text(formData, "projectId");
  const result = await call("delete_time_entry", { p_entry: text(formData, "entryId") });
  if (!result.ok) return result;
  refreshApp();
  redirect(`/app/projects/${projectId}/time`);
}

export async function seedDemoAction(prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  void prev;
  void formData;
  const org = await actingOrg();
  if (!org.ok) return org;
  const result = await call("seed_demo_workspace", { p_org: org.id });
  if (!result.ok) return result;
  refreshApp();
  redirect("/app?scope=demo&notice=demo");
}

export async function clearDemoAction(prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  void prev;
  void formData;
  const org = await actingOrg();
  if (!org.ok) return org;
  const result = await call("clear_demo_workspace", { p_org: org.id });
  if (!result.ok) return result;
  refreshApp();
  redirect("/app/settings?notice=demo-cleared");
}

export async function touchApproval(token: string) {
  if (!/^[0-9a-f]{64}$/.test(token)) return;
  const supabase = await db();
  if (!supabase) return;
  const { error } = await supabase.rpc("touch_approval_view", { p_token: token });
  if (error) console.error("touch_approval_view", error.message);
}

export async function decideAction(_prev: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const token = text(formData, "token");
  const parsed = decisionSchema.safeParse({
    name: text(formData, "name"),
    email: text(formData, "email"),
    comment: text(formData, "comment"),
    decision: text(formData, "decision"),
  });
  if (!parsed.success) return { ok: false, error: issue(parsed.error) };
  if (parsed.data.email && !z.string().email().safeParse(parsed.data.email).success) {
    return { ok: false, error: "Проверьте почту или оставьте поле пустым." };
  }
  const result = await call<{ state: string }>("decide_approval", {
    p_token: token,
    p_name: parsed.data.name,
    p_email: parsed.data.email,
    p_decision: parsed.data.decision,
    p_comment: parsed.data.comment,
  });
  if (!result.ok) return result;
  const state = result.data?.state;
  revalidatePath(`/approve/${token}`);
  if (state === "decided") return { ok: true };
  if (state === "expired") return { ok: false, error: "Срок ссылки прошёл. Попросите новую." };
  if (state === "revoked") return { ok: false, error: "Ссылка отозвана. Решение не записано." };
  return { ok: false, error: "Ссылка не подходит. Попросите новую." };
}
