import type { NextConfig } from "next";

const extraCdnHost = process.env.NEXT_PUBLIC_CDN_HOSTNAME;
const backendUrl = process.env.INTERNAL_API_URL || "http://localhost:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cdn.example.com" },
      ...(extraCdnHost ? [{ protocol: "https" as const, hostname: extraCdnHost }] : []),
    ],
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
