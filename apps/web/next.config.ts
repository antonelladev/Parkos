import type { NextConfig } from 'next';

export default {
  devIndicators: false,
  agentRules: false,
  experimental:
    process.env.NODE_ENV === 'development' ? { agentUpgrade: false } : {},
  transpilePackages: ['@parkos/ui'],
} satisfies NextConfig;
