"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

const listen = () => () => {};
const read = () => { try { return localStorage.getItem("fx-home"); } catch { return null; } };

/** The groups of the finance home. The open one is remembered on this device. */
export function HomeTabs({ tabs }: { tabs: { key: string; label: string; body: ReactNode }[] }) {
  const saved = useSyncExternalStore(listen, read, () => null);
  const [picked, setPicked] = useState<string | null>(null);
  const want = picked ?? saved, on = tabs.some((x) => x.key === want) ? want : tabs[0]?.key;
  const pick = (k: string) => { setPicked(k); try { localStorage.setItem("fx-home", k); } catch { /* storage may be off */ } };
  return (
    <>
      <div className="fx-home"><div className="fx-tabs" role="tablist">{tabs.map((x) => <button key={x.key} type="button" role="tab" aria-selected={x.key === on} onClick={() => pick(x.key)}>{x.label}</button>)}</div></div>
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
