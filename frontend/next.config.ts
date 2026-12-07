import path from "node:path";
import type { NextConfig } from "next";

// Dia chi backend. Trinh duyet goi /api cua frontend, Next chuyen tiep sang day,
// nen dien thoai trong mang LAN chi can biet dia chi frontend.
const BACKEND_URL = (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // next dev chi cho localhost: mo them cho dien thoai trong mang LAN goi vao bang IP
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  // khong tu tao AGENTS.md khi chay next dev / next build
  agentRules: false,
  experimental: { agentUpgrade: false, agentFeedback: false },
  // tat nen gzip de luong SSE (/api/stream) di qua proxy khong bi giu lai
  compress: false,
  // khong lo phien ban Next qua header X-Powered-By
  poweredByHeader: false,
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // chan nhung trang vao iframe cua trang khac (clickjacking tren man hinh admin)
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=()" },
          // CSP toi thieu, chi nhung chi thi khong lam hong script / style cua Next; chua han che script-src
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
        ],
      },
    ];
  },
  turbopack: {
    // frontend la goc rieng, khong lay package-lock.json o thu muc cha
    root: path.join(__dirname),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
