"use client";

import { useEffect, useRef, useState } from "react";
import { Icon, Icon3D } from "@/components/Icon";
import { Markdown } from "@/components/Markdown";
import type { AgentId, AgentMeta } from "@/lib/ai/agents";

type Msg = { role: "user" | "assistant"; content: string; error?: boolean };
type Agent = AgentMeta & { canAct: boolean; email: string | null; ext: string };

/* the browser speech API is not in the TypeScript DOM types everywhere */
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };

const plain = (md: string) => md.replace(/\|[\s:|-]+\|/g, " ").replace(/[|#*`>]/g, " ").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ").trim();

const STORE = "ai-chats-v1";

export function AiWorkspace({ agents, start, lang, ready, userName }: { agents: Agent[]; start: AgentId; lang: "ar" | "en"; ready: boolean; userName: string }) {
  const en = lang === "en";
  const [active, setActive] = useState<AgentId>(start);
  const [chats, setChats] = useState<Record<string, Msg[]>>({});
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const a = agents.find((x) => x.id === active) ?? agents[0];
  const msgs = chats[a.id] ?? [];

  useEffect(() => {
    // restore earlier conversations after the first paint (localStorage is not there on the server)
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
        if (saved && typeof saved === "object") setChats(saved);
      } catch {}
    }, 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(Object.entries(chats).map(([k, v]) => [k, v.filter((m) => !m.error).slice(-30)]))));
    } catch {}
  }, [chats]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs.length, busy]);

  async function send(text: string): Promise<string | null> {
    const q = text.trim();
    if (!q || busy) return null;
    const id = a.id;
    const next: Msg[] = [...(chats[id] ?? []).filter((m) => !m.error), { role: "user", content: q }];
    setChats((c) => ({ ...c, [id]: next }));
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agent: id, messages: next.map(({ role, content }) => ({ role, content })) }),
      });
      const j = await res.json().catch(() => ({}));
      const reply: Msg = res.ok
        ? { role: "assistant", content: j.reply }
        : {
            role: "assistant",
            error: true,
            content:
              j.error === "NO_AI_KEY"
                ? en ? "The AI key is not set up yet (ANTHROPIC_API_KEY in Vercel)." : "مفتاح الذكاء الاصطناعي غير مضاف بعد (ANTHROPIC_API_KEY في Vercel)."
                : `${en ? "Something went wrong, try again." : "حدث خطأ، حاول مرة أخرى."} ${j.error ?? ""}`,
          };
      setChats((c) => ({ ...c, [id]: [...next, reply] }));
      return reply.content;
    } catch {
      const msg = en ? "No connection, try again." : "لا يوجد اتصال، حاول مرة أخرى.";
      setChats((c) => ({ ...c, [id]: [...next, { role: "assistant", error: true, content: msg }] }));
      return msg;
    } finally {
      setBusy(false);
    }
  }

  // ---------- voice call: speak to the AI employee and hear the answer ----------
  const [call, setCall] = useState(false);
  const [listening, setListening] = useState(false);
  const callRef = useRef(false);
  const recRef = useRef<Rec | null>(null);
  const [canCall, setCanCall] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setCanCall("webkitSpeechRecognition" in window || "SpeechRecognition" in window), 0);
    return () => clearTimeout(t);
  }, []);

  function speak(text: string, then: () => void) {
    const synth = window.speechSynthesis;
    if (!synth) return then();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(plain(text).slice(0, 1200));
    u.lang = en ? "en-US" : "ar-SA";
    const v = synth.getVoices().find((x) => x.lang.toLowerCase().startsWith(en ? "en" : "ar"));
    if (v) u.voice = v;
    u.rate = 1;
    u.onend = then;
    u.onerror = then;
    synth.speak(u);
  }

  function listen() {
    if (!callRef.current) return;
    const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const SR = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = en ? "en-US" : "ar-KW";
    rec.interimResults = false;
    rec.continuous = false;
    let heard = "";
    rec.onresult = (e) => {
      heard = Array.from(e.results).map((r) => r[0].transcript).join(" ");
    };
    rec.onerror = () => setListening(false);
    rec.onend = async () => {
      setListening(false);
      if (!callRef.current) return;
      if (!heard.trim()) return listen();
      const reply = await send(heard);
      if (reply && callRef.current) speak(reply, listen);
    };
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  function startCall() {
    callRef.current = true;
    setCall(true);
    speak(en ? `Hello, this is ${a.nameEn}. How can I help?` : `أهلاً، معك ${a.name}، ${a.title}. تفضّل، كيف أقدر أساعدك؟`, listen);
  }
  function endCall() {
    callRef.current = false;
    setCall(false);
    setListening(false);
    recRef.current?.stop();
    window.speechSynthesis?.cancel();
  }

  const name = (x: Agent) => (en ? x.nameEn : x.name);
  const title = (x: Agent) => (en ? x.titleEn : x.title);

  return (
    <div className="mb-6 space-y-6">
      {/* the team */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {agents.map((x) => {
          const on = x.id === a.id;
          return (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                if (call) endCall();
                setActive(x.id);
              }}
              className={`card group relative overflow-hidden p-4 text-start transition hover:-translate-y-0.5 hover:shadow-xl ${on ? "ring-2" : ""}`}
              style={on ? { ["--tw-ring-color" as string]: x.c2 } : undefined}
            >
              <div aria-hidden className="pointer-events-none absolute -end-8 -top-10 h-28 w-28 rounded-full opacity-30 blur-2xl" style={{ background: x.c1 }} />
              <div className="relative flex items-center gap-3">
                <Icon3D name={x.icon} c1={x.c1} c2={x.c2} size={52} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[15px] font-extrabold text-slate-900">
                    {name(x)}
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                    </span>
                  </div>
                  <div className="truncate text-xs font-medium text-slate-500">{title(x)}</div>
                </div>
              </div>
              <ul className="relative mt-3 hidden space-y-1 text-[12px] text-slate-600 md:block">
                {(en ? x.dutiesEn : x.duties).slice(0, 3).map((d) => (
                  <li key={d} className="flex items-center gap-1.5">
                    <Icon name="check" className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} /> <span className="truncate">{d}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      {/* the conversation */}
      <section className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4" style={{ background: `linear-gradient(90deg, ${a.c1}33, transparent)` }}>
          <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={44} />
          <div className="min-w-0 flex-1">
            <div className="font-extrabold text-slate-900">
              {name(a)} · <span className="font-semibold text-slate-600">{title(a)}</span>
            </div>
            <div className="text-xs text-slate-500">
              {en ? "AI employee · reads live company data with your permissions" : "موظف ذكاء اصطناعي · يقرأ بيانات الشركة الحية بصلاحياتك"}
              {a.canAct ? (en ? " · can send alerts and emails when you ask" : " · يرسل التنبيهات والإيميلات عند طلبك") : ""}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1"><Icon name="phone" className="h-3.5 w-3.5" /> {en ? "Ext." : "تحويلة"} {a.ext}</span>
              {a.email && <span className="inline-flex items-center gap-1" dir="ltr"><Icon name="mail" className="h-3.5 w-3.5" /> {a.email}</span>}
            </div>
          </div>
          {canCall && ready && (
            <button
              type="button"
              onClick={call ? endCall : startCall}
              className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white shadow-sm ${call ? "bg-rose-600" : "bg-emerald-600"}`}
            >
              <Icon name={call ? "close" : "phone"} className="h-4 w-4" /> {call ? (en ? "End call" : "إنهاء المكالمة") : en ? "Call" : "اتصال صوتي"}
            </button>
          )}
          {msgs.length > 0 && (
            <button type="button" onClick={() => setChats((c) => ({ ...c, [a.id]: [] }))} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100">
              {en ? "New chat" : "محادثة جديدة"}
            </button>
          )}
        </div>

        {call && (
          <div className="flex items-center justify-center gap-3 bg-gradient-to-l from-emerald-600 to-teal-500 px-4 py-3 text-sm font-bold text-white">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-white" />
            </span>
            {listening ? (en ? "Listening… speak now" : "يسمعك الآن… تكلّم") : busy ? (en ? "Thinking…" : "يفكر…") : en ? `On a call with ${a.nameEn}` : `في مكالمة مع ${a.name}`}
          </div>
        )}
        <div className="thin-scroll max-h-[58vh] min-h-[280px] space-y-4 overflow-y-auto px-4 py-5 md:px-6">
          {msgs.length === 0 && (
            <div className="py-4 text-center">
              <div className="mx-auto mb-3 w-fit">
                <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={64} />
              </div>
              <p className="text-[15px] font-bold text-slate-800">
                {en ? `Hi ${userName || ""}, I'm ${name(a)}, your ${title(a).toLowerCase()}.` : `أهلاً ${userName || ""}، أنا ${name(a)}، ${title(a)} الذكي.`}
              </p>
              <p className="mx-auto mt-1 max-w-lg text-sm text-slate-500">
                {en ? "Ask me anything about my area. I answer from the system's live data." : "اسألني عن أي شيء في قسمي، وأجاوبك من بيانات النظام مباشرة."}
              </p>
              <div className="mx-auto mt-4 flex max-w-2xl flex-wrap justify-center gap-2">
                {(en ? a.startersEn : a.starters).map((s) => (
                  <button key={s} type="button" disabled={!ready || busy} onClick={() => send(s)} className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 shadow-sm transition hover:border-transparent hover:text-white disabled:opacity-50" onMouseEnter={(e) => (e.currentTarget.style.background = a.c2)} onMouseLeave={(e) => (e.currentTarget.style.background = "")}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {msgs.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-md bg-brand px-4 py-2.5 text-[14px] text-white shadow-sm">{m.content}</div>
              </div>
            ) : (
              <div key={i} className="flex items-start gap-2.5">
                <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={32} />
                <div className={`max-w-[88%] rounded-2xl rounded-ss-md px-4 py-2.5 text-[14px] shadow-sm ring-1 ${m.error ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-white text-slate-800 ring-slate-200"}`}>
                  <Markdown text={m.content} />
                </div>
              </div>
            ),
          )}
          {busy && (
            <div className="flex items-center gap-2.5">
              <Icon3D name={a.icon} c1={a.c1} c2={a.c2} size={32} />
              <div className="flex items-center gap-1.5 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="h-2 w-2 animate-bounce rounded-full" style={{ background: a.c2, animationDelay: `${d * 0.15}s` }} />
                ))}
                <span className="ms-1 text-xs text-slate-500">{en ? `${name(a)} is checking the data…` : `${name(a)} يراجع البيانات…`}</span>
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2 border-t border-slate-100 bg-slate-50/60 p-3 md:p-4"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            disabled={!ready}
            placeholder={ready ? (en ? `Message ${name(a)}…` : `اكتب رسالتك إلى ${name(a)}…`) : en ? "Waiting for the AI key" : "بانتظار إضافة مفتاح الذكاء الاصطناعي"}
            className="max-h-40 min-h-[46px] flex-1 resize-none rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[14px] outline-none focus:ring-4 focus:ring-brand/15 disabled:opacity-60"
          />
          <button type="submit" disabled={!ready || busy || !input.trim()} className="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-2xl text-white shadow-md transition active:scale-95 disabled:opacity-40" style={{ background: `linear-gradient(150deg, ${a.c1}, ${a.c2})` }} aria-label={en ? "Send" : "إرسال"}>
            <Icon name="send" className="h-5 w-5 rtl:-scale-x-100" />
          </button>
        </form>
      </section>
    </div>
  );
}
