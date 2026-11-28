import type { NextConfig } from "next";

/** Same-origin proxy: the browser keeps calling /api/v1 while Nest runs on :3000. */
const apiTarget = (process.env.API_TARGET_URL ?? "http://localhost:3000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${apiTarget}/api/v1/:path*` },
    ];
  },
};

export default nextConfig;
