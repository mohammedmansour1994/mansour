import type { NextConfig } from "next";
import { randomBytes } from "node:crypto";

const nextConfig: NextConfig = {
  // The system is fully dynamic (every page depends on the signed-in user),
  // so we don't use Cache Components / prerendering.
  cacheComponents: false,
  // Fallback key for the sign-in picture check, new on every build (server code only reads it).
  env: { CAPTCHA_BUILD_SECRET: process.env.CAPTCHA_BUILD_SECRET || randomBytes(32).toString("hex") },
  // Basic browser protections on every page: no framing (clickjacking), no MIME sniffing,
  // no full URLs leaked to other sites, and no camera/location access unless a page asks for it.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "15mb", // document and vehicle-photo uploads
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
