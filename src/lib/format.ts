export function plural(value: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.trunc(value));
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function formatHours(hours: number): string {
  const rounded = Math.round(hours * 100) / 100;
  const label = Number.isInteger(rounded) ? plural(rounded, "час", "часа", "часов") : "часа";
  const text = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(rounded);
  return `${text} ${label}`;
}

export function formatDayImpact(days: number): string {
  if (days === 0) return "Срок по проекту не меняется.";
  const word = plural(days, "день", "дня", "дней");
  if (days > 0) return `Срок сдвигается на ${days} ${word}.`;
  return `Срок сокращается на ${Math.abs(days)} ${word}.`;
}

export function formatDate(value: string | null): string {
  if (!value) return "Не указана";
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatDateTime(iso: string): string {
  const formatted = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow",
  }).format(new Date(iso));
  return `${formatted} МСК`;
}

export function moscowToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function isPastDate(value: string | null): boolean {
  if (!value) return false;
  return value < moscowToday();
}

export function formatPercent(ratio: number): string {
  return new Intl.NumberFormat("ru-RU", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(ratio);
}
