import { describe, expect, it } from "vitest";
import { parseHours, parseMajorToMinor, parseRate } from "./money";
import { projectEconomics } from "./profitability";

const base = {
  baselineLocked: true,
  baselineMinor: 48_000_000,
  changes: [],
  time: [],
};

describe("money parsing", () => {
  it("reads Russian amounts into minor units", () => {
    expect(parseMajorToMinor("480 000")).toBe(48_000_000);
    expect(parseMajorToMinor("10,5")).toBe(1050);
    expect(parseMajorToMinor("10.50")).toBe(1050);
    expect(parseMajorToMinor("-1")).toBeNull();
    expect(parseRate("3 500")).toBe(3500);
    expect(parseRate("0")).toBeNull();
    expect(parseHours("1,5", false)).toBe(1.5);
    expect(parseHours("0", false)).toBeNull();
    expect(parseHours("0", true)).toBe(0);
  });
});

describe("project economics", () => {
  it("keeps pending and declined money out of agreed revenue", () => {
    const result = projectEconomics({
      ...base,
      changes: [
        change("a", "approved", 8_400_000, 0, 24, false),
        change("b", "pending_approval", 14_000_000, 0, 40, false),
        change("c", "declined", 6_000_000, 0, 18, false),
        change("d", "draft", 4_800_000, 0, 16, false),
        change("e", "cancelled", 1_000_000, 0, 2, false),
      ],
    });
    expect(result.approvedExtraMinor).toBe(8_400_000);
    expect(result.agreedMinor).toBe(56_400_000);
    expect(result.pendingMinor).toBe(14_000_000);
    expect(result.declinedMinor).toBe(6_000_000);
    expect(result.margin).toBeNull();
    expect(result.riskReasons).toEqual([]);
  });

  it("does not invent a margin when no hours are logged", () => {
    const result = projectEconomics(base);
    expect(result.laborMinor).toBeNull();
    expect(result.margin).toBeNull();
    expect(result.lostRevenueMinor).toBe(0);
  });

  it("counts complimentary value apart from revenue and does not double count linked hours", () => {
    const result = projectEconomics({
      ...base,
      baselineMinor: 9_000_000,
      changes: [change("free", "approved", 0, 2_240_000, 8, true)],
      time: [
        { hours: 40, isComplimentary: false, billingRate: 2800, laborCostRate: 1600, changeRequestId: null },
        { hours: 8, isComplimentary: true, billingRate: 2800, laborCostRate: 1600, changeRequestId: "free" },
      ],
    });
    expect(result.agreedMinor).toBe(9_000_000);
    expect(result.waivedMinor).toBe(2_240_000);
    expect(result.unattachedComplimentaryMinor).toBe(0);
    expect(result.lostRevenueMinor).toBe(2_240_000);
    expect(result.laborMinor).toBe(7_680_000);
    expect(result.billingValueMinor).toBe(13_440_000);
    expect(result.margin).toBeCloseTo((9_000_000 - 7_680_000) / 9_000_000);
    expect(result.riskReasons).toEqual(["billing_value_exceeds_revenue"]);
  });

  it("hides margin when a labor rate is missing and still flags a complete billing overrun", () => {
    const result = projectEconomics({
      ...base,
      baselineMinor: 10_000_00,
      changes: [],
      time: [
        { hours: 2, isComplimentary: false, billingRate: 3000, laborCostRate: null, changeRequestId: null },
        { hours: 2, isComplimentary: false, billingRate: 3000, laborCostRate: 1000, changeRequestId: null },
      ],
    });
    expect(result.laborComplete).toBe(false);
    expect(result.margin).toBeNull();
    expect(result.billingValueMinor).toBe(1_200_000);
    expect(result.riskReasons).toEqual(["billing_value_exceeds_revenue"]);
  });

  it("does not calculate agreed revenue before the baseline is locked", () => {
    const result = projectEconomics({
      baselineLocked: false,
      baselineMinor: null,
      changes: [change("a", "approved", 1000, 0, 1, false)],
      time: [{ hours: 10, isComplimentary: false, billingRate: 1000, laborCostRate: 1000, changeRequestId: null }],
    });
    expect(result.agreedMinor).toBeNull();
    expect(result.margin).toBeNull();
    expect(result.riskReasons).toEqual([]);
  });

  it("adds unattached free hours to lost revenue", () => {
    const result = projectEconomics({
      ...base,
      baselineMinor: 0,
      time: [{ hours: 2, isComplimentary: true, billingRate: 1000, laborCostRate: 500, changeRequestId: null }],
    });
    expect(result.agreedMinor).toBe(0);
    expect(result.margin).toBeNull();
    expect(result.unattachedComplimentaryMinor).toBe(200_000);
    expect(result.lostRevenueMinor).toBe(200_000);
    expect(result.riskReasons).toContain("labor_exceeds_revenue");
    expect(result.riskReasons).toContain("billing_value_exceeds_revenue");
  });
});

function change(
  id: string,
  status: "approved" | "pending_approval" | "declined" | "draft" | "cancelled",
  amountMinor: number,
  waivedAmountMinor: number,
  additionalHours: number,
  isComplimentary: boolean,
) {
  return { id, status, amountMinor, waivedAmountMinor, additionalHours, isComplimentary };
}
