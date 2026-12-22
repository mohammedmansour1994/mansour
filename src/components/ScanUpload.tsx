"use client";

import { useEffect, useRef, useState } from "react";
import { scanUploadUrl } from "@/app/(app)/finance/invoices/actions";
import { Icon } from "./Icon";

const MAX = 15 * 1024 * 1024;
type Item = { key: string; name: string; preview: string | null; state: "busy" | "done" | "bad"; error?: string; value?: string };

/** Photos are made smaller before upload (long side 2200 px): still sharp for reading, and quick on a phone connection. */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 900_000 && file.type === "image/jpeg") return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; // a transparent PNG would turn black as JPEG
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // the browser cannot read this format: send it as it is
  }
}

export type ScanLabels = { title: string; hint: string; busy: string; tooBig: string; failed: string; remove: string };

/** Photo / PDF picker for invoices. Each file uploads at once; the form only sends where it was stored. */
export function ScanUpload({ labels, onBusy, small }: { labels: ScanLabels; onBusy?: (busy: boolean) => void; small?: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const busy = items.some((i) => i.state === "busy");
  useEffect(() => onBusy?.(busy), [busy, onBusy]);
  // a form around this picker cannot be sent while a file is still on its way, or the file would be lost
  useEffect(() => input.current?.setCustomValidity(busy ? labels.busy : ""), [busy, labels.busy]);

  const set = (key: string, p: Partial<Item>) => setItems((l) => l.map((i) => (i.key === key ? { ...i, ...p } : i)));

  async function add(files: FileList | null) {
    for (const original of Array.from(files ?? [])) {
      const key = `${Date.now()}-${Math.random()}`;
      const image = original.type.startsWith("image/");
      setItems((l) => [...l, { key, name: original.name, preview: image ? URL.createObjectURL(original) : null, state: "busy" }]);
      void (async () => {
        try {
          const file = await shrink(original);
          if (file.size > MAX) return set(key, { state: "bad", error: labels.tooBig });
          const r = await scanUploadUrl(file.name);
          if ("error" in r) return set(key, { state: "bad", error: r.error });
          const res = await fetch(r.url, { method: "PUT", body: file, headers: { "content-type": file.type || "application/octet-stream", "x-upsert": "false" } });
          if (!res.ok) throw new Error(String(res.status));
          set(key, { state: "done", value: JSON.stringify({ path: r.path, name: original.name, type: file.type, size: file.size }) });
        } catch {
          set(key, { state: "bad", error: labels.failed });
        }
      })();
    }
    if (input.current) input.current.value = "";
  }

  return (
    <div>
      <label className={`relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/60 px-4 ${small ? "py-3" : "py-7"} text-center transition hover:border-brand focus-within:border-brand`}>
        <Icon name="camera" className="h-8 w-8 text-brand" />
        <span className="text-sm font-semibold text-slate-800">{labels.title}</span>
        <span className="text-xs text-slate-500">{labels.hint}</span>
        <input ref={input} type="file" multiple accept="image/*,application/pdf" className="sr-only" onChange={(e) => void add(e.target.files)} />
      </label>
      {items.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {items.map((i) => (
            <li key={i.key} className="relative overflow-hidden rounded-xl border border-slate-200 bg-white">
              {i.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.preview} alt="" className={`h-28 w-full object-cover ${i.state === "busy" ? "opacity-50" : ""}`} />
              ) : (
                <span className="grid h-28 place-items-center bg-rose-50 text-rose-600"><Icon name="documents" className="h-9 w-9" /></span>
              )}
              <div className="p-2 text-xs">
                <div className="truncate font-medium text-slate-700">{i.name}</div>
                <div role="status" className={i.state === "bad" ? "text-rose-700" : i.state === "done" ? "text-emerald-700" : "text-slate-500"}>
                  {i.state === "busy" ? labels.busy : i.state === "bad" ? i.error : "✓"}
                </div>
              </div>
              <button type="button" aria-label={labels.remove} onClick={() => setItems((l) => l.filter((x) => x.key !== i.key))} className="absolute end-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white">
                <Icon name="close" className="h-4 w-4" />
              </button>
              {i.value && <input type="hidden" name="scan" value={i.value} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
