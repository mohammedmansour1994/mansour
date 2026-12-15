import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The system is fully dynamic (every page depends on the signed-in user),
  // so we don't use Cache Components / prerendering.
  cacheComponents: false,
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
