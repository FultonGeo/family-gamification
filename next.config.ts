import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: [
    "@google-cloud/storage",
    "@aws-sdk/client-s3",
    "@azure/storage-blob",
  ],
  images: {
    unoptimized: true,
  },
  eslint: {
    // Keep CI/build clean while still running lint explicitly during verification
    ignoreDuringBuilds: false,
  },
};

export default nextConfig;
