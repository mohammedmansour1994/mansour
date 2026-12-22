"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

type Note = { id: number; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null };

/**
 * The bell in the header: a live count (checked every minute and when the tab comes back),
 * a drop-down with the latest notifications, and a short pop-up when something new arrives.
 */
export function NotificationBell({ initial, label, lang }: { initial: number; label: string; lang: "ar" | "en" }) {
  const en = lang === "en";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initial);
  const [items, setItems] = useState<Note[] | null>(null);
  const [toast, setToast] = useState<Note | null>(null);
  const [now, setNow] = useState(0);
  const lastTop = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/notifications", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { unread: number; items: Note[] };
      setUnread(j.unread);
      setItems(j.items);
      setNow(Date.now());
      const top = j.items[0];
      if (top && lastTop.current !== null && top.id > lastTop.current && !top.read_at) {
        setToast(top);
        setTimeout(() => setToast((t) => (t?.id === top.id ? null : t)), 7000);
      }
      if (top) lastTop.current = Math.max(lastTop.current ?? 0, top.id);
      else lastTop.current ??= 0;
    } catch {}
  }, []);

  useEffect(() => {
    // the count comes with the page, so the first check waits until the page has settled,
    // and a tab in the background does not ask the server at all
    const first = setTimeout(load, 3000);
    const t = setInterval(() => document.visibilityState === "visible" && load(), 60000);
    const vis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  async function markRead(id?: number) {
    await fetch("/api/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(id ? { id } : {}) }).catch(() => {});
    setItems((xs) => xs?.map((n) => (!id || n.id === id ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n)) ?? xs);
    setUnread((u) => (id ? Math.max(0, u - 1) : 0));
  }

  function go(n: Note) {
    setOpen(false);
    setToast(null);
    if (!n.read_at) markRead(n.id);
    router.push(n.link && n.link.startsWith("/") ? n.link : "/notifications");
  }

  const ago = (s: string) => {
    const m = Math.round((now - Date.parse(s)) / 60000);
    if (m < 1) return en ? "now" : "الآن";
    if (m < 60) return en ? `${m} min` : `قبل ${m} د`;
    const h = Math.round(m / 60);
    if (h < 24) return en ? `${h} h` : `قبل ${h} س`;
    const d = Math.round(h / 24);
    return en ? `${d} d` : `قبل ${d} يوم`;
  };
  const icon = (t: string) => (t.startsWith("🤖") ? "ai" : /رفض/.test(t) ? "bad" : /إعادة|أعيد/.test(t) ? "undo" : /اعتماد|اعتُمد|سند/.test(t) ? "ok" : /ينتهي|انتهاء|الإقامة|رخصة|تأمين|استمارة|جواز/.test(t) ? "clock" : "bell");
  const clean = (t: string) => t.replace(/^🤖\s*/, "");

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) load();
        }}
        className="relative grid h-11 w-11 place-items-center rounded-full text-[var(--navy2)] hover:bg-white/50"
        aria-label={label}
        title={label}
        aria-expanded={open}
      >
        <Icon name="bell" className={`h-[25px] w-[25px] ${unread > 0 ? "origin-top animate-[bell_2.4s_ease-in-out_infinite]" : ""}`} />
        {unread > 0 && (
          <span className="absolute end-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#ef3b4f] px-1 text-[10.5px] font-bold text-white ring-2 ring-white/80">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-full z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-[#e1e8f3] bg-white text-sm text-slate-700 shadow-2xl">
          <div className="flex items-center justify-between bg-gradient-to-l from-[#0a2350] to-[#1a73e8] px-4 py-3 text-white">
            <span className="font-extrabold">{label}</span>
            {unread > 0 && (
              <button type="button" onClick={() => markRead()} className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold hover:bg-white/25">
                {en ? "Mark all read" : "تعليم الكل كمقروء"}
              </button>
            )}
          </div>
          <ul className="thin-scroll max-h-[60vh] divide-y divide-slate-100 overflow-y-auto">
            {items === null && <li className="px-4 py-6 text-center text-slate-400">…</li>}
            {items?.length === 0 && <li className="px-4 py-8 text-center text-slate-500">{en ? "No notifications yet." : "لا توجد إشعارات بعد."}</li>}
            {items?.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => go(n)} className={`flex w-full items-start gap-3 px-4 py-3 text-start hover:bg-slate-50 ${n.read_at ? "opacity-70" : ""}`}>
                  <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${n.read_at ? "bg-slate-100 text-slate-500" : n.title.startsWith("🤖") ? "bg-violet-50 text-violet-600" : "bg-blue-50 text-[#1a73e8]"}`}>
                    <Icon name={icon(n.title)} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      {!n.read_at && <span className="h-2 w-2 shrink-0 rounded-full bg-[#ef3b4f]" />}
                      <span className="line-clamp-1 font-semibold text-slate-800">{clean(n.title)}</span>
                    </span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-slate-500">{n.body}</span>}
                    <span className="mt-0.5 block text-[11px] text-slate-400">{ago(n.created_at)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 border-t border-slate-100 text-center text-[13px] font-semibold">
            <Link href="/notifications" onClick={() => setOpen(false)} className="px-3 py-2.5 text-[#1a73e8] hover:bg-slate-50">
              {en ? "All notifications" : "كل الإشعارات"}
            </Link>
            <Link href="/ai" onClick={() => setOpen(false)} className="border-s border-slate-100 px-3 py-2.5 text-violet-600 hover:bg-slate-50">
              {en ? "AI employees" : "الموظفون الأذكياء"}
            </Link>
          </div>
        </div>
      )}

      {toast && !open && (
        <button
          type="button"
          onClick={() => go(toast)}
          className="fixed bottom-5 end-5 z-[60] flex w-[min(92vw,360px)] items-start gap-3 rounded-2xl border border-[#e1e8f3] bg-white p-4 text-start shadow-2xl"
          style={{ animation: "rise .35s ease-out" }}
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#1a73e8] to-[#7c3aed] text-white">
            <Icon name={icon(toast.title)} className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-[#1a73e8]">{en ? "New notification" : "إشعار جديد"}</span>
            <span className="line-clamp-1 font-bold text-slate-800">{clean(toast.title)}</span>
            {toast.body && <span className="line-clamp-2 text-[12.5px] text-slate-500">{toast.body}</span>}
          </span>
        </button>
      )}
    </div>
  );
}
