import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The browser may open the local preview through 127.0.0.1 instead of localhost.
  // Next 16 blocks that dev HMR origin unless it is explicitly allowed.
  allowedDevOrigins: ["127.0.0.1"],
  // One prerender worker for the 2-core / 2GB target.
  experimental: { cpus: 1 },
  serverExternalPackages: ["better-sqlite3"],
  images: {
    unoptimized: true,
  },
  compress: true,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/assets/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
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
