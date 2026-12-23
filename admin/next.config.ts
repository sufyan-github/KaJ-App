import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // vite.config.ts (the Cloudflare build) turns this off; `next build` keeps it.
  output: process.env.KAJ_ADMIN_TARGET === "cloudflare" ? undefined : "standalone",
  poweredByHeader: false,
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
