import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type MoveType = "fine" | "deduction" | "talabat" | "cash" | "other";
export type Move = {
  key: string;
  type: MoveType;
  /** ISO date; empty for fines from before the monthly tracking. */
  date: string;
  /** True when only the month is known. */
  monthOnly: boolean;
  /** Arabic text, passed through the translator on screen. */
  label: string;
  detail: string | null;
  href: string | null;
  /** Adds to what the person owes the company. */
  debit: number;
  /** Takes away from what the person owes the company. */
  credit: number;
};
export type EmployeeStatement = {
  moves: (Move & { balance: number })[];
  balance: number;
  /** Owed from traffic fines, from the Talabat deductions sheet, from cash, and from the accounts (advances, custody, dues). */
  parts: { fines: number; talabat: number; cash: number; accounts: number };
  /** What the monthly dues sheet says, latest month first. Its totals already contain the unpaid fines. */
  sheet: Due[];
  /** Sticker costs: shown for information, not part of the balance (as on the fines screen). */
  stickers: number;
  /** Deductions written on salary months: for information, since the same deduction may already be listed above. */
  salaryDeductions: { month: string; amount: number; reason: string | null }[];
  /** Cash is recorded but the handover table is not in the database yet, so the cash balance cannot go down. */
  handoversMissing: boolean;
  errors: string[];
};

const PAGE = 1000; // the API returns at most 1000 rows per call
const round = (n: number) => Math.round(n * 1000) / 1000;
type Res = { data: unknown[] | null; error: { message: string; code?: string } | null };

async function readAll<R>(page: (from: number, to: number) => PromiseLike<Res>) {
  const rows: R[] = [];
  for (let at = 0; ; at += PAGE) {
    const { data, error } = await page(at, at + PAGE - 1);
    if (error) return { rows, error };
    rows.push(...((data ?? []) as R[]));
    if ((data ?? []).length < PAGE) return { rows, error: null };
  }
}

/** The table's database update has not been applied yet. */
const missing = (e: { code?: string } | null) => e?.code === "PGRST205" || e?.code === "42P01";

type FineAccount = { id: string; plate_no: string | null; traffic_fine_entries: { id: string; kind: "fine" | "sticker" | "deduction"; month: string | null; amount: number }[] };
type Daily = { id: string; work_date: string; platform: string; cash_collected: number };
type Handover = { id: string; handover_date: string; amount: number; received_by: string | null; reference: string | null };
type Line = {
  id: string; line_no: number; debit: number; credit: number; description: string | null;
  journal_entries: { id: string; entry_no: number; entry_date: string; description: string; source: string };
  gl_accounts: { code: string; name_ar: string };
};
export type Due = { id: string; month: string; total_due: number; fines_included: number | null; signed_amount: number | null; remarks: string | null };
type Salary = { month: string; deductions: number; deduction_reason: string | null };

/**
 * Everything recorded on one person, in one list: traffic fines and what was deducted for them, cash
 * collected and handed over, and the movements on their own accounts in the ledger. The database
 * returns only what the reader may see.
 */
export async function employeeStatement(supabase: SupabaseClient, id: string, companyId: string): Promise<EmployeeStatement> {
  const [fines, daily, handovers, lines, salaries, dues] = await Promise.all([
    readAll<FineAccount>((a, b) =>
      supabase.from("traffic_fine_accounts").select("id, plate_no, traffic_fine_entries(id, kind, month, amount)").eq("employee_id", id).order("id").range(a, b)),
    readAll<Daily>((a, b) =>
      supabase.from("driver_daily").select("id, work_date, platform, cash_collected").eq("employee_id", id).gt("cash_collected", 0).order("work_date").order("id").range(a, b)),
    readAll<Handover>((a, b) =>
      supabase.from("cash_handovers").select("id, handover_date, amount, received_by, reference").eq("employee_id", id).order("handover_date").order("id").range(a, b)),
    readAll<Line>((a, b) =>
      supabase
        .from("journal_lines")
        .select("id, line_no, debit, credit, description, journal_entries!inner(id, entry_no, entry_date, description, source, status, company_id), gl_accounts!inner(code, name_ar, subledger)")
        .eq("employee_id", id)
        .eq("gl_accounts.subledger", "employee")
        .eq("journal_entries.company_id", companyId)
        .in("journal_entries.status", ["posted", "reversed"])
        .order("id")
        .range(a, b)),
    readAll<Salary>((a, b) =>
      supabase.from("salary_months").select("month, deductions, deduction_reason").eq("employee_id", id).gt("deductions", 0).order("month", { ascending: false }).range(a, b)),
    readAll<Due>((a, b) =>
      supabase.from("driver_dues").select("id, month, total_due, fines_included, signed_amount, remarks").eq("employee_id", id).order("month", { ascending: false }).range(a, b)),
  ]);

  const PLATFORM: Record<string, string> = { talabat: "طلبات", keeta: "كيتا" };
  const moves: Move[] = [];
  let stickers = 0;
  for (const a of fines.rows)
    for (const e of a.traffic_fine_entries) {
      const amount = Number(e.amount);
      if (e.kind === "sticker") {
        stickers += amount;
        continue;
      }
      const fine = e.kind === "fine";
      moves.push({
        key: e.id, type: fine ? "fine" : "deduction", date: e.month ?? "", monthOnly: true,
        label: fine ? "مخالفات مرورية" : "خصم مخالفات من السائق", detail: a.plate_no, href: `/fines/${a.id}`,
        debit: fine ? amount : 0, credit: fine ? 0 : amount,
      });
    }
  // Each sheet row is a balance, not a charge, so only the latest one counts, without the fines listed above.
  const due = dues.rows.find((d) => d.fines_included != null);
  const rest = due ? round(Number(due.total_due) - Number(due.fines_included)) : 0;
  if (due && rest > 0)
    moves.push({
      key: due.id, type: "talabat", date: due.month, monthOnly: true, label: "خصومات طلبات",
      detail: "رصيد الشيت بدون المخالفات", href: null, debit: rest, credit: 0,
    });
  for (const d of daily.rows)
    moves.push({
      key: d.id, type: "cash", date: d.work_date, monthOnly: false, label: "مبيعات كاش حصّلها السائق",
      detail: PLATFORM[d.platform] ?? null, href: null, debit: Number(d.cash_collected), credit: 0,
    });
  for (const h of handovers.rows)
    moves.push({
      key: h.id, type: "cash", date: h.handover_date, monthOnly: false, label: "تسليم كاش للشركة",
      detail: [h.received_by, h.reference].filter(Boolean).join(" · ") || null, href: null, debit: 0, credit: Number(h.amount),
    });
  for (const l of lines.rows) {
    const e = l.journal_entries;
    const debit = Number(l.debit), credit = Number(l.credit);
    moves.push({
      key: l.id,
      type: e.source === "employee" && l.gl_accounts.code === "1147" && debit > 0 ? "fine" : e.source === "employee" && credit > 0 && ["1140", "1147"].includes(l.gl_accounts.code) ? "deduction" : "other",
      date: e.entry_date, monthOnly: false, label: l.gl_accounts.name_ar, detail: l.description || e.description,
      href: `/finance/journal/${e.id}`, debit, credit,
    });
  }

  // Oldest first; within a day, what was added comes before what was taken away.
  moves.sort((a, b) => a.date.localeCompare(b.date) || Number(a.credit > 0) - Number(b.credit > 0) || a.key.localeCompare(b.key));
  let balance = 0;
  const withBalance = moves.map((m) => ({ ...m, balance: (balance = round(balance + m.debit - m.credit)) }));
  const fineIds = new Set(fines.rows.flatMap((a) => a.traffic_fine_entries.map((e) => e.id)));
  const part = (f: (m: Move) => boolean) => round(moves.filter(f).reduce((s, m) => s + m.debit - m.credit, 0));

  return {
    moves: withBalance,
    balance,
    parts: {
      fines: part((m) => fineIds.has(m.key)),
      talabat: part((m) => m.type === "talabat"),
      cash: part((m) => m.type === "cash"),
      accounts: part((m) => !fineIds.has(m.key) && m.type !== "cash" && m.type !== "talabat"),
    },
    sheet: dues.rows,
    stickers: round(stickers),
    salaryDeductions: salaries.rows.map((s) => ({ month: s.month, amount: Number(s.deductions), reason: s.deduction_reason })),
    handoversMissing: missing(handovers.error) && daily.rows.length > 0,
    errors: [fines.error, daily.error, handovers.error, lines.error, salaries.error, dues.error].flatMap((e) => (e && !missing(e) ? [e.message] : [])),
  };
}
