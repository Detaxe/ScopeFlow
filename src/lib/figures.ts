import type { Economics } from "./profitability";
import { METHODS } from "./methods";
import { formatMoney } from "./money";
import { formatHours, formatPercent } from "./format";

export type FigureRow = {
  label: string;
  value: string;
  method: string;
  forecast?: boolean;
};

function money(value: number | null, currency: string): string {
  return value === null ? "Не считается" : formatMoney(value, currency);
}

export function projectFigureRows(economics: Economics, currency: string): FigureRow[] {
  const marginMethod = !economics.baselineLocked
    ? METHODS.noBaseline
    : economics.loggedHours === 0
      ? METHODS.noTime
      : !economics.laborComplete
        ? METHODS.noLaborRate
        : METHODS.margin;
  const billingMethod = economics.loggedHours === 0 ? METHODS.noTime : METHODS.billingValue;
  return [
    {
      label: "Исходная стоимость",
      value: money(economics.baselineMinor, currency),
      method: economics.baselineLocked ? METHODS.baseline : METHODS.noBaseline,
    },
    {
      label: "Согласованные дополнительные работы",
      value: money(economics.baselineLocked ? economics.approvedExtraMinor : null, currency),
      method: METHODS.approvedExtra,
    },
    {
      label: "Согласованная выручка",
      value: money(economics.agreedMinor, currency),
      method: METHODS.agreed,
    },
    {
      label: "Ждёт ответа",
      value: money(economics.baselineLocked ? economics.pendingMinor : null, currency),
      method: METHODS.pending,
      forecast: true,
    },
    {
      label: "Отклонено",
      value: money(economics.baselineLocked ? economics.declinedMinor : null, currency),
      method: METHODS.declined,
    },
    {
      label: "Не выставлено по бесплатным запросам",
      value: money(economics.baselineLocked ? economics.waivedMinor : null, currency),
      method: METHODS.waived,
    },
    {
      label: "Бесплатные часы без такого запроса",
      value: money(economics.unattachedComplimentaryMinor, currency),
      method: METHODS.unattached,
    },
    {
      label: "Оценка упущенной выручки",
      value: money(economics.lostRevenueMinor, currency),
      method: economics.lostRevenueMinor === null && economics.loggedComplimentaryHours > 0 ? METHODS.lostIncomplete : METHODS.lost,
    },
    {
      label: "Списано часов",
      value: economics.loggedHours === 0 ? "Нет записей" : formatHours(economics.loggedHours),
      method: economics.loggedComplimentaryHours
        ? `Из них бесплатных: ${formatHours(economics.loggedComplimentaryHours)}.`
        : "Сумма всех записей времени по проекту.",
    },
    {
      label: "Оценка себестоимости труда",
      value: money(economics.laborMinor, currency),
      method: economics.loggedHours === 0 ? METHODS.noTime : economics.laborComplete ? METHODS.labor : METHODS.noLaborRate,
    },
    {
      label: "Оценка объёма по ставке для клиента",
      value: money(economics.billingValueMinor, currency),
      method: billingMethod,
    },
    {
      label: "Маржа",
      value: economics.margin === null ? "Не считается" : formatPercent(economics.margin),
      method: marginMethod,
    },
  ];
}

export function riskSentences(economics: Economics): string[] {
  return economics.riskReasons.map((reason) =>
    reason === "labor_exceeds_revenue" ? METHODS.laborRisk : METHODS.billingRisk,
  );
}
