export function parseMajorToMinor(input: string): number | null {
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, frac = ""] = normalized.split(".");
  const minor = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  if (!Number.isSafeInteger(minor)) return null;
  return minor;
}

export function parseRate(input: string): number | null {
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!(value > 0) || !Number.isFinite(value)) return null;
  return Math.round(value * 100) / 100;
}

export function parseHours(input: string, allowZero: boolean): number | null {
  const normalized = input.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > 1000) return null;
  if (!allowZero && value <= 0) return null;
  return Math.round(value * 100) / 100;
}

export function minorToMajorInput(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const frac = Math.abs(minor % 100);
  if (frac === 0) return String(whole);
  return `${whole},${String(frac).padStart(2, "0")}`;
}

export function formatRate(rate: number, currency: string): string {
  return `${formatMoney(Math.round(rate * 100), currency)}/ч`;
}

export function formatMoney(minor: number, currency: string): string {
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const major = Math.trunc(abs / 100) + (abs % 100) / 100;
  try {
    const formatted = new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency,
      minimumFractionDigits: abs % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(negative ? -major : major);
    return formatted;
  } catch {
    return `${negative ? "−" : ""}${major.toFixed(2)} ${currency}`;
  }
}
