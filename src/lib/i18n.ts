import "server-only";
import { cookies } from "next/headers";
import { EN } from "./i18n-en";

export type Lang = "ar" | "en";
export type T = (ar: string) => string;

export async function getLang(): Promise<Lang> {
  const c = await cookies();
  return c.get("lang")?.value === "en" ? "en" : "ar";
}

/** Translator: the Arabic text is the key; English comes from the dictionary. */
export async function getT(): Promise<T> {
  const lang = await getLang();
  return lang === "en" ? (s: string) => EN[s] ?? s : (s: string) => s;
}

export async function getI18n() {
  const lang = await getLang();
  const t: T = lang === "en" ? (s) => EN[s] ?? s : (s) => s;
  const locale = lang === "en" ? "en-US" : "ar-KW-u-nu-latn";
  const money = (n: number | string | null | undefined) =>
    n == null || n === ""
      ? "—"
      : `${Number(n).toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 3 })} ${t("د.ك")}`;
  const date = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString(locale) : "—");
  return { lang, t, locale, money, date };
}

/** Colour mode from the "theme" cookie. */
export async function getTheme(): Promise<"light" | "dark"> {
  const c = await cookies();
  return c.get("theme")?.value === "dark" ? "dark" : "light";
}
