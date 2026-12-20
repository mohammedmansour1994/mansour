"use client";

import { useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";

/** Password box with a lock icon and a show / hide toggle. */
export function PasswordInput({ className, showLabel, hideLabel }: { className: string; showLabel: string; hideLabel: string }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative" dir="ltr">
      <LockKeyhole aria-hidden className="pointer-events-none absolute inset-y-0 left-4 my-auto h-[18px] w-[18px] text-slate-400" />
      <input name="password" type={shown ? "text" : "password"} required dir="ltr" autoComplete="current-password" className={`${className} !pr-12`} />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? hideLabel : showLabel}
        title={shown ? hideLabel : showLabel}
        className="absolute inset-y-0 right-2 my-auto grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
      >
        {shown ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
      </button>
    </div>
  );
}
