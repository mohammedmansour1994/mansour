"use client";
import { useEffect, useState } from "react";

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const HIDE_KEY = "sumou-install-hidden-until";

/** Registers the service worker and offers to install Mansour as an app.
 *  Android / Windows / Mac Chrome & Edge: one-tap install button.
 *  iPhone / iPad Safari: short "Share, then Add to Home Screen" hint (Apple has no install button). */
export function InstallApp({ lang }: { lang: "ar" | "en" }) {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);
  const ar = lang !== "en";

  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const hiddenUntil = Number(localStorage.getItem(HIDE_KEY) || 0);
    if (standalone || Date.now() < hiddenUntil) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const onInstalled = () => setShow(false);
    window.addEventListener("appinstalled", onInstalled);

    const ua = navigator.userAgent;
    const isIos = /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    // Shown a moment after the page opens, not over the first paint.
    const timer = isIos
      ? setTimeout(() => {
          setIos(true);
          setShow(true);
        }, 1500)
      : undefined;
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!show) return null;

  const hide = () => {
    localStorage.setItem(HIDE_KEY, String(Date.now() + 14 * 24 * 3600 * 1000));
    setShow(false);
  };
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setShow(false);
  };

  return (
    <div
      dir={ar ? "rtl" : "ltr"}
      className="fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-white/10 bg-[#223548] p-3 text-white shadow-2xl print:hidden"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/dm/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 text-sm leading-6">
        <div className="font-bold">{ar ? "ثبّت تطبيق دليفري أند مور" : "Install the Delivery and More app"}</div>
        <div className="text-white/75">
          {ios
            ? ar
              ? "اضغط زر المشاركة ⬆︎ ثم «إضافة إلى الشاشة الرئيسية»"
              : "Tap Share ⬆︎ then “Add to Home Screen”"
            : ar
              ? "افتحه من الشاشة الرئيسية مثل أي تطبيق"
              : "Open it from your home screen like any app"}
        </div>
      </div>
      {!ios && deferred && (
        <button onClick={install} className="shrink-0 rounded-xl bg-[#1866c2] px-4 py-2 text-sm font-bold">
          {ar ? "تثبيت" : "Install"}
        </button>
      )}
      <button onClick={hide} aria-label={ar ? "إغلاق" : "Close"} className="shrink-0 rounded-lg px-2 py-1 text-lg text-white/75">
        ×
      </button>
    </div>
  );
}
