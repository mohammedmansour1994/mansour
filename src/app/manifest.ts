import type { MetadataRoute } from "next";

/** Makes the system installable as an app (phone home screen, Windows/Mac desktop). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "مجموعة دليفري أند مور | Delivery and More",
    short_name: "دليفري أند مور",
    description: "النظام المتكامل لمجموعة دليفري أند مور",
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#354a5f",
    theme_color: "#354a5f",
    categories: ["business", "productivity", "finance"],
    icons: [
      { src: "/icons/dm/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/dm/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/dm/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "التشغيل اليومي", short_name: "التشغيل", url: "/operations", icons: [{ src: "/icons/dm/icon-192.png", sizes: "192x192" }] },
      { name: "المالية", short_name: "المالية", url: "/finance", icons: [{ src: "/icons/dm/icon-192.png", sizes: "192x192" }] },
      { name: "الموظفون والسائقون", short_name: "الموظفون", url: "/employees", icons: [{ src: "/icons/dm/icon-192.png", sizes: "192x192" }] },
      { name: "السيارات", short_name: "السيارات", url: "/vehicles", icons: [{ src: "/icons/dm/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
