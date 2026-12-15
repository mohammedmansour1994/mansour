"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function SubmitButton({ children, className }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  const en = typeof document !== "undefined" && document.documentElement.lang === "en";
  return (
    <button
      type="submit"
      disabled={pending}
      className={
        className ??
        "inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-semibold text-white shadow-sm shadow-brand/20 transition hover:bg-brand-600 active:scale-[.98] disabled:opacity-50"
      }
    >
      {pending ? (en ? "Saving…" : "جارٍ الحفظ…") : children}
    </button>
  );
}
