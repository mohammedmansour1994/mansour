import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { T } from "@/lib/i18n";
import {
  accLabel, accountTotals, isoDate, loadGl, monthBounds, monthlyTotals, rolledBalance, rpcAll, sumType, todayIso, topGroup, type AccType, type GlAccount, type Totals,
} from "@/lib/gl";
import { partyAging, sumOf } from "@/lib/invoices";

export type Gl = Awaited<ReturnType<typeof loadGl>>;
type Month = ReturnType<typeof monthBounds>;

export const RECEIVABLE = ["1131", "1132", "1139", "1160"];
export const PAYABLE = ["2110"];

/** Ids of the accounts with these codes and everything below them. */
export function under(gl: Gl, codes: string[]) {
  const out = new Set<string>();
  const add = (a?: GlAccount) => { if (!a) return; out.add(a.id); (gl.children.get(a.id) ?? []).forEach(add); };
  codes.forEach((c) => add(gl.byCode.get(c)));
  return out;
}

/** Debits and credits of a set of accounts. */
export function moves(tot: Totals, ids: Set<string>) {
  let debit = 0, credit = 0;
  for (const id of ids) { const x = tot.get(id); if (x) { debit += x.debit; credit += x.credit; } }
  return { debit, credit };
}

/** Months from the first one asked for to the last, newest last. */
export function monthsBack(ym: string, n: number): Month[] {
  const { year, month } = monthBounds(ym);
  return Array.from({ length: n }, (_, i) => { const d = new Date(year, month - n + i, 1); return monthBounds(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); });
}
export const dayBefore = (iso: string) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() - 1); return isoDate(d); };

/** Average days to collect (or to pay) at each month end: the balance against the last three months billed. */
export function daysOutstanding(monthly: Totals[], ids: Set<string>, closing: number, side: "debit" | "credit") {
  const flow = monthly.map((m) => moves(m, ids));
  const sign = side === "debit" ? 1 : -1, bal: number[] = [];
  for (let i = flow.length - 1, b = closing; i >= 0; i--) { bal.unshift(b); b -= sign * (flow[i].debit - flow[i].credit); }
  return flow.map((_, i) => {
    const last = flow.slice(Math.max(0, i - 2), i + 1).filter((f) => f[side] > 0.0005), billed = last.reduce((s, f) => s + f[side], 0);
    return { days: billed > 0 && bal[i] > 0 ? Math.round((bal[i] / billed) * 30 * last.length) : 0, billed: flow[i][side], settled: flow[i][side === "debit" ? "credit" : "debit"], balance: bal[i] };
  });
}

// ---------- month close ----------
export type CloseTask = { key: string; name: string; note: string; href: string; due: string; state: "done" | "diff" | "todo"; late: number };
export type CloseMonth = { ym: string; tasks: CloseTask[]; done: number; closed: boolean };

/** What still stands between a month and its closing. Every step is read from the books, nobody ticks it by hand. */
export async function closeStatus(supabase: SupabaseClient, company: string, months: Month[], t: T, money: (n: number) => string, lang: "ar" | "en"): Promise<CloseMonth[]> {
  const today = todayIso(), first = months[0].from, last = months[months.length - 1].to;
  const [gl, monthly, open, recs, periods, assets, dep, asof, ar, ap] = await Promise.all([
    loadGl(supabase),
    monthlyTotals(supabase, company, months),
    supabase.from("journal_entries").select("entry_date").eq("company_id", company).in("status", ["draft", "submitted", "approved", "rejected"]).gte("entry_date", first).lte("entry_date", last).limit(5000),
    supabase.from("bank_reconciliations").select("account_id, statement_date").eq("company_id", company).gte("statement_date", first),
    supabase.from("fiscal_periods").select("year, month, status").eq("company_id", company),
    supabase.from("fixed_assets").select("start_month, status").eq("company_id", company),
    supabase.from("asset_depreciation").select("month").eq("company_id", company).gte("month", first),
    Promise.all(months.map((m) => accountTotals(supabase, company, null, m.to))),
    Promise.all(months.map((m) => partyAging(supabase, company, "sales", m.to))),
    Promise.all(months.map((m) => partyAging(supabase, company, "purchase", m.to))),
  ]);
  const box = under(gl, ["1110"]);
  return months.map((m, i) => {
    const tasks: CloseTask[] = [];
    const add = (key: string, days: number, name: string, state: CloseTask["state"], note: string, href: string) => {
      const d = new Date(`${m.to}T00:00:00`); d.setDate(d.getDate() + days);
      const due = isoDate(d);
      tasks.push({ key, name, note, href, due, state, late: state !== "done" && today > due ? Math.round((Date.parse(today) - Date.parse(due)) / 864e5) : 0 });
    };
    const roll = (c: string, tot: Totals) => { const a = gl.byCode.get(c); return a ? rolledBalance(gl, tot, a) : 0; };
    const drafts = (open.data ?? []).filter((e) => e.entry_date >= m.from && e.entry_date <= m.to).length;
    add("post", 3, t("ترحيل كل قيود الشهر"), drafts ? "diff" : "done", drafts ? `${drafts} ${t("قيد لم يُرحَّل")}` : t("كل القيود مُرحَّلة"), `/finance/journal?from=${m.from}&to=${m.to}&status=draft`);
    const rev = sumType(gl, monthly[i], "revenue");
    add("rev", 3, t("تسجيل إيراد الشهر"), rev > 0 ? "done" : "todo", rev > 0 ? money(rev) : t("لا يوجد إيراد مُرحَّل"), `/finance/invoices`);
    const pay = roll("5100", monthly[i]) + roll("5200", monthly[i]);
    add("pay", 2, t("تسجيل رواتب الشهر"), pay > 0 ? "done" : "todo", pay > 0 ? money(pay) : t("لا توجد رواتب مُرحَّلة"), `/payroll`);
    for (const a of gl.all) {
      const x = a.is_cash && !box.has(a.id) ? monthly[i].get(a.id) : undefined;
      if (!x || (!x.debit && !x.credit)) continue;
      const ok = (recs.data ?? []).some((r) => r.account_id === a.id && r.statement_date >= m.to);
      add(`bank-${a.id}`, 5, `${t("تسوية")} ${accLabel(a, lang)}`, ok ? "done" : "todo", ok ? t("مطابق لكشف البنك") : t("لم تُطابَق مع كشف البنك"), `/finance/reconcile?account=${a.id}`);
    }
    for (const [key, name, rows, codes, href] of [["ar", t("مطابقة العملاء"), ar[i], RECEIVABLE, "/finance/ar"], ["ap", t("مطابقة الموردين"), ap[i], PAYABLE, "/finance/ap"]] as const) {
      const diff = Math.round((codes.reduce((s, c) => s + roll(c, asof[i]), 0) - sumOf(rows, "open_total")) * 1000) / 1000;
      add(key, 5, name, Math.abs(diff) < 0.01 ? "done" : "diff", Math.abs(diff) < 0.01 ? t("الفواتير مطابقة للأستاذ") : `${t("فرق")} ${money(diff)}`, href);
    }
    const held = roll("1146", asof[i]);
    add("hold", 3, t("تسوية العهد النقدية"), Math.abs(held) < 0.01 ? "done" : "diff", Math.abs(held) < 0.01 ? t("لا توجد عهد مفتوحة") : `${money(held)} ${t("لم تُسوَّ")}`, `/finance/accounts`);
    if ((assets.data ?? []).some((a) => a.status === "active" && String(a.start_month).slice(0, 7) <= m.ym)) {
      const ok = (dep.data ?? []).some((d) => String(d.month).slice(0, 7) === m.ym);
      add("dep", 3, t("تسجيل إهلاك الشهر"), ok ? "done" : "todo", ok ? t("مُسجَّل") : t("لم يُسجَّل بعد"), `/finance/assets`);
    }
    const closed = (periods.data ?? []).some((p) => p.year === m.year && p.month === m.month && p.status === "closed");
    add("lock", 7, t("قفل الشهر"), closed ? "done" : "todo", closed ? t("مقفول") : t("مفتوح للتسجيل"), `/finance/periods?year=${m.year}`);
    return { ym: m.ym, tasks, done: tasks.filter((x) => x.state === "done").length, closed };
  });
}

// ---------- statements ----------
export type FsKind = "line" | "sub" | "grand";
export type FsRow = { k: string; label: string; code?: string; d: number; p?: string; kind: FsKind; a: number; b: number; good?: boolean; acc?: string };
export const FS_TABS = { bs: "الميزانية", nature: "الأرباح والخسائر حسب النوع", fn: "الأرباح والخسائر حسب الوظيفة", cf: "التدفقات النقدية", eq: "التغير في حقوق الملكية" } as const;
export type FsTab = keyof typeof FS_TABS;
export const FS_COLS = { "m-prev": "الشهر مقابل الشهر السابق", "m-bud": "الشهر مقابل الموازنة", "y-bud": "من أول السنة مقابل الموازنة", "y-ly": "من أول السنة مقابل السنة السابقة" } as const;
export type FsCol = keyof typeof FS_COLS;

const NATURE: [string, string, string[]][] = [
  ["staff", "الرواتب والأجور", ["5100", "5200", "5960"]],
  ["fleet", "السيارات والوقود", ["5500", "5600", "5910", "5920", "5930", "5940", "5950"]],
  ["home", "السكن", ["5400"]],
  ["gov", "مصروفات حكومية", ["5300"]],
  ["admin", "مصروفات إدارية وأخرى", []],
];
const FUNCTION: [string, string, string[]][] = [
  ["cost", "تكلفة التشغيل", ["5100", "5300", "5400", "5500", "5600", "5910", "5920", "5930", "5940", "5950"]],
  ["admin", "المصروفات الإدارية والعمومية", []],
];

const near = (n: number) => Math.abs(n) < 0.0005;

export async function loadStatement(supabase: SupabaseClient, company: string | null, ym: string, tab: FsTab, col: FsCol, lang: "ar" | "en", t: T) {
  const mb = monthBounds(ym), ytd = col.startsWith("y"), flow = tab === "nature" || tab === "fn";
  const prev = monthsBack(ym, 2)[0], budgeted = col.endsWith("bud") && flow;
  const from = ytd ? `${mb.year}-01-01` : mb.from, to = mb.to;
  const ly = monthBounds(`${mb.year - 1}-${ym.slice(5)}`);
  const cmp = ytd ? { from: `${mb.year - 1}-01-01`, to: ly.to } : { from: prev.from, to: prev.to };
  const at = ytd ? `${mb.year - 1}-12-31` : prev.to;
  const gl = await loadGl(supabase);
  const L = (a: GlAccount) => accLabel(a, lang);
  const rows: FsRow[] = [];

  /** An account and its descendants, leaving out the empty ones. */
  const tree = (list: GlAccount[], v: (a: GlAccount) => [number, number], d: number, p: string | undefined, good: boolean) => {
    for (const a of list) {
      const [x, y] = v(a);
      const kids = (gl.children.get(a.id) ?? []);
      if (near(x) && near(y) && !kids.some((c) => v(c).some((n) => !near(n)))) continue;
      rows.push({ k: `a-${a.code}`, label: L(a), code: a.code, d, p, kind: "line", a: x, b: y, good, acc: a.id });
      tree(kids, v, d + 1, `a-${a.code}`, good);
    }
  };
  const total = (k: string, label: string, a: number, b: number, kind: FsKind = "sub", good = true) => rows.push({ k, label: t(label), d: 0, kind, a, b, good });

  if (flow) {
    const [cur, was, bud] = await Promise.all([
      accountTotals(supabase, company, from, to),
      budgeted ? Promise.resolve(new Map() as Totals) : accountTotals(supabase, company, cmp.from, cmp.to),
      budgeted
        ? (() => { let q = supabase.from("budgets").select("account_id, amount").eq("year", mb.year).lte("month", mb.month); if (!ytd) q = q.eq("month", mb.month); if (company) q = q.eq("company_id", company); return q.limit(10000); })()
        : Promise.resolve({ data: [] as { account_id: string; amount: number }[] }),
    ]);
    if (budgeted) for (const r of bud.data ?? []) {
      const a = gl.byId.get(r.account_id); if (!a) continue;
      const c = was.get(a.id) ?? { debit: 0, credit: 0 }, n = Number(r.amount);
      was.set(a.id, a.type === "expense" ? { debit: c.debit + n, credit: c.credit } : { debit: c.debit, credit: c.credit + n });
    }
    // expenses are shown as they act on the profit: negative
    const v = (a: GlAccount): [number, number] => { const s = a.type === "expense" ? -1 : 1; return [s * rolledBalance(gl, cur, a), s * rolledBalance(gl, was, a)]; };
    const tops = (type: AccType) => { const m = new Map<string, GlAccount>(); for (const a of gl.all) if (a.type === type && (a.parent_id || a.is_postable)) { const g = topGroup(gl, a); m.set(g.id, g); } return [...m.values()].sort((x, y) => x.code.localeCompare(y.code)); };
    const run = [0, 0];
    const bucket = (k: string, label: string, list: GlAccount[]) => {
      const s = list.reduce((x, a) => { const [p, q] = v(a); return [x[0] + p, x[1] + q]; }, [0, 0]);
      run[0] += s[0]; run[1] += s[1];
      if (near(s[0]) && near(s[1]) && k !== "rev") return;
      rows.push({ k, label: t(label), d: 0, kind: "line", a: s[0], b: s[1], good: true });
      tree(list, v, 1, k, true);
    };
    bucket("rev", "الإيرادات", tops("revenue"));
    const exp = tops("expense"), DEP = ["5975"], BANK = ["5970"], plan = tab === "nature" ? NATURE : FUNCTION;
    const named = new Set([...plan.flatMap((p) => p[2]), ...DEP, ...BANK]);
    for (const [k, label, codes] of plan) {
      bucket(k, label, exp.filter((a) => (codes.length ? codes.includes(a.code) : !named.has(a.code))));
      if (tab === "fn" && k === "cost") total("gross", "مجمل الربح", run[0], run[1]);
    }
    total("ebitda", "الربح قبل الإهلاك ورسوم البنوك", run[0], run[1]);
    bucket("dep", "الإهلاك", exp.filter((a) => DEP.includes(a.code)));
    bucket("bank", "رسوم بنكية", exp.filter((a) => BANK.includes(a.code)));
    total("net", run[0] >= 0 ? "صافي الربح" : "صافي الخسارة", run[0], run[1], "grand");
    return { gl, rows, from, to, cmp: budgeted ? null : cmp, budget: budgeted, hasBudget: (bud.data ?? []).length > 0 };
  }

  if (tab === "bs") {
    const [cur, was] = await Promise.all([accountTotals(supabase, company, null, to), accountTotals(supabase, company, null, at)]);
    const v = (a: GlAccount): [number, number] => [rolledBalance(gl, cur, a), rolledBalance(gl, was, a)];
    const sum = (type: AccType): [number, number] => [sumType(gl, cur, type), sumType(gl, was, type)];
    const roots = (type: AccType) => gl.all.filter((a) => a.type === type && !a.parent_id).flatMap((a) => (a.is_postable ? [a] : gl.children.get(a.id) ?? []));
    const A = sum("asset"), Li = sum("liability"), E = sum("equity"), P: [number, number] = [sumType(gl, cur, "revenue") - sumType(gl, cur, "expense"), sumType(gl, was, "revenue") - sumType(gl, was, "expense")];
    tree(roots("asset"), v, 0, undefined, true);
    total("ta", "إجمالي الأصول", A[0], A[1]);
    tree(roots("liability"), v, 0, undefined, false);
    total("tl", "إجمالي الخصوم", Li[0], Li[1], "sub", false);
    tree(roots("equity"), v, 0, undefined, true);
    rows.push({ k: "profit", label: t("أرباح (خسائر) لم تُقفل بعد"), d: 0, kind: "line", a: P[0], b: P[1], good: true });
    total("te", "إجمالي حقوق الملكية", E[0] + P[0], E[1] + P[1]);
    total("tle", "إجمالي الخصوم وحقوق الملكية", Li[0] + E[0] + P[0], Li[1] + E[1] + P[1], "grand");
    return { gl, rows, from, to, cmp: { from: at, to: at }, budget: false, hasBudget: false };
  }

  const cashOf = (tot: Totals) => gl.all.reduce((s, a) => { const x = a.is_cash ? tot.get(a.id) : undefined; return s + (x ? x.debit - x.credit : 0); }, 0);
  const cr = ytd || !col.endsWith("bud") ? cmp : { from: prev.from, to: prev.to };
  if (tab === "cf") {
    type Flow = { category: string | null; account_id: string; amount: number };
    const [f1, f2, o1, o2] = await Promise.all([
      rpcAll<Flow>(supabase, "cash_flow", { p_company: company, p_from: from, p_to: to }),
      rpcAll<Flow>(supabase, "cash_flow", { p_company: company, p_from: cr.from, p_to: cr.to }),
      accountTotals(supabase, company, null, dayBefore(from)),
      accountTotals(supabase, company, null, dayBefore(cr.from)),
    ]);
    const o = [cashOf(o1), cashOf(o2)], run = [...o];
    total("open", "رصيد النقدية أول الفترة", o[0], o[1]);
    for (const [cat, label] of [["operating", "صافي النقد من التشغيل"], ["investing", "صافي النقد من الاستثمار"], ["financing", "صافي النقد من التمويل"]] as const) {
      const m = new Map<string, [number, number]>();
      [f1, f2].forEach((f, i) => f.filter((x) => (x.category ?? "operating") === cat).forEach((x) => { const c = m.get(x.account_id) ?? m.set(x.account_id, [0, 0]).get(x.account_id)!; c[i] += Number(x.amount); }));
      const s = [...m.values()].reduce((x, y) => [x[0] + y[0], x[1] + y[1]], [0, 0]);
      run[0] += s[0]; run[1] += s[1];
      rows.push({ k: cat, label: t(label), d: 0, kind: "line", a: s[0], b: s[1], good: true });
      for (const [id, [x, y]] of [...m].sort((p, q) => Math.abs(q[1][0]) - Math.abs(p[1][0]))) {
        const a = gl.byId.get(id);
        if (a && !(near(x) && near(y))) rows.push({ k: `${cat}-${a.code}`, label: L(a), code: a.code, d: 1, p: cat, kind: "line", a: x, b: y, good: true, acc: a.id });
      }
    }
    total("close", "رصيد النقدية آخر الفترة", run[0], run[1], "grand");
    return { gl, rows, from, to, cmp: cr, budget: false, hasBudget: false };
  }

  const [m1, m2, o1, o2] = await Promise.all([
    accountTotals(supabase, company, from, to), accountTotals(supabase, company, cr.from, cr.to),
    accountTotals(supabase, company, null, dayBefore(from)), accountTotals(supabase, company, null, dayBefore(cr.from)),
  ]);
  const own = (x: Totals) => sumType(gl, x, "equity") + sumType(gl, x, "revenue") - sumType(gl, x, "expense");
  const o = [own(o1), own(o2)], p = [m1, m2].map((x) => sumType(gl, x, "revenue") - sumType(gl, x, "expense")), e = [m1, m2].map((x) => sumType(gl, x, "equity"));
  total("open", "حقوق الملكية أول الفترة", o[0], o[1]);
  tree(gl.all.filter((a) => a.type === "equity" && !a.parent_id).flatMap((a) => (a.is_postable ? [a] : gl.children.get(a.id) ?? [])), (a) => { const n = (x: Totals): number => rolledBalance(gl, x, a); return [n(m1), n(m2)]; }, 0, undefined, true);
  rows.push({ k: "profit", label: t("صافي ربح (خسارة) الفترة"), d: 0, kind: "line", a: p[0], b: p[1], good: true });
  total("close", "حقوق الملكية آخر الفترة", o[0] + e[0] + p[0], o[1] + e[1] + p[1], "grand");
  return { gl, rows, from, to, cmp: cr, budget: false, hasBudget: false };
}
