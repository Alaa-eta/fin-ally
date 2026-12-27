import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const shared: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
};

const backendUrl = process.env.BACKEND_URL ?? "http://localhost:8010";

/** Static export for production; an /api proxy (uncompressed, so SSE is not buffered) in development. */
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return { ...shared, output: "export" };
  return {
    ...shared,
    compress: false,
    rewrites: async () => [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }],
  };
}
