/**
 * Kuwait private-sector rules (Labour Law 6/2010), used as an estimate on screen.
 * - End of service (art. 51): 15 days' pay for each of the first five years,
 *   a month's pay (26 working days) for each year after, capped at 18 months' pay.
 *   On resignation (art. 53): nothing under 3 years, half from 3 to 5 years,
 *   two thirds from 5 to 10 years, all of it after 10 years.
 * - Annual leave (art. 70): 30 days a year (2.5 days a month), usable after 9 months.
 */

export type EosReason = "termination" | "resignation";

const DAY = 86400000;
const parse = (s: string) => new Date(s + "T00:00:00Z").getTime();

export function serviceSpan(from: string, to: string) {
  const days = Math.max(0, Math.round((parse(to) - parse(from)) / DAY) + 1);
  const years = days / 365.25;
  const a = new Date(from + "T00:00:00Z");
  const b = new Date(to + "T00:00:00Z");
  let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (b.getUTCDate() < a.getUTCDate()) months--;
  months = Math.max(0, months);
  return { days, years, months, y: Math.floor(months / 12), m: months % 12 };
}

export function endOfService(monthly: number, from: string, to: string, reason: EosReason) {
  const { years } = serviceSpan(from, to);
  const daily = monthly / 26;
  const first = Math.min(years, 5) * 15 * daily;
  const after = Math.max(years - 5, 0) * 26 * daily;
  const cap = monthly * 18;
  const full = Math.min(first + after, cap);
  const factor = reason === "termination" ? 1 : years < 3 ? 0 : years < 5 ? 0.5 : years < 10 ? 2 / 3 : 1;
  const round = (n: number) => Math.round(n * 1000) / 1000;
  return {
    years,
    daily: round(daily),
    first: round(first),
    after: round(after),
    capped: first + after > cap,
    full: round(full),
    factor,
    amount: round(full * factor),
  };
}

export function leaveBalance(hireDate: string | null, asOf: string, opening: number, annualTaken: number) {
  const months = hireDate ? serviceSpan(hireDate, asOf).months : 0;
  const accrued = Math.round(months * 2.5 * 10) / 10;
  const eligible = months >= 9;
  const balance = Math.round((opening + accrued - annualTaken) * 10) / 10;
  return { months, accrued, eligible, balance };
}

export const LEAVE_TYPES: Record<string, string> = {
  annual: "إجازة سنوية",
  sick: "إجازة مرضية",
  emergency: "إجازة طارئة",
  unpaid: "إجازة بدون راتب",
  other: "أخرى",
};
