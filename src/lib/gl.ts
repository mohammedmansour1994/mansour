import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AccType = "asset" | "liability" | "equity" | "revenue" | "expense";
export type GlAccount = {
  id: string;
  code: string;
  name_ar: string;
  name_en: string | null;
  type: AccType;
  parent_id: string | null;
  is_postable: boolean;
  is_contra: boolean;
  suggested: boolean;
  is_active: boolean;
  sort: number;
  subledger?: "employee" | "party" | null;
  is_cash?: boolean;
  cf_category?: "operating" | "investing" | "financing";
};

export const TYPE_LABELS: Record<AccType, string> = {
  asset: "الأصول",
  liability: "الخصوم",
  equity: "حقوق الملكية",
  revenue: "الإيرادات",
  expense: "المصروفات",
};

export const STATUS_BADGES: Record<string, { label: string; tone: "slate" | "amber" | "blue" | "green" | "red" | "violet" }> = {
  draft: { label: "مسودة", tone: "slate" },
  submitted: { label: "بانتظار الاعتماد", tone: "amber" },
  approved: { label: "معتمد", tone: "blue" },
  posted: { label: "مُرحَّل", tone: "green" },
  rejected: { label: "مرفوض", tone: "red" },
  reversed: { label: "معكوس", tone: "violet" },
};

export const SOURCE_LABELS: Record<string, string> = {
  manual: "قيد يدوي",
  expense: "مصروف",
  revenue: "إيراد",
  payroll: "رواتب",
  ap: "دائنون",
  ar: "مدينون",
  asset: "أصول",
  bank: "بنوك",
  reversal: "قيد عكسي",
  opening: "رصيد افتتاحي",
  payment_voucher: "سند صرف",
  receipt_voucher: "سند قبض",
  employee: "حركة على حساب موظف",
  note: "إشعار خصم / إضافة",
  closing: "قيد إقفال السنة",
};

/** Accounts the system itself posts to, found by code: their names can change, but they stay active and are never deleted. */
export const SYSTEM_ACCOUNTS = new Set([
  "1110", "1120", "1131", "1132", "1139", "1140", "1145", "1146", "1147", "1148", "1160", "1180", "1290", "2110", "2120", "2130", "2170", "2180", "3200", "4100", "4200", "4800", "4850", "5103", "5930", "5975", "5976", "5999",
]);

export const accLabel = (a: Pick<GlAccount, "name_ar" | "name_en"> | undefined, lang: "ar" | "en") =>
  !a ? "—" : lang === "en" ? a.name_en || a.name_ar : a.name_ar;

export async function loadGl(supabase: SupabaseClient) {
  const { data } = await supabase.from("gl_accounts").select("*").order("code");
  const all = (data ?? []) as GlAccount[];
  const byId = new Map(all.map((a) => [a.id, a]));
  const byCode = new Map(all.map((a) => [a.code, a]));
  const children = new Map<string, GlAccount[]>();
  for (const a of all) if (a.parent_id) (children.get(a.parent_id) ?? children.set(a.parent_id, []).get(a.parent_id)!).push(a);
  return { all, byId, byCode, children, postable: all.filter((a) => a.is_postable && a.is_active) };
}

/** Natural-sign balance: assets & expenses are debit-normal, the rest credit-normal. */
export function naturalBalance(type: AccType, debit: number, credit: number) {
  return type === "asset" || type === "expense" ? debit - credit : credit - debit;
}

/** Every row of a report function: the API returns at most 1000 per call. */
export async function rpcAll<R>(supabase: SupabaseClient, fn: string, args: Record<string, unknown>, order: string[] = [], max = 10000): Promise<R[]> {
  const PAGE = 1000;
  const out: R[] = [];
  for (let at = 0; at < max; at += PAGE) {
    let q = supabase.rpc(fn, args);
    for (const c of order) q = q.order(c);
    const { data, error } = await q.range(at, at + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as R[]));
    if ((data ?? []).length < PAGE) break;
  }
  return out;
}

export type Totals = Map<string, { debit: number; credit: number }>;

export async function accountTotals(
  supabase: SupabaseClient,
  company: string | null,
  from: string | null,
  to: string,
): Promise<Totals> {
  const { data, error } = await supabase.rpc("gl_account_totals", { p_company: company, p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  const m: Totals = new Map();
  for (const r of (data ?? []) as { account_id: string; debit: number; credit: number }[])
    m.set(r.account_id, { debit: Number(r.debit), credit: Number(r.credit) });
  return m;
}

/** Totals of several whole months, in the order given. One database call instead of one per month. */
export async function monthlyTotals(
  supabase: SupabaseClient,
  company: string | null,
  months: { from: string; to: string }[],
): Promise<Totals[]> {
  if (!months.length) return [];
  const from = months.reduce((a, m) => (m.from < a ? m.from : a), months[0].from);
  const to = months.reduce((a, m) => (m.to > a ? m.to : a), months[0].to);
  const byMonth = new Map<string, Totals>();
  const PAGE = 1000; // the API returns at most 1000 rows per call
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await supabase
      .rpc("gl_monthly_totals", { p_company: company, p_from: from, p_to: to })
      .order("month")
      .order("account_id")
      .range(at, at + PAGE - 1);
    if (error) {
      // the database update 0012 is not applied yet: ask month by month as before
      if (error.code === "PGRST202") return Promise.all(months.map((m) => accountTotals(supabase, company, m.from, m.to)));
      throw new Error(error.message);
    }
    const rows = (data ?? []) as { month: string; account_id: string; debit: number; credit: number }[];
    for (const r of rows) {
      const m = byMonth.get(r.month) ?? byMonth.set(r.month, new Map()).get(r.month)!;
      m.set(r.account_id, { debit: Number(r.debit), credit: Number(r.credit) });
    }
    if (rows.length < PAGE) break;
  }
  return months.map((m) => byMonth.get(m.from.slice(0, 7)) ?? new Map());
}

/** Natural balance of an account including all its descendants. */
export function rolledBalance(gl: Awaited<ReturnType<typeof loadGl>>, totals: Totals, acc: GlAccount): number {
  const own = totals.get(acc.id);
  let sum = own ? naturalBalance(acc.type, own.debit, own.credit) : 0;
  for (const c of gl.children.get(acc.id) ?? []) sum += rolledBalance(gl, totals, c);
  return sum;
}

export function sumType(gl: Awaited<ReturnType<typeof loadGl>>, totals: Totals, type: AccType) {
  let s = 0;
  for (const a of gl.all) {
    if (a.type !== type) continue;
    const t = totals.get(a.id);
    if (t) s += naturalBalance(type, t.debit, t.credit);
  }
  return s;
}

// ---------- dates ----------
const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function todayIso() {
  return isoDate(new Date());
}
export function monthBounds(ym?: string | null) {
  const now = new Date();
  const m = /^(\d{4})-(\d{2})$/.exec(ym ?? "");
  const year = m ? Number(m[1]) : now.getFullYear();
  const month = m ? Number(m[2]) : now.getMonth() + 1;
  return {
    year,
    month,
    ym: `${year}-${pad(month)}`,
    from: `${year}-${pad(month)}-01`,
    to: `${year}-${pad(month)}-${pad(new Date(year, month, 0).getDate())}`,
  };
}
export function lastMonths(n: number, endYm?: string) {
  const { year, month } = monthBounds(endYm);
  const out: ReturnType<typeof monthBounds>[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(year, month - 1 - i, 1);
    out.push(monthBounds(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`));
  }
  return out;
}

/** Company filter from the URL: a company id, or null for "all my companies". */
export function pickCompany(sp: Record<string, string | string[] | undefined>, companies: { id: string }[]) {
  const c = typeof sp.company === "string" ? sp.company : "";
  return companies.some((x) => x.id === c) ? c : companies.length === 1 ? companies[0].id : null;
}

type Gl = Awaited<ReturnType<typeof loadGl>>;

/** The second-level ancestor (e.g. 5300 "Government fees" for 5304), used to group charts. */
export function topGroup(gl: Gl, acc: GlAccount): GlAccount {
  let cur = acc;
  while (cur.parent_id) {
    const p = gl.byId.get(cur.parent_id);
    if (!p || !p.parent_id) return cur;
    cur = p;
  }
  return cur;
}

/** Sum natural balances per second-level group for one account type. */
export function byGroup(gl: Gl, totals: Totals, type: AccType) {
  const m = new Map<string, { acc: GlAccount; value: number }>();
  for (const a of gl.all) {
    if (a.type !== type) continue;
    const t = totals.get(a.id);
    if (!t) continue;
    const g = topGroup(gl, a);
    const cur = m.get(g.id) ?? { acc: g, value: 0 };
    cur.value += naturalBalance(type, t.debit, t.credit);
    m.set(g.id, cur);
  }
  return [...m.values()].sort((x, y) => y.value - x.value);
}

/** Read a string search param. */
export const sp1 = (sp: Record<string, string | string[] | undefined>, k: string) =>
  typeof sp[k] === "string" ? (sp[k] as string) : "";
