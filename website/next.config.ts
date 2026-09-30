import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The extension's own lockfile lives one level up; this app is its own root.
  turbopack: { root: __dirname },
};

export default nextConfig;
