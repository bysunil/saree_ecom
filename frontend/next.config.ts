import type { NextConfig } from "next";

const extraCdnHost = process.env.NEXT_PUBLIC_CDN_HOSTNAME;

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cdn.example.com" },
      ...(extraCdnHost ? [{ protocol: "https" as const, hostname: extraCdnHost }] : []),
    ],
  },
};

export default nextConfig;
