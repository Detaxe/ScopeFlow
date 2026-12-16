import { z } from "zod";
import { parseHours, parseMajorToMinor, parseRate } from "./money";

const optionalText = (max: number) => z.string().trim().max(max, "Текст слишком длинный");

export const currencySchema = z.enum(["RUB", "USD", "EUR", "GBP", "KZT"], {
  errorMap: () => ({ message: "Выберите валюту." }),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(2, "Укажите имя").max(120),
  email: z.string().trim().email("Проверьте почту").max(200),
  password: z.string().min(8, "Пароль должен быть не короче 8 символов").max(72),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Проверьте почту"),
  password: z.string().min(1, "Введите пароль"),
});

export const organizationSchema = z.object({
  name: z.string().trim().min(2, "Укажите название организации").max(160),
  currency: currencySchema,
  billingRate: z.string().trim().min(1, "Укажите ставку для клиента"),
  laborRate: z.string().trim(),
});

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Укажите имя или название").max(160),
  company: optionalText(160),
  email: z.string().trim().max(200),
  phone: optionalText(40),
  notes: optionalText(4000),
});

export const projectCreateSchema = z.object({
  name: z.string().trim().min(2, "Укажите название проекта").max(200),
  description: optionalText(8000),
  clientId: z.string().uuid("Выберите клиента"),
  currency: currencySchema,
  startDate: z.string(),
  endDate: z.string(),
  billingRate: z.string().trim().min(1, "Укажите ставку для клиента"),
  laborRate: z.string().trim(),
  rounds: z.string().trim(),
  status: z.enum(["draft", "active", "on_hold", "completed", "cancelled"]),
  amount: z.string().trim().min(1, "Укажите исходную стоимость"),
});

export const projectEditSchema = projectCreateSchema.omit({ amount: true, currency: true }).extend({
  currency: currencySchema,
  showBaseline: z.boolean(),
});

export const scopeItemSchema = z.object({
  kind: z.enum(["task", "deliverable"]),
  title: z.string().trim().max(200),
  description: optionalText(2000),
});

export const scopeSchema = z.object({
  included: optionalText(8000),
  excluded: optionalText(8000),
  rounds: z.string().trim(),
  amount: z.string().trim(),
  changeNote: optionalText(2000),
  items: z.array(scopeItemSchema).max(80, "Слишком много пунктов"),
});

export const changeSchema = z.object({
  projectId: z.string().uuid("Выберите проект"),
  title: z.string().trim().min(2, "Укажите название").max(200),
  description: optionalText(8000),
  initiator: z.enum(["client", "studio"]),
  initiatorName: z.string().trim().max(120),
  category: z.enum([
    "feature",
    "revision_overage",
    "content",
    "integration",
    "design",
    "out_of_scope_fix",
    "timeline",
    "other",
  ]),
  hours: z.string().trim(),
  amount: z.string().trim(),
  waived: z.string().trim(),
  days: z.string().trim(),
  scheduleNote: optionalText(2000),
  clientComment: optionalText(4000),
  internalNote: optionalText(4000),
  complimentary: z.boolean(),
});

export const decisionSchema = z.object({
  name: z.string().trim().min(2, "Укажите имя").max(120),
  email: z.string().trim().max(200),
  comment: optionalText(2000),
  decision: z.enum(["approved", "declined"]),
});

export function readOrganization(input: z.infer<typeof organizationSchema>) {
  const billing = parseRate(input.billingRate);
  const labor = input.laborRate.trim() === "" ? null : parseRate(input.laborRate);
  if (billing === null || (input.laborRate.trim() !== "" && labor === null)) {
    return { error: "Проверьте ставки. Пустой можно оставить только внутреннюю, и она не может быть нулём." as const };
  }
  return { value: { ...input, billing, labor } };
}

export function readClient(input: z.infer<typeof clientSchema>) {
  if (input.email && !z.string().email().safeParse(input.email).success) {
    return { error: "Проверьте почту клиента." as const };
  }
  return { value: input };
}

export function readProjectCreate(input: z.infer<typeof projectCreateSchema>) {
  const amount = parseMajorToMinor(input.amount);
  const billing = parseRate(input.billingRate);
  const labor = input.laborRate.trim() === "" ? null : parseRate(input.laborRate);
  const rounds = Number(input.rounds);
  if (amount === null) return { error: "Проверьте исходную стоимость." as const };
  if (billing === null || (input.laborRate.trim() !== "" && labor === null)) {
    return { error: "Проверьте ставки." as const };
  }
  if (!Number.isInteger(rounds) || rounds < 0 || rounds > 99) {
    return { error: "Раунды правок — целое число от 0 до 99." as const };
  }
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    return { error: "Дата завершения раньше даты начала." as const };
  }
  return {
    value: {
      ...input,
      amount,
      billing,
      labor,
      rounds,
      start: input.startDate || null,
      end: input.endDate || null,
    },
  };
}

export function readProjectEdit(input: z.infer<typeof projectEditSchema>) {
  const billing = parseRate(input.billingRate);
  const labor = input.laborRate.trim() === "" ? null : parseRate(input.laborRate);
  const rounds = Number(input.rounds);
  if (billing === null || (input.laborRate.trim() !== "" && labor === null)) {
    return { error: "Проверьте ставки." as const };
  }
  if (!Number.isInteger(rounds) || rounds < 0 || rounds > 99) {
    return { error: "Раунды правок — целое число от 0 до 99." as const };
  }
  if (input.startDate && input.endDate && input.endDate < input.startDate) {
    return { error: "Дата завершения раньше даты начала." as const };
  }
  return {
    value: {
      ...input,
      billing,
      labor,
      rounds,
      start: input.startDate || null,
      end: input.endDate || null,
    },
  };
}

export function readScope(input: z.infer<typeof scopeSchema>, amendment: boolean) {
  const amount = input.amount.trim() === "" ? 0 : parseMajorToMinor(input.amount);
  const rounds = Number(input.rounds);
  if (amount === null) return { error: "Проверьте сумму." as const };
  if (!Number.isInteger(rounds) || rounds < 0 || rounds > 99) {
    return { error: "Раунды правок — целое число от 0 до 99." as const };
  }
  if (amendment && input.changeNote.trim().length > 0 && input.changeNote.trim().length < 5) {
    return { error: "Если пишете, что изменилось, нужно хотя бы 5 символов." as const };
  }
  const items = input.items.filter((item) => item.title.trim() !== "" || item.description.trim() !== "");
  if (items.some((item) => item.title.trim() === "")) {
    return { error: "У каждого пункта нужно название." as const };
  }
  return { value: { ...input, items, amount, rounds } };
}

export function readChange(input: z.infer<typeof changeSchema>) {
  const hours = input.hours.trim() === "" ? 0 : parseHours(input.hours, true);
  const amount = input.complimentary ? 0 : input.amount.trim() === "" ? 0 : parseMajorToMinor(input.amount);
  const waived = input.complimentary
    ? input.waived.trim() === ""
      ? 0
      : parseMajorToMinor(input.waived)
    : 0;
  const days = input.days.trim() === "" ? 0 : Number(input.days);
  if (hours === null) return { error: "Проверьте часы." as const };
  if (amount === null || waived === null) return { error: "Проверьте суммы." as const };
  if (!Number.isInteger(days) || days < -365 || days > 365) {
    return { error: "Влияние на срок — целое число дней от −365 до 365." as const };
  }
  return { value: { ...input, hours, amount, waived, days } };
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T }
  | { ok: false; error: string };
