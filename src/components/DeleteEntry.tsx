"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteEntryRow } from "@/app/(app)/finance/journal/actions";
import type { DeleteKind, deleteLabels } from "@/lib/entry-edit";
import { inputCls } from "@/lib/form-classes";
import { Icon } from "./Icon";

export type DeleteLabels = ReturnType<typeof deleteLabels>;
const big = "inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-50";

/** Says what deleting this entry does, takes the reason, and deletes it. An error stays here. */
export function DeleteForm({ id, no, kind, labels: t, onClose, onDone }: { id: string; no: string; kind: DeleteKind; labels: DeleteLabels; onClose: () => void; onDone: () => void }) {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setError("");
        start(async () => {
          const res = await deleteEntryRow(fd);
          if (res.error) setError(res.error);
          else onDone();
        });
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="kind" value={kind} />
      <p className="mb-3 text-sm text-slate-700"><b dir="ltr">{no}</b> · {t[kind]}</p>
      {kind !== "draft" && kind !== "waiting" && <label className="block text-xs text-slate-500">{t.reason}<input name="reason" className={`${inputCls} mt-1`} /></label>}
      {error && <p role="alert" className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button disabled={busy} className={`${big} bg-rose-600 text-white hover:bg-rose-700`}>{busy ? t.saving : t.confirm}</button>
        <button type="button" disabled={busy} onClick={onClose} className={`${big} bg-white text-slate-700 ring-1 ring-inset ring-slate-200`}>{t.close}</button>
      </div>
    </form>
  );
}

/** The delete button of an entry's own page. `back`: opened from a statement, so return to it afterwards. */
export function DeleteEntry({ label, back, ...form }: { label: string; back: boolean } & Omit<Parameters<typeof DeleteForm>[0], "onClose" | "onDone">) {
  const [open, setOpen] = useState(back);
  const router = useRouter();
  if (!open)
    return <button type="button" onClick={() => setOpen(true)} className={`${big} bg-white text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50`}><Icon name="close" className="h-4 w-4" /> {label}</button>;
  return (
    <div className="w-full rounded-2xl border border-rose-200 bg-rose-50/40 p-4">
      <DeleteForm {...form} onClose={() => (back && history.length > 1 ? router.back() : setOpen(false))} onDone={() => (back && history.length > 1 ? router.back() : router.push("/finance/journal"))} />
    </div>
  );
}
