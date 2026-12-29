import Link from "next/link";
import { getI18n } from "@/lib/i18n";
import { ExcelButton, type Cell } from "./ExcelButton";
import { PrintButton } from "./PrintButton";

export type RCol = { key: string; label: string; type?: "text" | "money" | "count" | "ltr" };
export type RRow = { id: string; href?: string; edit?: string | null; del?: string | null; strong?: boolean; cells: Record<string, Cell> };

/** A report as a plain table with a totals row, saved to Excel or printed / saved as PDF. The first column carries the link. */
export async function ReportTable({ name, columns, rows, totals, empty }: { name: string; columns: RCol[]; rows: RRow[]; totals?: Record<string, Cell>; empty?: string }) {
  const { t, lang, money } = await getI18n();
  const num = (c: RCol) => c.type === "money" || c.type === "count";
  const show = (c: RCol, v: Cell) => (v == null || v === "" ? (num(c) ? "—" : "") : c.type === "money" ? (Number(v) ? money(v) : "—") : c.type === "ltr" ? <bdi dir="ltr">{v}</bdi> : v);
  const all = totals ? [...rows, { id: "total", cells: totals }] : rows;
  return (
    <section>
      <div className="mb-3 flex flex-wrap justify-end gap-2 print:hidden">
        <ExcelButton label={t("تصدير Excel")} name={name} rtl={lang === "ar"} head={columns.map((c) => c.label)} rows={all.map((r) => columns.map((c) => r.cells[c.key] ?? null))} />
        <PrintButton label={t("طباعة / PDF")} />
      </div>
      <div className="card rise-2 mb-6 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
              <tr>{columns.map((c) => <th key={c.key} className={`whitespace-nowrap px-4 py-3 ${num(c) ? "text-end" : "text-start"}`}>{c.label}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.id} className={`hover:bg-indigo-50/40 ${r.strong ? "bg-slate-50/70 font-semibold" : ""}`}>
                  {columns.map((c, i) => {
                    const v = r.cells[c.key] ?? null;
                    return (
                      <td key={c.key} className={`px-4 py-2.5 ${num(c) ? `num whitespace-nowrap text-end ${typeof v === "number" && v < 0 ? "text-coral" : ""}` : c.type === "ltr" || (i === 0 && (r.edit || r.del)) ? "whitespace-nowrap" : "min-w-32"}`}>
                        {i === 0 && r.href ? <Link href={r.href} className="font-semibold text-brand hover:underline">{show(c, v)}</Link> : show(c, v)}
                        {i === 0 && r.edit && <Link href={r.edit} className="ms-2 inline-flex h-7 items-center rounded-lg bg-white px-2 text-xs font-semibold text-brand ring-1 ring-inset ring-slate-200 hover:bg-slate-50 print:hidden">{t("تعديل")}</Link>}
                        {i === 0 && r.del && <Link href={r.del} className="ms-1.5 inline-flex h-7 items-center rounded-lg bg-white px-2 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50 print:hidden">{t("حذف")}</Link>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={columns.length} className="p-8 text-center text-slate-500">{empty ?? t("لا توجد حركات في هذه الفترة.")}</td></tr>}
            </tbody>
            {totals && rows.length > 0 && (
              <tfoot className="border-t-2 border-slate-200 bg-slate-50/80 font-bold">
                <tr>{columns.map((c) => <td key={c.key} className={`px-4 py-3 ${num(c) ? "num whitespace-nowrap text-end" : ""}`}>{show(c, totals[c.key] ?? null)}</td>)}</tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </section>
  );
}
