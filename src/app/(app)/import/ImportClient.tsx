"use client";

import { useActionState, useState } from "react";
import { commitImport, previewImport, type ImportState } from "./actions";
import { Icon } from "@/components/Icon";

const inputCls =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition focus:border-brand focus:ring-4 focus:ring-brand/10";
const btnCls =
  "inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm shadow-brand/20 transition hover:bg-brand-600 active:scale-[.98] disabled:opacity-50";

type L = Record<
  | "step1" | "step1d" | "download" | "step2" | "step2d" | "company" | "fromSheet" | "file" | "read" | "reading"
  | "step3" | "rows" | "new" | "update" | "errors" | "line" | "status" | "problems" | "save" | "saving"
  | "unknown" | "missing" | "doneTitle" | "inserted" | "updated" | "failed" | "again" | "onlyGood" | "nothing"
  | "pdfStep" | "pdfStepD" | "pdfFile" | "notInSheet",
  string
>;

export function ImportClient({
  kind,
  pdf = false,
  companies,
  columns,
  labels: l,
}: {
  kind: string;
  pdf?: boolean;
  companies: { id: string; name: string }[];
  columns: { name: string; label: string }[];
  labels: L;
}) {
  const [preview, readAction, reading] = useActionState<ImportState, FormData>(previewImport, {});
  const [result, saveAction, saving] = useActionState<ImportState, FormData>(commitImport, {});
  const [fileName, setFileName] = useState("");
  const rows = preview.kind === kind ? preview.rows ?? [] : [];
  const good = rows.filter((r) => r.errors.length === 0);
  const nNew = good.filter((r) => r.action === "insert").length;
  const nUpd = good.filter((r) => r.action === "update").length;
  const nBad = rows.length - good.length;
  const done = result.kind === kind && result.done ? result.done : null;

  const step = (n: number, title: string, desc: string, on: boolean) => (
    <div className="mb-4 flex items-start gap-3">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold ${on ? "bg-gold text-[#0d1033]" : "bg-slate-100 text-slate-500"}`}>{n}</span>
      <div>
        <div className="font-bold text-slate-900">{title}</div>
        <div className="text-sm text-slate-500">{desc}</div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          {step(1, l.step1, l.step1d, true)}
          <a href={`/import/template?kind=${kind}`} className={`${btnCls} w-full justify-center sm:w-auto`}>
            <Icon name="download" className="h-4 w-4" /> {l.download}
          </a>
        </section>

        <section className="card p-6">
          {pdf ? step(2, l.pdfStep, l.pdfStepD, true) : step(2, l.step2, l.step2d, true)}
          <form action={readAction} className="space-y-3">
            <input type="hidden" name="kind" value={kind} />
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-slate-600">{l.company}</span>
              <select name="company" className={inputCls} defaultValue={companies[0]?.id ?? ""}>
                <option value="">{l.fromSheet}</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition hover:border-brand hover:bg-indigo-50">
              <Icon name="sheet" className="h-9 w-9 text-emerald-600" />
              <span className="text-sm font-semibold text-slate-700">{fileName || (pdf ? l.pdfFile : l.file)}</span>
              <input
                type="file"
                name="file"
                accept={pdf ? ".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
                required
                className="sr-only"
                onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
              />
            </label>
            <button disabled={reading} className={`${btnCls} w-full justify-center disabled:opacity-60`}>
              <Icon name="upload" className="h-4 w-4" /> {reading ? l.reading : l.read}
            </button>
          </form>
        </section>
      </div>

      {preview.error && preview.kind === kind && <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{preview.error}</p>}

      {rows.length > 0 && !done && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-5">
            {step(3, l.step3, preview.fileName ?? "", true)}
            <div className="ms-auto flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">{l.new}: {nNew}</span>
              <span className="rounded-full bg-sky-50 px-3 py-1 font-semibold text-sky-700 ring-1 ring-sky-200">{l.update}: {nUpd}</span>
              <span className="rounded-full bg-rose-50 px-3 py-1 font-semibold text-rose-700 ring-1 ring-rose-200">{l.errors}: {nBad}</span>
            </div>
          </div>
          {(preview.unknownHeaders?.length ?? 0) > 0 && (
            <p className="mx-5 mt-4 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
              {l.unknown}: {preview.unknownHeaders!.join("، ")}
            </p>
          )}
          {(preview.missingRequired?.length ?? 0) > 0 && (
            <p className="mx-5 mt-4 rounded-xl bg-rose-50 px-4 py-2 text-sm text-rose-700 ring-1 ring-rose-200">
              {l.missing}: {preview.missingRequired!.join("، ")}
            </p>
          )}
          {(preview.notInSheet?.length ?? 0) > 0 && (
            <details className="mx-5 mt-4 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800 ring-1 ring-amber-200">
              <summary className="cursor-pointer font-semibold">{l.notInSheet}: {preview.notInSheet!.length}</summary>
              <ul className="mt-2 list-disc space-y-0.5 ps-5">
                {preview.notInSheet!.slice(0, 200).map((n, i) => <li key={i}>{n}</li>)}
              </ul>
            </details>
          )}
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="sticky top-0 z-[1] bg-slate-50 text-[12px] text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-start font-medium">{l.line}</th>
                  <th className="px-4 py-2.5 text-start font-medium">{l.status}</th>
                  {columns.map((c) => (
                    <th key={c.name} className="px-4 py-2.5 text-start font-medium">{c.label}</th>
                  ))}
                  <th className="px-4 py-2.5 text-start font-medium">{l.problems}</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 500).map((r) => {
                  const bad = r.errors.length > 0;
                  return (
                    <tr key={r.line} className={`border-t border-slate-100 ${bad ? "bg-rose-50/60" : ""}`}>
                      <td className="num px-4 py-2 text-slate-400">{r.line}</td>
                      <td className="px-4 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ${
                            bad ? "bg-rose-50 text-rose-700 ring-rose-200" : r.action === "update" ? "bg-sky-50 text-sky-700 ring-sky-200" : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                          }`}
                        >
                          {bad ? l.errors : r.action === "update" ? l.update : l.new}
                        </span>
                      </td>
                      {columns.map((c) => (
                        <td key={c.name} className="px-4 py-2 text-slate-700">{r.show[c.name] || "—"}</td>
                      ))}
                      <td className="px-4 py-2 text-[12.5px] text-rose-700">{r.errors.join(" · ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <form action={saveAction} className="flex flex-wrap items-center gap-3 border-t border-slate-100 p-5">
            <input type="hidden" name="kind" value={kind} />
            <input type="hidden" name="rows" value={JSON.stringify(good)} />
            <button disabled={saving || good.length === 0} className={`${btnCls} disabled:opacity-60`}>
              <Icon name="ok" className="h-4 w-4" /> {saving ? l.saving : `${l.save} (${good.length})`}
            </button>
            <span className="text-sm text-slate-500">{good.length === 0 ? l.nothing : nBad > 0 ? l.onlyGood : ""}</span>
          </form>
        </section>
      )}

      {result.error && result.kind === kind && <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-700 ring-1 ring-rose-200">{result.error}</p>}

      {done && (
        <section className="card p-6">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-600 text-white"><Icon name="ok" className="h-6 w-6" /></span>
            <div className="text-lg font-extrabold text-slate-900">{l.doneTitle}</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-emerald-50 p-4 text-emerald-700"><div className="num text-2xl font-extrabold">{done.inserted}</div>{l.inserted}</div>
            <div className="rounded-2xl bg-sky-50 p-4 text-sky-700"><div className="num text-2xl font-extrabold">{done.updated}</div>{l.updated}</div>
            <div className="rounded-2xl bg-rose-50 p-4 text-rose-700"><div className="num text-2xl font-extrabold">{done.failed.length}</div>{l.failed}</div>
          </div>
          {done.failed.length > 0 && (
            <ul className="mt-4 space-y-1 text-sm text-rose-700">
              {done.failed.slice(0, 50).map((f) => (
                <li key={f.line}>{l.line} {f.line}: {f.error}</li>
              ))}
            </ul>
          )}
          <a href={`/import?kind=${kind}`} className={`${btnCls} mt-5`}>
            <Icon name="upload" className="h-4 w-4" /> {l.again}
          </a>
        </section>
      )}
    </div>
  );
}
