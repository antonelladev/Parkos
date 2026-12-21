import type { NextConfig } from 'next';

export default {
  devIndicators: false,
  agentRules: false,
  experimental: {
    // El QR de cobro admite 1 MB, que crece un tercio en base64.
    serverActions: { bodySizeLimit: '2mb' },
    ...(process.env.NODE_ENV === 'development' ? { agentUpgrade: false } : {}),
  },
  // La app móvil usa el API por la misma dirección pública que la web.
  // Se fija al compilar; en la demo el API escucha en 127.0.0.1:3001.
  rewrites: async () => [
    {
      source: '/v1/:path*',
      destination:
        (process.env.PARKOS_API_URL ?? 'http://127.0.0.1:3001') + '/v1/:path*',
    },
  ],
  transpilePackages: ['@parkos/ui'],
} satisfies NextConfig;
