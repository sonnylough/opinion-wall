/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: `next build` writes a plain static site to `out/`,
  // which Cloudflare Pages serves directly (no server, no Node runtime).
  output: "export",
  trailingSlash: true,
  // 380 leader pages on a slow builder can exceed the default 60s
  // per-page static-generation budget; 300s keeps the export alive.
  // (Cloudflare's own builders are much faster; this only raises the cap.)
  staticPageGenerationTimeout: 300,
  images: {
    // No next/image optimizer on Pages static hosting; plain <img> only.
    unoptimized: true,
  },
};

module.exports = nextConfig;
