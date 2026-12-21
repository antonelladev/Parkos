import type { NextConfig } from 'next';

export default {
  devIndicators: false,
  agentRules: false,
  experimental: {
    // El QR de cobro admite 1 MB, que crece un tercio en base64.
    serverActions: { bodySizeLimit: '2mb' },
    ...(process.env.NODE_ENV === 'development' ? { agentUpgrade: false } : {}),
  },
  transpilePackages: ['@parkos/ui'],
} satisfies NextConfig;
