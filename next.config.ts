import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false, // the badge covers the day's total on phones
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
