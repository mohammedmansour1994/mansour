"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { addUser } from "./actions";

// Same look as components/ui, which only server components can import.
const inputCls =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-brand focus:ring-4 focus:ring-brand/10";
const btnCls =
  "inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-white shadow-sm shadow-brand/20 transition hover:bg-brand-600 active:scale-[.98]";

type Opt = { value: string; label: string };
type Labels = Record<
  | "name" | "email" | "password" | "role" | "employee" | "companies" | "submit" | "added" | "notLinked" | "msgTitle"
  | "msgLink" | "msgEmail" | "msgPassword" | "msgChange" | "email_send" | "whatsapp" | "copy" | "copied" | "another",
  string
>;
type Entry = { full_name: string; email: string; password: string; role: string; employee_id: string; companies: string[] };
type State = { attempt: number; entry: Entry | null; error: string | null; done: boolean; linked: boolean };

/** Adds a user, then shows the sign-in details ready to send, since no email goes out. */
export function AddUserForm({ roles, staff, companies, currentCompany, labels: l }: { roles: Opt[]; staff: Opt[]; companies: Opt[]; currentCompany?: string; labels: Labels }) {
  const [copied, setCopied] = useState(false);
  const [state, act] = useActionState(async (prev: State, fd: FormData | null): Promise<State> => {
    const attempt = prev.attempt + 1;
    if (!fd) return { attempt, entry: null, error: null, done: false, linked: true };
    const text = (k: string) => String(fd.get(k) ?? "");
    const entry = { full_name: text("full_name"), email: text("email").trim().toLowerCase(), password: text("password"), role: text("role"), employee_id: text("employee_id"), companies: fd.getAll("companies").map(String) };
    const r = await addUser(fd);
    return { attempt, entry, error: r.error, done: r.error === null, linked: r.error === null ? r.linked : true };
  }, { attempt: 0, entry: null, error: null, done: false, linked: true });
  const e = state.entry;

  if (state.done && e) {
    const message = `${l.msgTitle}\n${l.msgLink}: ${window.location.origin}/login\n${l.msgEmail}: ${e.email}\n${l.msgPassword}: ${e.password}\n\n${l.msgChange}`;
    return (
      <div className="space-y-3 text-sm" role="status">
        <p className="font-semibold text-emerald-700">{e.full_name}: {l.added}</p>
        {!state.linked && <p className="rounded-xl bg-amber-50 p-3 text-amber-800">{l.notLinked}</p>}
        <pre dir="auto" className="select-all whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-3 font-sans leading-7 text-slate-800">{message}</pre>
        <div className="flex flex-wrap items-center gap-3">
          <a href={`mailto:${encodeURIComponent(e.email)}?subject=${encodeURIComponent(l.msgTitle)}&body=${encodeURIComponent(message.replaceAll("\n", "\r\n"))}`} className={btnCls}>{l.email_send}</a>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className={btnCls}>{l.whatsapp}</a>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(message).then(() => setCopied(true), () => setCopied(false))}
            className="h-10 rounded-xl border border-slate-300 px-4 font-semibold text-slate-700"
          >
            {copied ? l.copied : l.copy}
          </button>
          <form action={() => { setCopied(false); act(null); }}>
            <button type="submit" className="h-10 px-2 font-semibold text-slate-600 underline">{l.another}</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    // The key rebuilds the form after a refused attempt, so what was typed stays in place.
    <form key={state.attempt} action={act} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {state.error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 md:col-span-2">{state.error}</p>}
      <label className="block text-sm"><span className="mb-1 block text-slate-600">{l.name}</span><input name="full_name" required defaultValue={e?.full_name} autoComplete="off" className={inputCls} /></label>
      <label className="block text-sm"><span className="mb-1 block text-slate-600">{l.email}</span><input name="email" type="email" required defaultValue={e?.email} autoComplete="off" dir="ltr" className={inputCls} /></label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{l.password}</span>
        {/* Visible on purpose: the admin passes it on to the new user. */}
        <input name="password" type="text" required minLength={8} defaultValue={e?.password} dir="ltr" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={inputCls} />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{l.role}</span>
        <select name="role" defaultValue={e?.role ?? "hr"} className={inputCls}>
          {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </label>
      <label className="block text-sm">
        <span className="mb-1 block text-slate-600">{l.employee}</span>
        <select name="employee_id" defaultValue={e?.employee_id ?? ""} className={inputCls}>
          <option value="">—</option>
          {staff.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </label>
      <fieldset className="text-sm md:col-span-2">
        <legend className="mb-1 text-slate-600">{l.companies}</legend>
        <div className="flex flex-wrap gap-4">
          {companies.map((c) => (
            <label key={c.value} className="flex items-center gap-2"><input type="checkbox" name="companies" value={c.value} defaultChecked={e ? e.companies.includes(c.value) : c.value === currentCompany} />{c.label}</label>
          ))}
        </div>
      </fieldset>
      <div className="md:col-span-2"><SubmitButton>{l.submit}</SubmitButton></div>
    </form>
  );
}
