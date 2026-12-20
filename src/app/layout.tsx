import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import { getLang, getTheme } from "@/lib/i18n";
import { InstallApp } from "@/components/InstallApp";
import "./globals.css";

const cairo = Cairo({ subsets: ["arabic", "latin"], variable: "--font-cairo" });

export const metadata: Metadata = {
  title: "شركة منصور | Mansour Company",
  description: "النظام المتكامل لشركة منصور",
  applicationName: "منصور",
  appleWebApp: { capable: true, title: "منصور", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/m/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/m/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
  authors: [{ name: "Mohammed Mansour" }],
  creator: "Mohammed Mansour",
  other: { copyright: `© ${new Date().getFullYear()} Mohammed Mansour, Mansour Company. All rights reserved.` },
};

export const viewport: Viewport = {
  themeColor: "#0b5e52",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [lang, theme] = await Promise.all([getLang(), getTheme()]);
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"} className={`${cairo.variable} h-full antialiased ${theme === "dark" ? "dark" : ""}`}>
      <body className="min-h-full bg-slate-50 font-sans text-slate-900">{children}
        <InstallApp lang={lang} />
      </body>
    </html>
  );
}
