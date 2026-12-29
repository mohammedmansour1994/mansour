"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Icon } from "./Icon";

export type Tile = { key: string; page: number; w: 1 | 2 | 3; h?: 1 | 2; title: string; href: string; body: ReactNode };
type Labels = { pages: string[]; customise: string; done: string; earlier: string; later: string; hide: string; show: string; dots: string };

const KEY = "dash-tiles";
type Saved = { order: string[]; off: string[] };

/** The dashboard: white tiles on the slate ground, in pages (the dots), which each person can reorder or hide on their device. */
export function DashGrid({ tiles, labels, period }: { tiles: Tile[]; labels: Labels; period: ReactNode }) {
  const pages = [...new Set(tiles.map((t) => t.page))].sort();
  const [page, setPage] = useState(pages[0] ?? 0);
  const [edit, setEdit] = useState(false);
  const [saved, setSaved] = useState<Saved>({ order: [], off: [] });
  const touch = useRef<[number, number] | null>(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved layout exists only in the browser
      if (Array.isArray(s?.order) && Array.isArray(s?.off)) setSaved(s);
    } catch {}
  }, []);
  const save = (s: Saved) => {
    setSaved(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {}
  };

  const rank = (k: string) => {
    const i = saved.order.indexOf(k);
    return i < 0 ? 1000 + tiles.findIndex((t) => t.key === k) : i;
  };
  const sorted = [...tiles].sort((a, b) => rank(a.key) - rank(b.key));
  const here = sorted.filter((t) => t.page === page);
  const shown = here.filter((t) => edit || !saved.off.includes(t.key));

  const move = (k: string, by: 1 | -1) => {
    const i = here.findIndex((t) => t.key === k), other = here[i + by];
    if (!other) return;
    const keys = sorted.map((t) => t.key), a = keys.indexOf(k), b = keys.indexOf(other.key);
    [keys[a], keys[b]] = [keys[b], keys[a]];
    save({ ...saved, order: keys });
  };
  const toggle = (k: string) => save({ ...saved, off: saved.off.includes(k) ? saved.off.filter((x) => x !== k) : [...saved.off, k] });

  return (
    <div>
      <div className="dbar">
        <div>{period}</div>
        {pages.length > 1 ? (
          <div className="dots" role="group" aria-label={labels.dots}>
            {pages.map((p) => (
              <button key={p} type="button" aria-pressed={p === page} aria-label={labels.pages[p]} title={labels.pages[p]} onClick={() => setPage(p)}><i /></button>
            ))}
          </div>
        ) : <span />}
        <button type="button" className="top-btn justify-self-end" aria-pressed={edit} aria-label={edit ? labels.done : labels.customise} title={edit ? labels.done : labels.customise} onClick={() => setEdit(!edit)}>
          <Icon name={edit ? "ok" : "apps"} className="h-5 w-5" />
        </button>
      </div>
      <div
        className="tiles"
        onTouchStart={(e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current[0], dy = e.changedTouches[0].clientY - touch.current[1];
          touch.current = null;
          if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
          const next = pages[pages.indexOf(page) + (dx > 0 === (document.documentElement.dir === "rtl") ? 1 : -1)];
          if (next !== undefined) setPage(next);
        }}
      >
        {shown.map((x) => {
          const off = saved.off.includes(x.key);
          return (
            <section key={x.key} className={`tl ${off ? "opacity-50" : ""}`} style={{ ["--w" as string]: x.w, ["--h" as string]: x.h ?? 1 }}>
              {edit && (
                <div className="tl-edit">
                  <button type="button" onClick={() => move(x.key, -1)} aria-label={`${labels.earlier}: ${x.title}`}><Icon name="right" className="h-4 w-4 ltr:rotate-180" /></button>
                  <button type="button" onClick={() => move(x.key, 1)} aria-label={`${labels.later}: ${x.title}`}><Icon name="left" className="h-4 w-4 ltr:rotate-180" /></button>
                  <button type="button" onClick={() => toggle(x.key)} aria-label={`${off ? labels.show : labels.hide}: ${x.title}`}><Icon name={off ? "plus" : "close"} className="h-4 w-4" /></button>
                </div>
              )}
              <h2><Link href={x.href}>{x.title}</Link></h2>
              {x.body}
              <Icon name="left" className="tl-go ltr:rotate-180" />
            </section>
          );
        })}
      </div>
    </div>
  );
}
