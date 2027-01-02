import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // the badge covers the day's total on phones
  poweredByHeader: false,
  // No other website may show Worktrack inside itself, and browsers remember to use https.
  headers: async () => [{ source: "/:path*", headers: [
    { key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, { key: "Strict-Transport-Security", value: "max-age=31536000" },
  ] }],
  cacheComponents: true,
  partialPrefetching: true,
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
