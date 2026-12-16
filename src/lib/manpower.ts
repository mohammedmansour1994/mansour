import "server-only";

/**
 * Reads the workforce report (كشف العمالة) that the Public Authority for Manpower
 * gives as a PDF: one row per worker with civil ID, name, nationality, job,
 * hire date, work permit end and salary. Columns are found by their content,
 * so the reader does not depend on the page being rotated or on exact positions.
 */
export type ManpowerWorker = {
  line: number;
  civil_id: string;
  full_name_ar: string;
  nationality: string;
  job_title: string;
  is_driver: boolean;
  hire_date: string | null;
  work_permit_expiry: string | null;
  basic_salary: number | null;
};

export type ManpowerReport = { workers: ManpowerWorker[] };

type Item = { str: string; row: number; col: number };

const clean = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[‎‏‪-‮]/g, "")
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/\s+/g, " ")
    .trim();

const DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const toIso = (s: string) => {
  const m = s.match(DATE);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

export async function readManpowerPdf(file: ArrayBuffer): Promise<ManpowerReport> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(file));
  const report: ManpowerReport = { workers: [] };

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const items: Item[] = [];
    for (const it of content.items) {
      if (!("str" in it)) continue;
      const str = clean(it.str);
      if (!str) continue;
      const [a, b, , , e, f] = it.transform as number[];
      // A rotated page writes rows along x; a normal page along y.
      const rotated = Math.abs(a) < Math.abs(b);
      items.push({ str, row: rotated ? e : -f, col: rotated ? f : e });
    }
    items.sort((x, y) => x.row - y.row);
    const rows: Item[][] = [];
    for (const it of items) {
      const last = rows[rows.length - 1];
      if (last && Math.abs(last[0].row - it.row) < 4) last.push(it);
      else rows.push([it]);
    }

    for (const cells of rows) {
      cells.sort((x, y) => x.col - y.col);
      const ci = cells.findIndex((c) => /^\d{12}$/.test(c.str));
      if (ci < 0) continue;
      // Put the civil ID first, then read outward: name, nationality, type, job, dates, salary.
      const ordered = ci > cells.length / 2 ? [...cells].reverse() : cells;
      const start = ordered.findIndex((c) => /^\d{12}$/.test(c.str));
      const serial = ordered.slice(0, start).find((c) => /^\d{1,4}$/.test(c.str));
      const rest = ordered.slice(start + 1).map((c) => c.str);
      const dates = rest.filter((s) => DATE.test(s)).map((s) => toIso(s)!).sort();
      const words = rest.filter((s) => !DATE.test(s) && !/^\d+(\.\d+)?$/.test(s));
      const nums = rest.filter((s) => /^\d+(\.\d+)?$/.test(s));
      const job = (words[3] ?? "").replace(/\s*-\s*\d+\s*$/, "").trim();
      report.workers.push({
        line: serial ? Number(serial.str) : report.workers.length + 1,
        civil_id: ordered[start].str,
        full_name_ar: words[0] ?? "",
        nationality: words[1] ?? "",
        job_title: job,
        is_driver: /^سائق/.test(job),
        hire_date: dates[0] ?? null,
        work_permit_expiry: dates.length > 1 ? dates[dates.length - 1] : null,
        basic_salary: nums.length ? Number(nums[nums.length - 1]) : null,
      });
    }
  }

  return report;
}
