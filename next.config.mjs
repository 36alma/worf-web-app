import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import createNextIntlPlugin from 'next-intl/plugin';
import withSerwistInit from '@serwist/next';

const withNextIntl = createNextIntlPlugin('./i18n/request.ts');
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Git revision for versioning the precached offline page.
// Falls back to a random UUID if git is unavailable.
const revision =
  spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf-8' })
    .stdout?.trim() || crypto.randomUUID();

const withSerwist = withSerwistInit({
  swSrc: 'app/sw.ts',
  swDest: 'public/sw.js',
  additionalPrecacheEntries: [{ url: '/~offline', revision }],
  disable: process.env.NODE_ENV === 'development',
  reloadOnOnline: true,
  cacheOnNavigation: true,
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // No other site may put the app in a frame (clickjacking), and no response may be read as another type.
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        {key: 'X-Frame-Options', value: 'SAMEORIGIN'},
        {key: 'X-Content-Type-Options', value: 'nosniff'}
      ]
    }
  ],
  turbopack: {
    root: __dirname,
  },
};

export default withSerwist(withNextIntl(nextConfig));
