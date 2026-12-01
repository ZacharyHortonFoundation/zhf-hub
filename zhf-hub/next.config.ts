import path from "node:path";
import type { NextConfig } from "next";

// Only the Drive dashboard (DRIVE_ORIGIN, see src/lib/embed.ts) may show ZHF Hub inside a frame.
const driveOrigins = (process.env.DRIVE_ORIGIN ?? "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter((s) => /^https?:\/\/[^/]+$/.test(s));
const frameHeader = driveOrigins.length
  ? { key: "Content-Security-Policy", value: `frame-ancestors 'self' ${driveOrigins.join(" ")}` }
  : { key: "X-Frame-Options", value: "SAMEORIGIN" };

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  frameHeader,
  // camera is used by the check-in QR scanner; nothing else needs device access
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  // Docker / Azure builds set NEXT_STANDALONE=1 for a self-contained server bundle
  output: process.env.NEXT_STANDALONE ? "standalone" : undefined,
  // this folder is the app root (don't let a lockfile higher up the disk confuse tracing)
  outputFileTracingRoot: path.resolve(__dirname),
  serverExternalPackages: ["@prisma/client", "bcryptjs", "qrcode"],
  images: { unoptimized: true },
  poweredByHeader: false,
  experimental: {
    serverActions: { bodySizeLimit: "8mb" },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/statement/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
