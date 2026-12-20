import type { NextConfig } from "next";
import { randomBytes } from "node:crypto";

const nextConfig: NextConfig = {
  // The system is fully dynamic (every page depends on the signed-in user),
  // so we don't use Cache Components / prerendering.
  cacheComponents: false,
  // Fallback key for the sign-in picture check, new on every build (server code only reads it).
  env: { CAPTCHA_BUILD_SECRET: process.env.CAPTCHA_BUILD_SECRET || randomBytes(32).toString("hex") },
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
