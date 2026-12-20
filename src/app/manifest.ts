import type { MetadataRoute } from "next";

/** Makes Mansour installable as an app (phone home screen, Windows/Mac desktop). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Mansour ERP | منصور",
    short_name: "منصور",
    description: "النظام المتكامل لشركة منصور لتوصيل الطلبات",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#0d1033",
    theme_color: "#0b5e52",
    categories: ["business", "productivity", "finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "التشغيل اليومي", short_name: "التشغيل", url: "/operations", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "المالية", short_name: "المالية", url: "/finance", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "الموظفون والسائقون", short_name: "الموظفون", url: "/employees", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "السيارات", short_name: "السيارات", url: "/vehicles", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
