"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Icon3D } from "@/components/Icon";
import { Markdown } from "@/components/Markdown";
import type { AgentId, AgentMeta } from "@/lib/ai/agents";

type Line = { agent: AgentId | "chair"; content: string; error?: boolean };

const IDEAS = [
  "خطة لزيادة الطلبات اليومية هذا الشهر",
  "مراجعة التكاليف: الرواتب وإيجار السيارات والغرامات",
  "تجديد الإقامات والرخص المنتهية قريباً",
  "الكاش المتأخر عند السائقين وطريقة تحصيله",
];
const IDEAS_EN = ["A plan to raise daily orders this month", "Cost review: payroll, car rent and fines", "Residencies and licences expiring soon", "Late cash held by drivers and how to collect it"];

export function MeetingRoom({ agents, lang, ready, chair }: { agents: AgentMeta[]; lang: "ar" | "en"; ready: boolean; chair: string }) {
  const en = lang === "en";
  const [picked, setPicked] = useState<AgentId[]>(agents.map((a) => a.id));
  const [topic, setTopic] = useState("");
  const [started, setStarted] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [speaking, setSpeaking] = useState<AgentId | "minutes" | null>(null);
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const byId = (id: string) => agents.find((a) => a.id === id);
  const nm = (a: AgentMeta) => (en ? a.nameEn : a.name);
  const ttl = (a: AgentMeta) => (en ? a.titleEn : a.title);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lines.length, speaking, minutes]);

  const call = async (body: object) => {
    const r = await fetch("/api/ai/meeting", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error === "NO_AI_KEY" ? (en ? "The AI key is not set up yet." : "مفتاح الذكاء الاصطناعي غير مضاف بعد.") : j.error || "error");
    return j;
  };

  /** One round: every attendee speaks in turn, each one hearing the ones before. */
  async function round(start: Line[]) {
    let cur = start;
    for (const id of picked) {
      setSpeaking(id);
      try {
        const j = await call({ topic, attendees: picked, lines: cur.filter((l) => !l.error), step: id });
        cur = [...cur, { agent: id, content: j.reply }];
      } catch (e) {
        cur = [...cur, { agent: id, content: (e as Error).message, error: true }];
      }
      setLines(cur);
    }
    setSpeaking(null);
  }

  async function begin() {
    if (!topic.trim() || !picked.length) return;
    setStarted(true);
    setMinutes("");
    setSent(null);
    setLines([]);
    await round([]);
  }

  async function again() {
    const next: Line[] = note.trim() ? [...lines, { agent: "chair", content: note.trim() }] : lines;
    setNote("");
    setLines(next);
    await round(next);
  }

  async function close() {
    setSpeaking("minutes");
    try {
      const j = await call({ topic, attendees: picked, lines: lines.filter((l) => !l.error), step: "minutes" });
      setMinutes(j.minutes);
    } catch (e) {
      setMinutes(`⚠️ ${(e as Error).message}`);
    }
    setSpeaking(null);
  }

  async function send() {
    try {
      const j = await call({ topic, attendees: picked, lines: [], step: "send", minutes });
      setSent(j.ok ? (en ? `Minutes sent to ${j.sent} people in the app.` : `أُرسل المحضر إلى ${j.sent} شخص داخل النظام.`) : j.error);
    } catch (e) {
      setSent((e as Error).message);
    }
  }

  const busy = speaking !== null;

  return (
    <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
      {/* set-up */}
      <section className="card h-fit p-5">
        <h2 className="mb-3 font-extrabold text-slate-900">{en ? "Who attends" : "الحضور"}</h2>
        <div className="space-y-2">
          {agents.map((a) => {
            const on = picked.includes(a.id);
            return (
              <button
                key={a.id}
                type="button"
                disabled={busy}
                onClick={() => setPicked((p) => (on ? p.filter((x) => x !== a.id) : [...p, a.id]))}
                className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-start transition ${on ? "border-transparent bg-slate-50 ring-2" : "border-slate-200 opacity-60 hover:opacity-100"}`}
                style={on ? { ["--tw-ring-color" as string]: a.c2 } : undefined}
              >
                <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-slate-800">{nm(a)}</span>
                  <span className="block truncate text-xs text-slate-500">{ttl(a)}</span>
                </span>
                <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${on ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-400"}`}>{on ? "✓" : ""}</span>
              </button>
            );
          })}
        </div>
        <h2 className="mb-2 mt-5 font-extrabold text-slate-900">{en ? "Agenda" : "موضوع الاجتماع"}</h2>
        <textarea
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={busy}
          rows={4}
          placeholder={en ? "What should the team discuss?" : "إيش تبي الفريق يناقش؟"}
          className="w-full resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[14px] outline-none focus:ring-4 focus:ring-brand/15"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {(en ? IDEAS_EN : IDEAS).map((s) => (
            <button key={s} type="button" disabled={busy} onClick={() => setTopic(s)} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] text-slate-600 hover:bg-slate-200">
              {s}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={begin}
          disabled={!ready || busy || !topic.trim() || !picked.length}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-l from-[#4f46e5] to-[#7c3aed] font-bold text-white shadow-lg shadow-indigo-500/25 transition active:scale-[.98] disabled:opacity-40"
        >
          <Icon name="groups" className="h-5 w-5" /> {started ? (en ? "Start a new meeting" : "ابدأ اجتماعاً جديداً") : en ? "Start the meeting" : "ابدأ الاجتماع"}
        </button>
      </section>

      {/* the table */}
      <section className="card overflow-hidden">
        <div className="relative overflow-hidden bg-gradient-to-l from-[#0a0c2b] via-[#1b1863] to-[#3730a3] px-5 py-5 text-white">
          <div aria-hidden className="pointer-events-none absolute -top-16 start-1/3 h-40 w-40 rounded-full bg-violet-400/30 blur-3xl" />
          <div className="relative text-xs text-indigo-200">{en ? "Meeting room" : "غرفة الاجتماعات"} · {en ? "chaired by" : "برئاسة"} {chair}</div>
          <div className="relative mt-1 text-lg font-extrabold">{started ? topic : en ? "No meeting running" : "لا يوجد اجتماع الآن"}</div>
          <div className="relative mt-3 flex -space-x-2 rtl:space-x-reverse">
            {picked.map((id) => {
              const a = byId(id)!;
              return (
                <span key={id} className={`rounded-[14px] ring-2 ring-[#1b1863] transition ${speaking === id ? "scale-110" : ""}`} title={nm(a)}>
                  <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={38} />
                </span>
              );
            })}
          </div>
        </div>

        <div className="thin-scroll max-h-[62vh] min-h-[320px] space-y-4 overflow-y-auto px-4 py-5 md:px-6">
          {!started && (
            <p className="py-16 text-center text-sm text-slate-500">
              {en ? "Pick the attendees and the agenda, then start. Each AI employee checks its own data and speaks in turn." : "اختر الحضور والموضوع ثم ابدأ. كل موظف ذكي يراجع بيانات قسمه ويتكلم بدوره."}
            </p>
          )}
          {lines.map((l, i) => {
            if (l.agent === "chair")
              return (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-ee-md bg-brand px-4 py-2.5 text-[14px] text-white shadow-sm">
                    <div className="mb-0.5 text-[11px] font-semibold text-white/70">{chair || (en ? "Chair" : "رئيس الاجتماع")}</div>
                    {l.content}
                  </div>
                </div>
              );
            const a = byId(l.agent)!;
            return (
              <div key={i} className="flex items-start gap-2.5">
                <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={36} />
                <div className={`max-w-[88%] rounded-2xl rounded-ss-md px-4 py-2.5 text-[14px] shadow-sm ring-1 ${l.error ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-white text-slate-800 ring-slate-200"}`}>
                  <div className="mb-0.5 text-[12px] font-bold" style={{ color: a.c2 }}>
                    {nm(a)} · <span className="font-medium text-slate-500">{ttl(a)}</span>
                  </div>
                  <Markdown text={l.content} />
                </div>
              </div>
            );
          })}
          {speaking && speaking !== "minutes" && (
            <div className="flex items-center gap-2.5">
              <Icon3D name={byId(speaking)!.icon} c1={byId(speaking)!.c1} c2={byId(speaking)!.c2} size={36} />
              <div className="flex items-center gap-1.5 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="h-2 w-2 animate-bounce rounded-full" style={{ background: byId(speaking)!.c2, animationDelay: `${d * 0.15}s` }} />
                ))}
                <span className="ms-1 text-xs text-slate-500">{en ? `${nm(byId(speaking)!)} is checking the data…` : `${nm(byId(speaking)!)} يراجع بيانات قسمه…`}</span>
              </div>
            </div>
          )}
          {speaking === "minutes" && <p className="text-center text-sm text-slate-500">{en ? "Writing the minutes…" : "جارٍ كتابة المحضر…"}</p>}
          {minutes && (
            <div className="rounded-2xl bg-gradient-to-b from-indigo-50 to-white p-4 ring-1 ring-indigo-100">
              <div className="mb-2 flex items-center gap-2 font-extrabold text-indigo-900">
                <Icon name="documents" className="h-5 w-5" /> {en ? "Meeting minutes" : "محضر الاجتماع"}
              </div>
              <Markdown text={minutes} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" onClick={send} disabled={!!sent} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white disabled:opacity-50">
                  <Icon name="send" className="h-4 w-4 rtl:-scale-x-100" /> {en ? "Send the minutes to the managers" : "أرسل المحضر للمسؤولين"}
                </button>
                <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-700 ring-1 ring-slate-200">
                  <Icon name="print" className="h-4 w-4" /> {en ? "Print" : "طباعة"}
                </button>
                {sent && <span className="text-sm font-semibold text-emerald-700">{sent}</span>}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {started && !busy && (
          <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 bg-slate-50/60 p-3 md:p-4">
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={1}
              placeholder={en ? "Your comment or question to the team (optional)…" : "تعليقك أو سؤالك للفريق (اختياري)…"}
              className="min-h-[46px] min-w-[220px] flex-1 resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[14px] outline-none focus:ring-4 focus:ring-brand/15"
            />
            <button type="button" onClick={again} className="inline-flex h-[46px] items-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50">
              <Icon name="undo" className="h-4 w-4" /> {en ? "Another round" : "جولة نقاش ثانية"}
            </button>
            <button type="button" onClick={close} className="inline-flex h-[46px] items-center gap-2 rounded-2xl bg-gradient-to-l from-[#4f46e5] to-[#7c3aed] px-4 text-sm font-bold text-white">
              <Icon name="documents" className="h-4 w-4" /> {en ? "Close and write minutes" : "اختم الاجتماع واكتب المحضر"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
