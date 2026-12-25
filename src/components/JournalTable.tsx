"use client";

import Link from "next/link";
import { useState, useTransition, type ComponentProps } from "react";
import { cancelEntryRow, saveEntryRow } from "@/app/(app)/finance/journal/actions";
import type { CancelKind } from "@/lib/entry-edit";
import { DataTable, type Row } from "./DataTable";
import { inputCls } from "./form";

export type EntryTools = { edit: string | null; inline: boolean; amount: boolean; description: string; reference: string; cancel: CancelKind | null };
type Labels = Record<"actions" | "edit" | "cancel" | "save" | "close" | "confirm" | "full" | "date" | "amount" | "description" | "reference" | "reason" | "saving" | CancelKind, string>;

const small = "inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-semibold ring-1 ring-inset transition";
const big = "inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold transition disabled:opacity-50";

/** The journal with edit and cancel beside every entry; editing opens its fields under the row, with save. */
export function JournalTable({ tools, labels: t, ...table }: { tools: Record<string, EntryTools>; labels: Labels } & Omit<ComponentProps<typeof DataTable>, "tools">) {
  const [open, setOpen] = useState<{ id: string; mode: "edit" | "cancel" } | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const show = (id: string, mode: "edit" | "cancel") => { setError(""); setOpen(open?.id === id && open.mode === mode ? null : { id, mode }); };

  const submit = (action: (fd: FormData) => Promise<{ error?: string }>) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setError("");
    start(async () => {
      const res = await action(fd);
      if (res.error) setError(res.error);
      else setOpen(null);
    });
  };

  function cell(r: Row) {
    const x = tools[String(r.id)];
    if (!x || (!x.edit && !x.cancel)) return <span className="text-slate-400">—</span>;
    const blue = `${small} bg-white text-brand ring-slate-200 hover:bg-slate-50`;
    return (
      <span className="flex gap-1.5">
        {x.edit && (x.inline
          ? <button type="button" onClick={() => show(String(r.id), "edit")} className={blue}>{t.edit}</button>
          : <Link href={x.edit} className={blue}>{t.edit}</Link>)}
        {x.cancel && <button type="button" onClick={() => show(String(r.id), "cancel")} className={`${small} bg-white text-rose-700 ring-rose-200 hover:bg-rose-50`}>{t.cancel}</button>}
      </span>
    );
  }

  function panel(r: Row) {
    if (open?.id !== r.id) return null;
    const x = tools[String(r.id)];
    if (!x) return null;
    const foot = (label: string, cls: string) => (
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button disabled={busy} className={`${big} ${cls}`}>{busy ? t.saving : label}</button>
        <button type="button" disabled={busy} onClick={() => setOpen(null)} className={`${big} bg-white text-slate-700 ring-1 ring-inset ring-slate-200`}>{t.close}</button>
        {open?.mode === "edit" && x.edit && <Link href={x.edit} className="ms-1 text-sm font-semibold text-brand hover:underline">{t.full}</Link>}
      </div>
    );
    const field = (label: string, input: React.ReactNode, wide = false) => <label className={`block text-xs text-slate-500 ${wide ? "col-span-2" : ""}`}>{label}<span className="mt-1 block">{input}</span></label>;
    const fail = error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>;
    if (open?.mode === "cancel" && x.cancel)
      return (
        <form key={`c${r.id}`} onSubmit={submit(cancelEntryRow)}>
          <input type="hidden" name="id" value={String(r.id)} />
          <input type="hidden" name="kind" value={x.cancel} />
          <p className="mb-3 text-sm text-slate-700"><b dir="ltr">{r.no}</b> · {t[x.cancel]}</p>
          {x.cancel !== "draft" && field(t.reason, <input name="reason" className={inputCls} />)}
          {fail}
          {foot(t.confirm, "bg-rose-600 text-white hover:bg-rose-700")}
        </form>
      );
    return (
      <form key={`e${r.id}`} onSubmit={submit(saveEntryRow)}>
        <input type="hidden" name="id" value={String(r.id)} />
        <div className="grid grid-cols-2 gap-3">
          {field(t.date, <input type="date" name="date" required defaultValue={String(r.date)} className={inputCls} />)}
          {x.amount && field(t.amount, <input name="amount" required inputMode="decimal" defaultValue={String(r.amount)} className={`${inputCls} num font-semibold`} />)}
          {field(t.description, <input name="description" required defaultValue={x.description} className={inputCls} />, true)}
          {field(t.reference, <input name="reference" defaultValue={x.reference} className={inputCls} />, true)}
        </div>
        {fail}
        {foot(t.save, "bg-brand text-white hover:bg-brand-600")}
      </form>
    );
  }

  return <DataTable {...table} tools={{ label: t.actions, cell, panel }} />;
}
