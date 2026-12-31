"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

export type EntryItem = { id: string; no: string; date: string; description: string; reference: string; source: string; amount: string; status: string };

/** The entries beside the open one: search, pick a source, and move from one entry to the next. */
export function EntryList({ items, on, query, L }: { items: EntryItem[]; on: string; query: string; L: Record<"title" | "search" | "all" | "more" | "none" | "source", string> }) {
  const [q, setQ] = useState(""), [src, setSrc] = useState(""), [max, setMax] = useState(300);
  const box = useRef<HTMLDivElement>(null);
  const sources = useMemo(() => [...new Set(items.map((x) => x.source))], [items]);
  const list = useMemo(() => { const w = q.trim().toLowerCase(); return items.filter((x) => (!src || x.source === src) && (!w || `${x.no} ${x.description} ${x.reference} ${x.amount} ${x.amount.replace(/,/g, "")} ${x.date}`.toLowerCase().includes(w))); }, [items, q, src]);
  // bring the open entry into view inside the list, without moving the page
  useEffect(() => { const b = box.current, a = b?.querySelector<HTMLElement>("[aria-current]"); if (a && b) b.scrollTop = Math.max(0, a.offsetTop - b.offsetTop - 60); }, []);
  return (
    <aside>
      <div className="fx-lh">
        <h2>{L.title} ({list.length})</h2>
        <div><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={L.search} aria-label={L.search} /><select value={src} onChange={(e) => setSrc(e.target.value)} aria-label={L.source}><option value="">{L.all}</option>{sources.map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      <div className="fx-ls" ref={box}>
        {list.slice(0, max).map((x) => (
          <Link key={x.id} href={`/finance/journal?${query}${query ? "&" : ""}e=${x.id}`} scroll={false} prefetch={false} aria-current={x.id === on ? "true" : undefined}>
            <b><bdi>{x.no}</bdi></b><b className="n">{x.amount}</b><span>{x.description}</span><small><bdi>{x.date}</bdi></small><small>{x.source}</small><small>{x.status}</small>
          </Link>
        ))}
        {list.length > max && <button type="button" onClick={() => setMax(max + 300)}>{L.more}</button>}
        {!list.length && <p className="fx-none">{L.none}</p>}
      </div>
    </aside>
  );
}
