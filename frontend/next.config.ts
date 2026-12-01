import type { NextConfig } from "next";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Dev-server origin allow-list so browser requests from other local origins
  // (and the API host) are not blocked.
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "localhost:8080",
    "127.0.0.1:8080",
    "localhost:3000",
    "127.0.0.1:3000",
  ],
  // Proxy /api/v1/* to the Go backend so browser-side mutations do not need CORS.
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${API_BASE_URL}/:path*`,
      },
    ];
  },
};

export default nextConfig;
