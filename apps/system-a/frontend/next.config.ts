import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Placeholder photography on the About page. It is loaded unoptimized, straight from the browser.
    remotePatterns: [
      { protocol: "https", hostname: "picsum.photos", pathname: "/seed/**" },
      { protocol: "https", hostname: "fastly.picsum.photos", pathname: "/**" },
    ],
  },
};

export default nextConfig;
