import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accLabel, accountTotals, byGroup, isoDate, lastMonths, loadGl, monthlyTotals, rolledBalance, rpcAll, sumType, todayIso, type GlAccount, type Totals } from "@/lib/gl";
import { partyAging, sumOf, type OpenInvoice } from "@/lib/invoices";

export type PeriodKey = "month" | "quarter" | "year";
export const periodKey = (v: unknown): PeriodKey => (v === "month" || v === "year" ? v : "quarter");

const merge = (list: Totals[]): Totals => {
  const out: Totals = new Map();
  for (const m of list)
    for (const [id, v] of m) {
      const c = out.get(id) ?? { debit: 0, credit: 0 };
      out.set(id, { debit: c.debit + v.debit, credit: c.credit + v.credit });
    }
  return out;
};

/** Every finance figure of the dashboard, read from the posted entries and live invoices of the open company. */
export async function financeFigures(supabase: SupabaseClient, company: string, period: PeriodKey, lang: "ar" | "en") {
  const months = lastMonths(12), today = todayIso(), now = new Date();
  // the months of the period: this month, this calendar quarter so far, or this year so far
  const n = period === "month" ? 1 : period === "quarter" ? (now.getMonth() % 3) + 1 : now.getMonth() + 1;
  const from = months[12 - n].from, to = months[11].to;
  const count = (status: string[]) =>
    supabase.from("journal_entries").select("id", { count: "exact", head: true }).eq("company_id", company).in("status", status).gte("entry_date", from).lte("entry_date", to);
  const [gl, monthly, tot, ar, ap, openIn, posted, drafts, waiting, budgetRows, people] = await Promise.all([
    loadGl(supabase),
    monthlyTotals(supabase, company, months),
    accountTotals(supabase, company, null, today),
    partyAging(supabase, company, "sales", today),
    partyAging(supabase, company, "purchase", today),
    rpcAll<OpenInvoice>(supabase, "invoice_open", { p_company: company, p_direction: "sales", p_asof: today }),
    count(["posted", "reversed"]),
    count(["draft", "rejected"]),
    count(["submitted", "approved"]),
    supabase.from("budgets").select("account_id, amount").eq("company_id", company).eq("year", now.getFullYear()).gte("month", now.getMonth() + 2 - n).lte("month", now.getMonth() + 1),
    rpcAll<{ dim_id: string | null; revenue: number; expense: number }>(supabase, "gl_dimension_pnl", { p_company: company, p_from: from, p_to: to, p_dim: "employee" }),
  ]);

  const cur = merge(monthly.slice(12 - n));
  // the same number of months before the period, when they are all within the 12 loaded
  const prev = n <= 6 ? merge(monthly.slice(12 - 2 * n, 12 - n)) : null;
  const code = (c: string) => gl.byCode.get(c);
  const roll = (c: string, m: Totals = tot) => { const a = code(c); return a ? rolledBalance(gl, m, a) : 0; };
  const revenue = sumType(gl, cur, "revenue"), expense = sumType(gl, cur, "expense");

  // money: accounts under the cash box, and all other cash accounts (banks and cards)
  const under = (a: GlAccount, c: string) => { for (let x: GlAccount | undefined = a; x; x = x.parent_id ? gl.byId.get(x.parent_id) : undefined) if (x.code === c) return true; return false; };
  let box = 0, banks = 0;
  const cashNet = monthly.map(() => 0);
  for (const a of gl.all) {
    if (!a.is_cash) continue;
    const v = tot.get(a.id), b = v ? v.debit - v.credit : 0;
    if (under(a, "1110")) box += b; else banks += b;
    monthly.forEach((m, i) => { const x = m.get(a.id); if (x) cashNet[i] += x.debit - x.credit; });
  }
  // cash at each month end, worked back from today's balance
  const cashRun: number[] = [];
  for (let i = 11, b = box + banks; i >= 0; i--) { cashRun.unshift(b); b -= cashNet[i]; }

  const groups = byGroup(gl, cur, "expense").filter((g) => g.value > 0);
  const before = new Map(prev ? byGroup(gl, prev, "expense").map((g) => [g.acc.id, g.value]) : []);
  const budget = new Map<string, number>();
  for (const b of budgetRows.data ?? []) {
    let a = gl.byId.get(b.account_id);
    if (!a || a.type !== "expense") continue;
    while (a?.parent_id && gl.byId.get(a.parent_id)?.parent_id) a = gl.byId.get(a.parent_id);
    if (a) budget.set(a.id, (budget.get(a.id) ?? 0) + Number(b.amount));
  }
  const expenses = groups.map((g) => ({ id: g.acc.id, name: accLabel(g.acc, lang), value: g.value, budget: budget.get(g.acc.id) ?? 0, before: before.get(g.acc.id) ?? 0 }));

  const custody = code("1146"), inPeriod = (a: GlAccount): number => (cur.get(a.id)?.debit ?? 0) + (gl.children.get(a.id) ?? []).reduce((s, c) => s + inPeriod(c), 0);
  const liabilities = sumType(gl, tot, "liability");
  const equity = sumType(gl, tot, "equity") + sumType(gl, tot, "revenue") - sumType(gl, tot, "expense");
  const open = openIn.map((i) => ({ late: !!i.due_date && i.due_date < today, part: Number(i.left_amount) < Number(i.amount), left: Number(i.left_amount) }));
  const pick = (f: (x: (typeof open)[number]) => boolean) => { const l = open.filter(f); return { count: l.length, amount: l.reduce((s, x) => s + x.left, 0) }; };

  return {
    from, to, months: n, today, revenue, expense, profit: revenue - expense,
    prev: prev && { revenue: sumType(gl, prev, "revenue"), expense: sumType(gl, prev, "expense") },
    series: months.map((m, i) => ({ year: m.year, month: m.month, on: i >= 12 - n, revenue: sumType(gl, monthly[i], "revenue"), expense: sumType(gl, monthly[i], "expense"), cash: cashRun[i] })),
    box, banks, expenses,
    ar: { open: sumOf(ar, "open_total"), ledger: ["1131", "1132", "1139", "1160"].reduce((s, c) => s + roll(c), 0), late: sumOf(ar, "late_total"), lateCount: sumOf(ar, "late_count"), rows: ar },
    ap: { open: sumOf(ap, "open_total"), ledger: roll("2110"), late: sumOf(ap, "late_total"), lateCount: sumOf(ap, "late_count"), rows: ap },
    openInvoices: { total: pick(() => true), late: pick((x) => x.late), part: pick((x) => !x.late && x.part), later: pick((x) => !x.late && !x.part) },
    entries: { posted: posted.count ?? 0, draft: drafts.count ?? 0, waiting: waiting.count ?? 0 },
    custody: { held: roll("1146"), given: custody ? inPeriod(custody) : 0 },
    advances: ["1140", "1145", "1147", "1148"].map((c) => ({ id: code(c)?.id, name: accLabel(code(c), lang), value: roll(c) })),
    platforms: ["1131", "1132", "1139"].map((c) => ({ id: code(c)?.id, name: accLabel(code(c), lang), value: roll(c) })),
    liabilities, equity,
    drivers: people.filter((p) => p.dim_id && Number(p.revenue) > 0).map((p) => ({ id: p.dim_id!, revenue: Number(p.revenue), profit: Number(p.revenue) - Number(p.expense) })).sort((a, b) => a.profit - b.profit),
  };
}
export type FinanceFigures = Awaited<ReturnType<typeof financeFigures>>;

/** Last day of this month, and how many days are left until it. */
export function monthEnd() {
  const now = new Date(), end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { date: isoDate(end), left: end.getDate() - now.getDate() };
}
