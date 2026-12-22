"use client";

import { useState } from "react";
import { Icon } from "./Icon";

export type Cell = string | number | null;

/** Saves a report as a real Excel file, with its numbers as numbers. */
export function ExcelButton({ label, name, head, rows, rtl }: { label: string; name: string; head: string[]; rows: Cell[][]; rtl: boolean }) {
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const { default: ExcelJS } = await import("exceljs");
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1, rightToLeft: rtl }] });
      ws.addRow(head).font = { bold: true };
      rows.forEach((r) => ws.addRow(r));
      head.forEach((h, i) => {
        const col = ws.getColumn(i + 1);
        col.width = Math.min(48, Math.max(12, h.length + 4, ...rows.map((r) => String(r[i] ?? "").length + 2)));
        if (rows.some((r) => typeof r[i] === "number")) col.numFmt = "#,##0.###";
      });
      const blob = new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${name}.xlsx`;
      a.click();
      URL.revokeObjectURL(a.href);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={save}
      disabled={busy}
      className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 print:hidden"
    >
      <Icon name="sheet" className="h-4 w-4" />
      {label}
    </button>
  );
}
