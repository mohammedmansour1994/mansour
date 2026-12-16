import type { Metadata } from "next";
import { Cairo } from "next/font/google";
import { getLang, getTheme } from "@/lib/i18n";
import "./globals.css";

const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo" });

export const metadata: Metadata = {
  title: "Sumou ERP | سمو ERP",
  description: "النظام المتكامل لشركة سمو العالمية لتوصيل الطلبات",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [lang, theme] = await Promise.all([getLang(), getTheme()]);
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"} className={`${cairo.variable} h-full antialiased ${theme === "dark" ? "dark" : ""}`}>
      <body className="min-h-full bg-slate-50 font-sans text-slate-900">{children}</body>
    </html>
  );
}
