import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Native SQLite driver: load it from node_modules instead of bundling it.
  serverExternalPackages: ["@libsql/client"],
  outputFileTracingRoot: import.meta.dirname,
  outputFileTracingIncludes: { "/api/**": ["./drizzle/**/*"] },
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
