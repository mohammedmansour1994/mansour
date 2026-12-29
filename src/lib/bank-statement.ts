import { parseNum } from "./num";

/** One movement on a bank statement. `amount` is positive for money in, negative for money out. */
export type StatementRow = { date: string; text: string; amount: number; balance: number | null };
export type BookLine = { line_id: string; entry_date: string; debit: number; credit: number };
/** A statement as read from its file. `breaks`: movements whose balance does not follow from the one before, so the reading (or the file) needs a look. */
export type Statement = { rows: StatementRow[]; breaks: StatementRow[]; text: string };
export type StatementError = "unreadable" | "scan" | "locked" | "xls";

const HEAD = {
  date: /date|تاريخ/i,
  out: /debit|withdraw|paid out|مدين|سحب|خصم|مسحوب/i,
  in: /credit|deposit|paid in|دائن|إيداع|ايداع|مودع/i,
  balance: /balance|رصيد/i,
  amount: /amount|مبلغ|قيمة/i,
  text: /descri|detail|narrat|particular|remark|بيان|تفاصيل|وصف|شرح/i,
  ref: /reference|مرجع/i,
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
    const at = { date: find(HEAD.date), out: find(HEAD.out, HEAD.balance), in: find(HEAD.in, HEAD.balance), balance: find(HEAD.balance), amount: find(HEAD.amount, /debit|credit|balance|مدين|دائن|رصيد/i), text: find(HEAD.text), ref: find(HEAD.ref) };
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
      out.push({ date, text: [r[at.text], r[at.ref]].map((c) => String(c ?? "").trim()).filter((c, i, a) => c && a.indexOf(c) === i).join(" · "), amount, balance });
    }
    if (out.length) return rightSides(newestFirst(out) ? out.reverse() : out);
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

const mils = (n: number) => Math.round(n * 1000);
const follows = (prev: StatementRow, r: StatementRow, sign = 1) => prev.balance == null || r.balance == null || mils(prev.balance) + sign * mils(r.amount) === mils(r.balance);

/** Some sheets write money in under "debit", as the books do. The running balance says which way round the columns are. */
function rightSides(rows: StatementRow[]) {
  const ok = (sign: number) => rows.filter((r, i) => i > 0 && r.balance != null && rows[i - 1].balance != null && follows(rows[i - 1], r, sign)).length;
  return ok(-1) > ok(1) ? rows.map((r) => ({ ...r, amount: -r.amount })) : rows;
}

const toStatement = (rows: StatementRow[], text: string): Statement => ({ rows, text, breaks: rows.filter((r, i) => i > 0 && !follows(rows[i - 1], r)) });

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

/** The days a statement speaks for: the whole file, or one month of it. A file that stops well before the month ends says nothing about the days after. */
export function statementPeriod(all: StatementRow[], month: string): { from: string; to: string } {
  const first = all[0].date, last = all.at(-1)!.date;
  if (!month) return { from: first, to: last };
  const [y, m] = month.split("-").map(Number);
  const end = `${month}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}`;
  return { from: `${month}-01`, to: last >= end || (Date.parse(end) - Date.parse(last)) / 86400000 <= 5 ? end : last };
}

export type Finding<L extends BookLine> =
  | { kind: "amount" | "side" | "date"; row: StatementRow; line: L }
  | { kind: "missing"; row: StatementRow }
  | { kind: "double" | "extra"; line: L };

/** What does not agree between a statement and the books: each unmatched movement once, with the likely reason. */
export function compareStatement<L extends BookLine>(rows: StatementRow[], lines: L[], from = rows[0].date, to = rows.at(-1)!.date): { ids: Set<string>; matched: number; findings: Finding<L>[] } {
  const { ids, missing } = matchStatement(rows, lines);
  const val = (l: BookLine) => Math.round((Number(l.debit) - Number(l.credit)) * 1000) / 1000;
  const gap = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
  const free = lines.filter((l) => !ids.has(l.line_id));
  const inside = (l: BookLine) => l.entry_date >= from && l.entry_date <= to;
  const findings: Finding<L>[] = [];
  let left = missing;
  const take = (kind: "amount" | "side" | "date", fits: (r: StatementRow, l: L) => number | null) => {
    const pairs = left.flatMap((row) => free.flatMap((line) => { const d = fits(row, line); return d == null ? [] : [{ row, line, d }]; })).sort((a, b) => a.d - b.d);
    for (const { row, line } of pairs) {
      if (!left.includes(row) || !free.includes(line)) continue;
      findings.push({ kind, row, line });
      left = left.filter((r) => r !== row);
      free.splice(free.indexOf(line), 1);
    }
  };
  // recorded twice: an unmatched line equal to a matched one is a copy, not a mistake in another movement
  const copies = free.filter((l) => inside(l) && lines.some((m) => ids.has(m.line_id) && val(m) === val(l) && gap(m.entry_date, l.entry_date) <= 1));
  for (const c of copies) free.splice(free.indexOf(c), 1);
  take("side", (r, l) => (val(l) === -r.amount && gap(r.date, l.entry_date) <= 7 ? gap(r.date, l.entry_date) : null));
  take("date", (r, l) => (val(l) === r.amount && gap(r.date, l.entry_date) <= 45 ? gap(r.date, l.entry_date) : null));
  take("amount", (r, l) => {
    const a = Math.abs(r.amount), b = Math.abs(val(l));
    if (Math.sign(r.amount) !== Math.sign(val(l)) || gap(r.date, l.entry_date) > 3) return null;
    // a typing slip: nearly the same amount, the same digits in another order, or the decimal point moved
    const same = (n: number) => String(mils(n)).replace(/0+$/, "");
    const order = (n: number) => [...same(n)].sort().join("");
    const near = Math.abs(a - b) / Math.max(a, b);
    return near <= 0.05 || order(a) === order(b) || same(a) === same(b) ? near + gap(r.date, l.entry_date) : null;
  });
  for (const row of left) findings.push({ kind: "missing", row });
  for (const line of copies) findings.push({ kind: "double", line });
  for (const line of free) if (inside(line)) findings.push({ kind: "extra", line });
  return { ids, matched: rows.length - missing.length, findings };
}

/** Opens a statement (PDF, Excel or CSV) in the browser; the file is not sent anywhere. */
export async function openStatement(file: File): Promise<Statement | StatementError> {
  const buf = await file.arrayBuffer();
  const start = new TextDecoder("latin1").decode(buf.slice(0, 1024));
  if (start.includes("%PDF-")) return (await import("./bank-pdf")).readPdf(buf).then((r) => (typeof r === "string" ? r : toStatement(r.rows, r.text)));
  if (start.startsWith("PK")) {
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    let best: Statement | null = null;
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
      if (!rows) continue;
      const st = toStatement(rows, table.flat().filter((c) => typeof c === "string").join(" "));
      if (!st.breaks.length) return st;
      // a sheet someone rearranged can lose movements; another sheet of the file may hold the original
      if (!best || st.breaks.length / st.rows.length < best.breaks.length / best.rows.length) best = st;
    }
    return best ?? "unreadable";
  }
  if (start.startsWith("\u00d0\u00cf\u0011\u00e0")) return "xls"; // the old binary Excel format
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch { text = new TextDecoder("windows-1256").decode(buf); }
  // many banks give a web page saved under the name .xls
  if (/<table/i.test(text)) {
    const doc = new DOMParser().parseFromString(text, "text/html");
    const table = [...doc.querySelectorAll("tr")].filter((r) => !r.querySelector("table")).map((r) => [...r.children].map((c) => c.textContent?.replace(/\s+/g, " ").trim() ?? ""));
    const rows = readStatement(table);
    return rows ? toStatement(rows, table.flat().join(" ")) : "unreadable";
  }
  const table = parseCsv(text);
  const rows = readStatement(table);
  return rows ? toStatement(rows, table.flat().join(" ")) : "unreadable";
}
