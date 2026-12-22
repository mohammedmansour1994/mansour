import type { GlAccount } from "@/lib/gl";
import { getI18n } from "@/lib/i18n";
import { ExcelButton } from "./ExcelButton";
import { PrintButton } from "./PrintButton";

export type StRow = { key: string; label: string; code?: string; depth: number; values: number[]; kind?: "head" | "line" | "total" | "grand"; invert?: boolean };

/** A financial statement table: account tree rows plus subtotal and grand-total rows, one or more value columns. */
export async function Statement({
  name,
  columns,
  rows,
  fmt,
  showChange,
}: {
  /** File name of the Excel export. */
  name: string;
  columns: string[];
  rows: StRow[];
  fmt: (n: number) => string;
  showChange?: string;
}) {
  const { t, lang } = await getI18n();
  return (
    <>
    <div className="mb-3 flex flex-wrap justify-end gap-2 print:hidden">
      <ExcelButton
        label={t("تصدير Excel")} name={name} rtl={lang === "ar"} head={[t("الرمز"), t("البند"), ...columns]}
        rows={rows.map((r) => [r.code ?? "", `${"   ".repeat(r.depth)}${r.label}`, ...r.values.map((v) => Math.round(v * 1000) / 1000)])}
      />
      <PrintButton label={t("طباعة / PDF")} />
    </div>
    <div className="card rise-2 mb-6 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-xs text-slate-500">
            <tr>
              <th className="px-5 py-3 text-start">&nbsp;</th>
              {columns.map((c) => (
                <th key={c} className="px-5 py-3 text-end">{c}</th>
              ))}
              {showChange && <th className="px-5 py-3 text-end">{showChange}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const ch = showChange && r.values.length > 1 && r.values[1] ? Math.round(((r.values[0] - r.values[1]) / Math.abs(r.values[1])) * 100) : null;
              const cls =
                r.kind === "grand"
                  ? "border-y-2 border-slate-300 bg-emerald-50/60 text-[15px] font-bold text-slate-900"
                  : r.kind === "total"
                    ? "border-t border-slate-200 bg-slate-50/70 font-semibold"
                    : r.kind === "head"
                      ? "font-semibold text-slate-800"
                      : "text-slate-600";
              return (
                <tr key={r.key} className={`${cls} transition-colors hover:bg-indigo-50/40`}>
                  <td className="px-5 py-2.5" style={{ paddingInlineStart: 20 + r.depth * 20 }}>
                    {r.code && <span className="num me-2 text-slate-400">{r.code}</span>}
                    {r.label}
                  </td>
                  {r.values.map((v, i) => (
                    <td key={i} className={`num px-5 py-2.5 text-end ${v < 0 ? "text-coral" : ""}`}>
                      {v || r.kind === "grand" || r.kind === "total" ? fmt(v) : "—"}
                    </td>
                  ))}
                  {showChange && (
                    <td className={`num px-5 py-2.5 text-end text-xs ${ch == null ? "text-slate-300" : (r.invert ? ch <= 0 : ch >= 0) ? "text-emerald-600" : "text-coral"}`}>
                      {ch == null ? "—" : `${ch > 0 ? "+" : ""}${ch}%`}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
    </>
  );
}

/** Flatten an account subtree into statement rows (skipping accounts that are zero in every column). */
export function treeRows(
  root: GlAccount,
  children: Map<string, GlAccount[]>,
  value: (a: GlAccount) => number[],
  label: (a: GlAccount) => string,
  depth = 0,
  invert = false,
): StRow[] {
  const v = value(root);
  if (v.every((x) => Math.abs(x) < 0.0005)) return [];
  const kids = (children.get(root.id) ?? []).slice().sort((a, b) => a.code.localeCompare(b.code));
  const out: StRow[] = [{ key: root.id, label: label(root), code: root.code, depth, values: v, kind: kids.length ? "head" : "line", invert }];
  for (const k of kids) out.push(...treeRows(k, children, value, label, depth + 1, invert));
  return out;
}
