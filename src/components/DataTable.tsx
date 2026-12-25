"use client";

import Link from "next/link";
import { Avatar } from "./Avatar";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import { EmptyBox } from "./Art3D";

type Tone = "slate" | "green" | "amber" | "red" | "indigo" | "blue" | "violet";
const TONES: Record<Tone, string> = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
};

export type Column = {
  key: string;
  label: string;
  type?: "text" | "money" | "number" | "date" | "badge" | "expiry" | "ltr";
  href?: string; // pattern like "/employees/{id}"
  badges?: Record<string, { label: string; tone: Tone }>;
  bold?: boolean;
  avatar?: string; // row key holding a photo URL: shows a round photo (or initials) before the text
};
export type Filter = { key: string; label: string; options: { value: string; label: string }[] };
export type Row = Record<string, string | number | null | undefined>;

export function DataTable({
  columns,
  rows,
  filters = [],
  exportName = "export",
  lang = "ar",
  currency = "د.ك",
  pageSize = 25,
  tools,
}: {
  columns: Column[];
  rows: Row[];
  filters?: Filter[];
  exportName?: string;
  lang?: "ar" | "en";
  currency?: string;
  pageSize?: number;
  /** Buttons beside each row, right after the first column, and the form they open under it. */
  tools?: { label: string; cell: (r: Row) => ReactNode; panel: (r: Row) => ReactNode };
}) {
  const en = lang === "en";
  const L = en
    ? { search: "Search…", export: "Export to Excel", all: "All", none: "No data yet.", of: "of", rows: "rows", prev: "Previous", next: "Next", ago: (n: number) => `expired ${n}d ago`, left: (n: number) => `${n}d left` }
    : { search: "بحث…", export: "تصدير Excel", all: "الكل", none: "لا توجد بيانات بعد.", of: "من", rows: "سجل", prev: "السابق", next: "التالي", ago: (n: number) => `منتهي منذ ${n} يوم`, left: (n: number) => `باقي ${n} يوم` };
  const locale = en ? "en-US" : "ar-KW-u-nu-latn";

  const [q, setQ] = useState("");
  const [f, setF] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter(
      (r) =>
        (!needle || columns.some((c) => String(r[c.key] ?? "").toLowerCase().includes(needle))) &&
        Object.entries(f).every(([k, v]) => !v || String(r[k] ?? "") === v),
    );
    if (sort) {
      out = [...out].sort((a, b) => {
        const x = a[sort.key], y = b[sort.key];
        if (typeof x === "number" && typeof y === "number") return (x - y) * sort.dir;
        return String(x ?? "").localeCompare(String(y ?? ""), locale) * sort.dir;
      });
    }
    return out;
  }, [rows, columns, q, f, sort, locale]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const shown = filtered.slice(cur * pageSize, cur * pageSize + pageSize);

  const fmtMoney = (v: unknown) =>
    v == null || v === "" ? "—" : `${Number(v).toLocaleString(locale, { maximumFractionDigits: 3 })} ${currency}`;

  function days(d: string) {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((new Date(d + "T00:00:00").getTime() - t.getTime()) / 86400000);
  }

  function cell(c: Column, r: Row) {
    const v = r[c.key];
    if (c.type === "money") return <span className="num">{fmtMoney(v)}</span>;
    if (c.type === "number") return <span className="num">{v == null ? "—" : Number(v).toLocaleString(locale)}</span>;
    if (c.type === "ltr") return <span dir="ltr">{c.href ? plain(c, r) : (v ?? "—")}</span>;
    if (c.type === "badge") {
      const b = c.badges?.[String(v)];
      return b ? <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES[b.tone]}`}>{b.label}</span> : (v ?? "—");
    }
    if (c.type === "expiry") {
      if (!v) return <span className="text-slate-400">—</span>;
      const n = days(String(v));
      if (n < 0) return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES.red}`}>{v} · {L.ago(-n)}</span>;
      if (n <= 30) return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONES.amber}`}>{v} · {L.left(n)}</span>;
      return <span className="num">{v}</span>;
    }
    const text = v == null || v === "" ? "—" : String(v);
    if (c.avatar) {
      const src = r[c.avatar];
      return (
        <span className="flex items-center gap-2.5">
          <Avatar name={text} src={src ? String(src) : null} size={34} />
          {plain({ ...c, avatar: undefined }, r)}
        </span>
      );
    }
    return plain(c, r);
  }

  function plain(c: Column, r: Row) {
    const v = r[c.key];
    const text = v == null || v === "" ? "—" : String(v);
    if (c.href) {
      let missing = false;
      const href = c.href.replace(/\{(\w+)\}/g, (_, k) => {
        const x = String(r[k] ?? "");
        if (!x) missing = true;
        return x;
      });
      if (missing) return <span className={c.bold ? "font-semibold text-slate-800" : ""}>{text}</span>;
      if (/^https?:/.test(href))
        return (
          <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">
            {text}
          </a>
        );
      return (
        <Link href={href} className="font-semibold text-brand hover:underline">
          {text}
        </Link>
      );
    }
    return <span className={c.bold ? "font-semibold text-slate-800" : ""}>{text}</span>;
  }

  function exportCsv() {
    const esc = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const head = columns.map((c) => esc(c.label)).join(",");
    const body = filtered
      .map((r) =>
        columns
          .map((c) => {
            const v = r[c.key];
            if (c.type === "badge") return esc(c.badges?.[String(v)]?.label ?? v);
            return esc(v);
          })
          .join(","),
      )
      .join("\r\n");
    const blob = new Blob(["﻿" + head + "\r\n" + body], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${exportName}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="card rise-2 overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3 md:p-4">
        <div className="relative min-w-[200px] flex-1">
          <span className="pointer-events-none absolute inset-y-0 start-3 grid place-items-center text-slate-400">
            <Icon name="search" className="h-4 w-4" />
          </span>
          <input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            placeholder={L.search}
            className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 ps-9 pe-3 text-sm outline-none transition focus:border-brand focus:bg-white focus:ring-4 focus:ring-brand/10"
          />
        </div>
        {filters.map((fl) => (
          <select
            key={fl.key}
            value={f[fl.key] ?? ""}
            onChange={(e) => { setF({ ...f, [fl.key]: e.target.value }); setPage(0); }}
            className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand"
            aria-label={fl.label}
          >
            <option value="">{fl.label}: {L.all}</option>
            {fl.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        ))}
        <button onClick={exportCsv} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
          <Icon name="download" className="h-4 w-4" />
          {L.export}
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500">
              {columns.map((c, n) => (
                <Fragment key={c.key}>
                <th className={`whitespace-nowrap px-4 py-3 text-xs font-semibold ${c.type === "money" || c.type === "number" ? "text-end" : "text-start"}`}>
                  <button
                    onClick={() => setSort(sort?.key === c.key ? { key: c.key, dir: sort.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 })}
                    className="inline-flex items-center gap-1 hover:text-slate-800"
                  >
                    {c.label}
                    {sort?.key === c.key && <span className="text-brand">{sort.dir === 1 ? "▲" : "▼"}</span>}
                  </button>
                </th>
                {tools && n === 0 && <th className="whitespace-nowrap px-4 py-3 text-start text-xs font-semibold">{tools.label}</th>}
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((r, i) => (
              <Fragment key={String(r.id ?? i)}>
              <tr className="transition-colors hover:bg-indigo-50/40">
                {columns.map((c, n) => (
                  <Fragment key={c.key}>
                  <td className={`px-4 py-3 ${!c.type || c.type === "text" ? "min-w-[9rem] max-w-[22rem]" : "whitespace-nowrap"} ${c.type === "money" || c.type === "number" ? "text-end" : ""}`}>
                    {cell(c, r)}
                  </td>
                  {tools && n === 0 && <td className="whitespace-nowrap px-4 py-3">{tools.cell(r)}</td>}
                  </Fragment>
                ))}
              </tr>
              {tools?.panel(r) && (
                <tr className="bg-indigo-50/40">
                  <td colSpan={columns.length + 1} className="p-0">
                    <div className="sticky start-0 w-[min(calc(100vw-1.5rem),44rem)] p-4">{tools.panel(r)}</div>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {!shown.length && (
          <div className="grid place-items-center gap-2 p-12 text-sm text-slate-500">
            <EmptyBox className="h-24 w-32" />
            {L.none}
          </div>
        )}
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
        <span className="num">
          {filtered.length.toLocaleString(locale)} {L.rows}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <button disabled={cur === 0} onClick={() => setPage(cur - 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">{L.prev}</button>
            <span className="num">{cur + 1} {L.of} {pages}</span>
            <button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} className="rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">{L.next}</button>
          </div>
        )}
      </div>
    </div>
  );
}
