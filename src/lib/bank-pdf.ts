import { parseDate, readStatement, signed, type StatementError, type StatementRow } from "./bank-statement";

type Cell = { text: string; x: number; r: number };
type ColName = "Date" | "Description" | "Debit" | "Credit" | "Balance" | "Amount" | "Skip";

const MONEY = /^[-+−(]?\s*(?:\d{1,3}(?:[,٬]\d{3})+|\d+)[.٫]\d{2,3}\s*\)?\s*[-−]?\s*(?:cr|dr)?\.?$/i;
const DATE = /^(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/\s][a-z]{3,9}[-/\s,]+\d{2,4})(?=\s|$)/i;
const latin = (s: string) => s.normalize("NFKC").replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[\u200e\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
const HEADS: [ColName, RegExp][] = [
  ["Skip", /val(ue|\.)?\s*(date|dt)|تاريخ\s*(القيمة|الحق|الاستحقاق)/i], // the value date is not the day of the movement
  ["Balance", /balance|رصيد/i],
  ["Debit", /^(debits?|withdraw\w*|paid out|money out|dr)\b|^(مدين|سحب|مسحوبات|خصم)/i],
  ["Credit", /^(credits?|deposits?|paid in|money in|cr)\b|^(دائن|ايداع|إيداع|إيداعات|ايداعات)/i],
  ["Amount", /amount|مبلغ|قيمة/i],
  ["Date", /date|تاريخ/i],
  ["Description", /descri|detail|narrat|particular|remark|reference|بيان|تفاصيل|وصف|شرح/i],
];
/** Some PDFs hold Arabic words back to front, so a heading is tried both ways. */
const headOf = (s: string): ColName | null => {
  if (s.length > 40) return null;
  const back = /[\u0600-\u06ff]/.test(s) ? [...s].reverse().join("") : s;
  return HEADS.find(([, re]) => re.test(s) || re.test(back))?.[0] ?? null;
};

/** The lines of every page, top to bottom, each as cells with their left and right edges. */
async function pageLines(buf: ArrayBuffer) {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf.slice(0)));
  const lines: Cell[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    const items: (Cell & { y: number; h: number })[] = [];
    for (const it of content.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      const [a, b, , , e, f] = it.transform as number[];
      const turned = Math.abs(a) < Math.abs(b); // a page printed sideways
      const x = turned ? f : e;
      items.push({ text: it.str, x, r: x + it.width, y: turned ? e : -f, h: Math.hypot(a, b) || 8 });
    }
    items.sort((p, q) => p.y - q.y || p.x - q.x);
    const rows: (typeof items)[] = [];
    for (const it of items) {
      const last = rows.at(-1);
      if (last && Math.abs(last[0].y - it.y) < it.h * 0.45) last.push(it);
      else rows.push([it]);
    }
    for (const row of rows) {
      const cells: (Cell & { parts: { text: string; x: number; gap: boolean }[] })[] = [];
      for (const it of row.sort((p, q) => p.x - q.x)) {
        const last = cells.at(-1);
        // words of one cell sit close together; columns do not. Two numbers or two dates are never one cell.
        const near = last && it.x - last.r < it.h * 0.7 && !(MONEY.test(latin(last.text)) && /^[-(\d]/.test(it.text.trim())) && !MONEY.test(latin(it.text));
        const part = { text: it.text, x: it.x, gap: !!near && it.x - last.r > it.h * 0.12 };
        if (near) { last.text += (part.gap ? " " : "") + it.text; last.parts.push(part); last.r = Math.max(last.r, it.r); }
        else cells.push({ text: it.text, x: it.x, r: it.r, parts: [part] });
      }
      // Arabic is read from the right, so its pieces are joined from the right
      for (const c of cells) if (/[\u0600-\u06ff\ufb50-\ufeff]/.test(c.text)) c.text = c.parts.reduceRight((t, p) => t + p.text + (p.gap ? " " : ""), "");
      lines.push(cells.map((c) => ({ text: latin(c.text), x: c.x, r: c.r })).filter((c) => c.text));
    }
  }
  return lines;
}

/** A date written at the start of the same run of text as the description is its own cell. */
function split(cells: Cell[]): Cell[] {
  return cells.flatMap((c) => {
    const d = c.text.match(DATE)?.[0];
    if (!d || d.length === c.text.length) return [c];
    const cut = c.x + ((c.r - c.x) * d.length) / c.text.length;
    return [{ text: d, x: c.x, r: cut }, { text: c.text.slice(d.length).trim(), x: cut + 1, r: c.r }];
  });
}

const near = (a: Cell, b: Cell) => Math.min(Math.abs(a.x - b.x), Math.abs(a.r - b.r), Math.abs(a.x + a.r - b.x - b.r) / 2);

export async function readPdf(buf: ArrayBuffer): Promise<{ rows: StatementRow[]; text: string } | StatementError> {
  let lines: Cell[][];
  try {
    lines = await pageLines(buf);
  } catch (e) {
    return /password/i.test(String((e as Error)?.name) + String((e as Error)?.message)) ? "locked" : "unreadable";
  }
  const text = lines.flat().map((c) => c.text).join(" ");
  if (text.length < 40) return "scan";
  const rows = byHeadings(lines) ?? byBalance(lines);
  return rows ? { rows, text } : "unreadable";
}

/** Places each cell under the nearest heading of its kind: numbers under number columns, dates under dates, the rest is description. */
function byHeadings(lines: Cell[][]): StatementRow[] | null {
  type Head = Cell & { name: ColName };
  let heads: Head[] = [];
  const cols: ColName[] = ["Date", "Description", "Debit", "Credit", "Balance", "Amount"];
  const table: string[][] = [];
  let open = false; // the last movement can still continue on the next line
  for (const [n, raw] of lines.entries()) {
    const named = raw.flatMap((c) => { const name = headOf(c.text); return name ? [{ ...c, name }] : []; });
    const has = (k: ColName, l: Head[]) => l.some((h) => h.name === k);
    // a heading can be written on two lines
    const both = [...named, ...(lines[n + 1] ?? []).flatMap((c) => { const name = headOf(c.text); return name && !named.some((h) => near(h, c) < 12 || h.name === name) ? [{ ...c, name }] : []; })];
    const full = (l: Head[]) => has("Date", l) && ((has("Debit", l) && has("Credit", l)) || has("Amount", l));
    if (!raw.some((c) => MONEY.test(c.text) || DATE.test(c.text)) && named.length >= 2 && full(both)) { heads = both; open = false; continue; }
    if (!heads.length) continue;
    const cells = split(raw);
    const row: Partial<Record<ColName, string>> = {};
    const put = (name: ColName, v: string) => { row[name] = row[name] ? `${row[name]} ${v}` : v; };
    const pick = (c: Cell, names: ColName[]) => heads.filter((h) => names.includes(h.name)).sort((a, b) => near(a, c) - near(b, c))[0]?.name;
    for (const c of cells) {
      if (parseDate(c.text) && DATE.test(c.text)) { const k = pick(c, ["Date", "Skip"]); if (k === "Date" && !row.Date) row.Date = c.text; }
      else if (MONEY.test(c.text)) { const k = pick(c, ["Debit", "Credit", "Balance", "Amount"]); if (k && !row[k]) row[k] = c.text; }
      else put("Description", c.text);
    }
    if (row.Date) { table.push(cols.map((c) => row[c] ?? "")); open = !!(row.Debit || row.Credit || row.Amount); }
    else if (open && row.Description && !row.Balance && !row.Amount && !row.Debit && !row.Credit && !/total|page|اجمالي|إجمالي|صفحة/i.test(row.Description)) table.at(-1)![1] += ` ${row.Description}`;
    else open = false;
  }
  if (!heads.length || !table.length) return null;
  const used = cols.map((c) => c === "Date" || c === "Description" || heads.some((h) => h.name === c));
  const keep = (r: string[]) => r.filter((_, i) => used[i]);
  // "Debit/Credit" as one heading does not split, so the amount column speaks alone when there is one
  return readStatement([keep(cols), ...table.map(keep)]);
}

/** No headings to go by: the amount of a movement is what its balance changed by. */
function byBalance(lines: Cell[][]): StatementRow[] | null {
  const items = lines.flatMap((raw) => {
    const cells = split(raw);
    const nums = cells.filter((c) => MONEY.test(c.text)).map((c) => signed(c.text));
    const date = parseDate(cells.find((c) => DATE.test(c.text))?.text);
    return nums.length ? [{ date, nums, text: cells.filter((c) => !MONEY.test(c.text) && !DATE.test(c.text)).map((c) => c.text).join(" ") }] : [];
  });
  const attempt = (side: 0 | -1, list: typeof items) => {
    const out: StatementRow[] = [];
    let prev: number | null = null, hits = 0;
    for (const it of list) {
      const balance = it.nums.at(side)!;
      if (!it.date || it.nums.length < 2) { if (it.nums.length === 1) prev = balance; continue; }
      const moved: number | null = prev == null ? null : Math.round((balance - prev) * 1000) / 1000;
      const rest = side ? it.nums.slice(0, -1) : it.nums.slice(1);
      const hit = moved != null && rest.some((n) => Math.abs(n) === Math.abs(moved));
      if (hit) hits++;
      const own = rest.find((n) => n) ?? 0;
      out.push({ date: it.date, text: it.text, amount: hit ? moved! : own, balance });
      prev = balance;
    }
    return { out: out.filter((r) => r.amount), hits };
  };
  const best = ([0, -1] as const).flatMap((s) => [attempt(s, items), (() => { const a = attempt(s, [...items].reverse()); return a; })()]).sort((a, b) => b.hits - a.hits)[0];
  // most movements have to add up, or it was not a statement we understood
  return best.out.length > 1 && best.hits >= (best.out.length - 1) * 0.8 ? best.out : null;
}
