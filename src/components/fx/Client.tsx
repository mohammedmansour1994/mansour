"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { Icon } from "../Icon";

const listen = () => () => {};
const closeAfter = (e: MouseEvent<HTMLDetailsElement>) => { if ((e.target as HTMLElement).closest(".menu button")) e.currentTarget.open = false; };

/** The groups of the home screen; `sub` is a second row inside one of them. The open one is remembered on this device; `start` opens a given one. */
export function HomeTabs({ tabs, name, more, start, sub, note }: { tabs: { key: string; label: string; body: ReactNode }[]; name: string; more: string; start?: string; sub?: boolean; note?: ReactNode }) {
  const saved = useSyncExternalStore(listen, () => { try { return localStorage.getItem(name); } catch { return null; } }, () => null);
  const [picked, setPicked] = useState<string | null>(null);
  const has = (k?: string | null) => (tabs.some((x) => x.key === k) ? k! : undefined);
  const on = has(picked) ?? has(start) ?? has(saved) ?? tabs[0]?.key;
  const bar = useRef<HTMLDivElement>(null);
  const pick = (k: string) => { setPicked(k); try { localStorage.setItem(name, k); } catch { /* storage may be off */ } };
  // keep the open group in view when the bar is wider than the screen
  useEffect(() => { const b = bar.current, a = b?.querySelector<HTMLElement>("[aria-selected=true]"); if (a && b) b.scrollBy({ left: a.getBoundingClientRect().left + a.offsetWidth / 2 - b.getBoundingClientRect().left - b.offsetWidth / 2 }); }, [on]);
  return (
    <>
      <div className={sub ? "fx-home sub" : "fx-home"}>
        <div className="fx-tabs" role="tablist" ref={bar}>{tabs.map((x) => <button key={x.key} type="button" role="tab" aria-selected={x.key === on} onClick={() => pick(x.key)}>{x.label}</button>)}</div>
        <details onClick={closeAfter}>
          <summary aria-label={more} title={more}><Icon name="down" className="h-5 w-5" /></summary>
          <div className="menu end-0">{tabs.map((x) => <button key={x.key} type="button" aria-current={x.key === on} onClick={() => pick(x.key)}>{x.label}</button>)}</div>
        </details>
      </div>
      {note}
      {tabs.map((x) => <div key={x.key} role="tabpanel" hidden={x.key !== on}>{x.body}</div>)}
    </>
  );
}

/** Shows one of several views of the same card. */
export function Switch({ options, seg, label }: { options: { label: string; body: ReactNode }[]; seg?: boolean; label: string }) {
  const [i, setI] = useState(0);
  return (
    <>
      {seg
        ? <div className="fx-seg" role="group" aria-label={label}>{options.map((o, j) => <button key={o.label} type="button" aria-pressed={i === j} onClick={() => setI(j)}>{o.label}</button>)}</div>
        : <div className="fx-sw"><select aria-label={label} value={i} onChange={(e) => setI(Number(e.target.value))}>{options.map((o, j) => <option key={o.label} value={j}>{o.label}</option>)}</select></div>}
      {options[i].body}
    </>
  );
}
