import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // @f-ck/sitekit ships TypeScript source
  transpilePackages: ['@f-ck/sitekit'],
  images: { unoptimized: true },
  // this folder is the whole app, also inside the gateway's repository (templates/club-site)
  turbopack: { root: path.dirname(fileURLToPath(import.meta.url)) },
  outputFileTracingRoot: path.dirname(fileURLToPath(import.meta.url)),
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'DENY' },
      ],
    }];
  },
};

export default nextConfig;
