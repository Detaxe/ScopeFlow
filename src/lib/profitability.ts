export type CrStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "declined"
  | "cancelled"
  | "completed";

export type ChangeSnapshot = {
  id: string;
  status: CrStatus;
  amountMinor: number;
  waivedAmountMinor: number;
  additionalHours: number;
  isComplimentary: boolean;
};

export type TimeSnapshot = {
  hours: number;
  isComplimentary: boolean;
  billingRate: number | null;
  laborCostRate: number | null;
  changeRequestId: string | null;
};

export type RiskReason = "labor_exceeds_revenue" | "billing_value_exceeds_revenue";

export type Economics = {
  baselineLocked: boolean;
  baselineMinor: number | null;
  approvedExtraMinor: number;
  agreedMinor: number | null;
  pendingMinor: number;
  pendingHours: number;
  declinedMinor: number;
  waivedMinor: number;
  agreedUnpaidHours: number;
  loggedHours: number;
  loggedComplimentaryHours: number;
  unattachedComplimentaryMinor: number | null;
  lostRevenueMinor: number | null;
  laborMinor: number | null;
  laborComplete: boolean;
  billingValueMinor: number | null;
  billingComplete: boolean;
  margin: number | null;
  riskReasons: RiskReason[];
};

const AGREED = new Set<CrStatus>(["approved", "completed"]);

function hoursToMinor(hours: number, rateMajor: number): number {
  return Math.round(hours * Math.round(rateMajor * 100));
}

export function projectEconomics(input: {
  baselineLocked: boolean;
  baselineMinor: number | null;
  changes: ChangeSnapshot[];
  time: TimeSnapshot[];
}): Economics {
  const agreedChanges = input.changes.filter((change) => AGREED.has(change.status));
  const pending = input.changes.filter((change) => change.status === "pending_approval");
  const declined = input.changes.filter((change) => change.status === "declined");
  const approvedExtraMinor = agreedChanges.reduce((sum, change) => sum + change.amountMinor, 0);
  const waivedMinor = agreedChanges.reduce((sum, change) => sum + change.waivedAmountMinor, 0);
  const agreedUnpaidHours = agreedChanges
    .filter((change) => change.isComplimentary)
    .reduce((sum, change) => sum + change.additionalHours, 0);
  const pendingMinor = pending.reduce((sum, change) => sum + change.amountMinor, 0);
  const pendingHours = pending.reduce((sum, change) => sum + change.additionalHours, 0);
  const declinedMinor = declined.reduce((sum, change) => sum + change.amountMinor, 0);
  const baselineMinor = input.baselineLocked ? input.baselineMinor : null;
  const agreedMinor = baselineMinor === null ? null : baselineMinor + approvedExtraMinor;

  const loggedHours = input.time.reduce((sum, entry) => sum + entry.hours, 0);
  const loggedComplimentaryHours = input.time
    .filter((entry) => entry.isComplimentary)
    .reduce((sum, entry) => sum + entry.hours, 0);

  const covered = new Set(
    agreedChanges.filter((change) => change.isComplimentary).map((change) => change.id),
  );
  const unattached = input.time.filter(
    (entry) => entry.isComplimentary && (!entry.changeRequestId || !covered.has(entry.changeRequestId)),
  );
  const unattachedComplete = unattached.every((entry) => entry.billingRate !== null && entry.billingRate > 0);
  const unattachedComplimentaryMinor = unattachedComplete
    ? unattached.reduce((sum, entry) => sum + hoursToMinor(entry.hours, entry.billingRate ?? 0), 0)
    : null;
  const lostRevenueMinor =
    unattachedComplimentaryMinor === null ? null : waivedMinor + unattachedComplimentaryMinor;

  const hasTime = input.time.length > 0;
  const laborComplete = hasTime && input.time.every((entry) => entry.laborCostRate !== null && entry.laborCostRate > 0);
  const billingComplete = hasTime && input.time.every((entry) => entry.billingRate !== null && entry.billingRate > 0);
  const laborMinor = laborComplete
    ? input.time.reduce((sum, entry) => sum + hoursToMinor(entry.hours, entry.laborCostRate ?? 0), 0)
    : null;
  const billingValueMinor = billingComplete
    ? input.time.reduce((sum, entry) => sum + hoursToMinor(entry.hours, entry.billingRate ?? 0), 0)
    : null;

  const margin =
    agreedMinor !== null && agreedMinor > 0 && laborMinor !== null ? (agreedMinor - laborMinor) / agreedMinor : null;

  const riskReasons: RiskReason[] = [];
  if (agreedMinor !== null && laborMinor !== null && laborMinor > agreedMinor) {
    riskReasons.push("labor_exceeds_revenue");
  }
  if (agreedMinor !== null && billingValueMinor !== null && billingValueMinor > agreedMinor) {
    riskReasons.push("billing_value_exceeds_revenue");
  }

  return {
    baselineLocked: input.baselineLocked,
    baselineMinor,
    approvedExtraMinor,
    agreedMinor,
    pendingMinor,
    pendingHours,
    declinedMinor,
    waivedMinor,
    agreedUnpaidHours,
    loggedHours,
    loggedComplimentaryHours,
    unattachedComplimentaryMinor,
    lostRevenueMinor,
    laborMinor,
    laborComplete,
    billingValueMinor,
    billingComplete,
    margin,
    riskReasons,
  };
}

export function sumEconomics(items: Economics[]) {
  const locked = items.filter((item) => item.baselineLocked && item.baselineMinor !== null);
  return {
    activeBaselineMinor: locked.reduce((sum, item) => sum + (item.baselineMinor ?? 0), 0),
    lockedCount: locked.length,
    unlockedCount: items.length - locked.length,
    approvedExtraMinor: items.reduce((sum, item) => sum + item.approvedExtraMinor, 0),
    pendingMinor: items.reduce((sum, item) => sum + item.pendingMinor, 0),
    waivedMinor: items.reduce((sum, item) => sum + item.waivedMinor, 0),
    riskCount: items.filter((item) => item.riskReasons.length > 0).length,
  };
}
