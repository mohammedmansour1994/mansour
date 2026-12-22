import { parseNum } from "./num";

/** One movement on a bank statement. `amount` is positive for money in, negative for money out. */
export type StatementRow = { date: string; text: string; amount: number; balance: number | null };
type BookLine = { line_id: string; entry_date: string; debit: number; credit: number };

const HEAD = {
  date: /date|تاريخ/i,
  out: /debit|withdraw|paid out|مدين|سحب|خصم|مسحوب/i,
  in: /credit|deposit|paid in|دائن|إيداع|ايداع|مودع/i,
  balance: /balance|رصيد/i,
  amount: /amount|مبلغ|قيمة/i,
  text: /descri|detail|narrat|particular|remark|بيان|تفاصيل|وصف|شرح/i,
};
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** A date as banks write it (day first), or an Excel date. Returns yyyy-mm-dd, or "" when it is not a date. */
export function parseDate(v: unknown): string {
  const iso = (y: number, m: number, d: number) => {
    const x = new Date(Date.UTC(y < 100 ? 2000 + y : y, m - 1, d));
    return m >= 1 && m <= 12 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : "";
  };
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  const s = digits(String(v ?? "")).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{1,2})[-/\s]([a-z]{3})[a-z]*[-/\s,]+(\d{2,4})/i);
  return m ? iso(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]) : "";
}

/** An amount that may be negative: -5, (5), 5-, or "5 DR". */
export function signed(v: unknown): number {
  if (typeof v === "number") return Math.round(v * 1000) / 1000;
  const s = digits(String(v ?? "")).trim();
  const minus = /^[-−(]|[-−]$|\bdr\b/i.test(s);
  return parseNum(s.replace(/[^\d.,٫٬]/g, "")) * (minus ? -1 : 1);
}

/** Splits a CSV file, with quoted cells, on the separator it uses. */
export function parseCsv(text: string): string[][] {
  const first = text.replace(/^\ufeff/, "");
  const sep = [",", ";", "\t"].map((c) => [c, first.slice(0, 3000).split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < first.length; i++) {
    const c = first[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (first[i + 1] === '"') cell += first[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1)!.push(cell.replace(/\r$/, "")); cell = ""; rows.push([]); }
    else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

/** Finds the heading row and reads the movements under it, oldest first. Null when the columns are not recognised. */
export function readStatement(table: unknown[][]): StatementRow[] | null {
  for (let h = 0; h < Math.min(table.length, 40); h++) {
    const head = Array.from(table[h] ?? [], (c) => String(c ?? ""));
    const find = (re: RegExp, not?: RegExp) => head.findIndex((c) => re.test(c) && !(not && not.test(c)));
    const at = { date: find(HEAD.date), out: find(HEAD.out, HEAD.balance), in: find(HEAD.in, HEAD.balance), balance: find(HEAD.balance), amount: find(HEAD.amount, /debit|credit|balance|مدين|دائن|رصيد/i), text: find(HEAD.text) };
    // a single column named "Debit/Credit" holds signed amounts or only a DR/CR mark
    const split = at.in >= 0 && at.out >= 0 && at.in !== at.out;
    if (at.date < 0 || (!split && at.amount < 0)) continue;
    const mark = !split && at.in >= 0 ? at.in : find(/^(type|dr\/?cr|cr\/?dr|النوع)$/i);
    const out: StatementRow[] = [];
    for (const r of table.slice(h + 1)) {
      const date = parseDate(r[at.date]);
      if (!date) continue;
      let amount = split ? Math.abs(signed(r[at.in])) - Math.abs(signed(r[at.out])) : signed(r[at.amount]);
      if (!split && mark >= 0 && /^\s*(d|dr|debit|مدين|سحب)\s*$/i.test(String(r[mark] ?? ""))) amount = -Math.abs(amount);
      amount = Math.round(amount * 1000) / 1000;
      if (!amount) continue;
      const balance = at.balance >= 0 && String(r[at.balance] ?? "").trim() !== "" ? signed(r[at.balance]) : null;
      out.push({ date, text: String(r[at.text] ?? "").trim(), amount, balance });
    }
    if (out.length) return newestFirst(out) ? out.reverse() : out;
  }
  return null;
}

/** Dates say the order; within one date the running balance does. */
function newestFirst(rows: StatementRow[]) {
  const a = rows[0], z = rows.at(-1)!;
  if (a.date !== z.date) return a.date > z.date;
  const b = rows[1];
  return !!b && a.balance != null && b.balance != null && Math.abs(b.balance + a.amount - a.balance) < 0.0005 && Math.abs(a.balance + b.amount - b.balance) >= 0.0005;
}

/** Pairs each statement row with a book line of the same amount, the nearest date first, at most `days` apart. */
export function matchStatement(rows: StatementRow[], lines: BookLine[], days = 7) {
  const gap = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
  const pairs = rows
    .flatMap((r, i) => lines.filter((l) => Math.round((Number(l.debit) - Number(l.credit)) * 1000) === Math.round(r.amount * 1000)).map((l) => ({ i, id: l.line_id, d: gap(r.date, l.entry_date) })))
    .filter((p) => p.d <= days)
    .sort((a, b) => a.d - b.d);
  const ids = new Set<string>(), used = new Set<number>();
  for (const p of pairs) if (!ids.has(p.id) && !used.has(p.i)) { ids.add(p.id); used.add(p.i); }
  return { ids, missing: rows.filter((_, i) => !used.has(i)) };
}

/** Opens a CSV or Excel statement in the browser; the file is not sent anywhere. */
export async function openStatement(file: File): Promise<StatementRow[] | null> {
  if (!/\.xlsx$/i.test(file.name)) {
    const buf = await file.arrayBuffer();
    let text: string;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("windows-1256").decode(buf); }
    return readStatement(parseCsv(text));
  }
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  for (const ws of wb.worksheets) {
    const table: unknown[][] = [];
    ws.eachRow((row) => {
      const cells: unknown[] = [];
      row.eachCell({ includeEmpty: true }, (c, n) => {
        const v = c.value;
        cells[n - 1] = v && typeof v === "object" && !(v instanceof Date) ? ("result" in v ? v.result : c.text) : v;
      });
      table.push(cells);
    });
    const rows = readStatement(table);
    if (rows) return rows;
  }
  return null;
}
