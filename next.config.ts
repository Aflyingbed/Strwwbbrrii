import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "scontent-*.cdninstagram.com",
      },
      {
        protocol: "https",
        hostname: "scontent.cdninstagram.com",
      },
      {
        protocol: "https",
        hostname: "instagram.*",
      },
    ],
    minimumCacheTTL: 60 * 60 * 24 * 7, // 1 week
    
  },
  // Add this if you want to use the new Image component features
  experimental: {
    optimizePackageImports: ["next/image"],
  },
};

export default nextConfig;
