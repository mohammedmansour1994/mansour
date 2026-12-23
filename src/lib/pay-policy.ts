export type PolicyVehicle = "car" | "motorbike";
export type PolicyMethod = "per_order" | "target" | "share";
/**
 * Target: from this many counted orders, a fixed amount plus a price for every counted order.
 * Price per order: one entry at most, the monthly minimum. `rate` is taken off for every order under `from`.
 */
export type Tier = { from: number; fixed: number; rate: number };

export type PayPolicy = {
  id: string;
  name: string;
  contract_type: string | null;
  vehicle_type: PolicyVehicle;
  method: PolicyMethod;
  client_order_rate: number;
  client_stacked_rate: number;
  order_rate: number;
  stacked_rate: number;
  tiers: Tier[];
  stacked_weight: number;
  company_charge: number;
  vehicle_rent: number;
  per_order_charge: number;
  residency_deduction: number;
  housing_deduction: number;
  notes: string | null;
};

export const POLICY_COLS =
  "id, name, contract_type, vehicle_type, method, client_order_rate, client_stacked_rate, order_rate, stacked_rate, tiers, stacked_weight, company_charge, vehicle_rent, per_order_charge, residency_deduction, housing_deduction, notes";

export type MonthPay = {
  id: string;
  employee_id: string;
  month: string;
  policy_id: string | null;
  method_label: string | null;
  orders: number;
  stacked_orders: number | null;
  revenue: number | null;
  housing: boolean;
  file_income: number | null;
};
export const MONTH_PAY_COLS = "id, employee_id, month, policy_id, method_label, orders, stacked_orders, revenue, housing, file_income";

export const POLICY_VEHICLE_LABELS: Record<PolicyVehicle, string> = { car: "السيارة", motorbike: "الدراجة" };
export const POLICY_METHOD_LABELS: Record<PolicyMethod, string> = {
  per_order: "سعر لكل طلب",
  target: "تارجت بالشرائح",
  share: "قيمة الفاتورة بعد خصم رسوم الشركة",
};

/** What the platform pays the company, as seen in the October and November 2026 invoices. A new policy starts from these. */
export const CLIENT_RATES: Record<PolicyVehicle, { order: string; stacked: string }> = {
  car: { order: "1.180", stacked: "0.590" },
  motorbike: { order: "0.850", stacked: "0.300" },
};

/** Digits typed on an Arabic keyboard (٠-٩, ٫) become plain ones. */
export const plainDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/٫/g, ".").replace(/[,٬\s]/g, "");

/** An amount or a count, or null when it is not a number of zero or more. */
export function parseAmount(s: string): number | null {
  const v = plainDigits(s);
  return /^(\d+(\.\d*)?|\.\d+)$/.test(v) ? Number(v) : null;
}

const fils = (n: number) => Math.round(n * 1000) / 1000;

export type PayResult = {
  /** Orders as the target counts them: a stacked order is worth `stacked_weight` of a normal one. */
  counted: number;
  gross: number;
  charges: number;
  deductions: number;
  net: number;
  /** The invoice amount was missing and was worked out from the platform's prices. */
  estimated: boolean;
};

/**
 * A driver's calculated salary for one month, or null when a number it needs is missing.
 * It is before the driver's own obligations (fines, cash shortage, advances), which are in the account statement.
 */
export function calcPay(p: PayPolicy, m: { orders: number; stacked: number | null; revenue: number | null; housing: boolean }): PayResult | null {
  const n = (v: number) => Number(v);
  const needStacked = p.method !== "share" || m.revenue === null;
  if (needStacked && m.stacked === null) return null;
  const stacked = m.stacked ?? 0;
  const normal = m.orders - stacked;
  const counted = normal + stacked * n(p.stacked_weight);
  const estimated = p.method === "share" && m.revenue === null;
  let gross: number;
  let charges = 0;
  if (p.method === "per_order") {
    gross = normal * n(p.order_rate) + stacked * n(p.stacked_rate);
    const min = p.tiers[0];
    if (min) charges = Math.max(0, min.from - m.orders) * min.rate;
  } else if (p.method === "target") {
    const tier = [...p.tiers].sort((a, b) => b.from - a.from).find((x) => counted >= x.from);
    if (!tier) return null;
    gross = tier.fixed + tier.rate * counted;
  } else {
    gross = m.revenue === null ? normal * n(p.client_order_rate) + stacked * n(p.client_stacked_rate) : n(m.revenue);
    charges = n(p.company_charge) + n(p.vehicle_rent) + n(p.per_order_charge) * m.orders;
  }
  const deductions = n(p.residency_deduction) + (m.housing ? n(p.housing_deduction) : 0);
  return { counted, gross: fils(gross), charges: fils(charges), deductions: fils(deductions), net: fils(gross - charges - deductions), estimated };
}

export const payOf = (p: PayPolicy | undefined | null, r: MonthPay) =>
  p ? calcPay(p, { orders: r.orders, stacked: r.stacked_orders, revenue: r.revenue === null ? null : Number(r.revenue), housing: r.housing }) : null;
