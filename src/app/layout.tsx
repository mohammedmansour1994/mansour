import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { getLang, getTheme } from "@/lib/i18n";
import { InstallApp } from "@/components/InstallApp";
import "./globals.css";

const plex = IBM_Plex_Sans_Arabic({ subsets: ["arabic", "latin"], weight: ["400", "500", "600", "700"], variable: "--font-app" });

export const metadata: Metadata = {
  title: "مجموعة دليفري أند مور | Delivery and More",
  description: "النظام المتكامل لمجموعة دليفري أند مور",
  applicationName: "دليفري أند مور",
  appleWebApp: { capable: true, title: "دليفري أند مور", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icons/dm/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/dm/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
  authors: [{ name: "Mohammed Mansour" }],
  creator: "Mohammed Mansour",
  other: { copyright: `© ${new Date().getFullYear()} Mohammed Mansour. All rights reserved.` },
};

export const viewport: Viewport = {
  themeColor: "#354a5f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [lang, theme] = await Promise.all([getLang(), getTheme()]);
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"} className={`${plex.variable} h-full antialiased ${theme === "dark" ? "dark" : ""}`}>
      <body className="min-h-full bg-slate-50 font-sans text-slate-900">{children}
        <InstallApp lang={lang} />
      </body>
    </html>
  );
}
