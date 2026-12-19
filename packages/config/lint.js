import tseslint from 'typescript-eslint';

const noApps = {
  regex: '(^|/)apps(/|$)|^@parkos/(api|web)(/|$)',
  message: 'Los paquetes no pueden importar aplicaciones.',
};

function domainRules(test = false) {
  const allowed = ['@parkos/contracts', ...(test ? ['vitest'] : [])];
  return {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          noApps,
          {
            regex: '^(?!(?:' + allowed.join('|') + ')$|\\./(?!.*\\.\\./))',
            message: 'Domain solo admite módulos locales y contratos puros.',
          },
        ],
      },
    ],
  };
}

export default [
  {
    ignores: [
      '**/.corepack/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/dist/**',
      '**/coverage/**',
      '**/next-env.d.ts',
    ],
  },
  ...tseslint.configs.recommended,
  {
    files: ['packages/**/*.{js,mjs,ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [noApps] }] },
  },
  { files: ['packages/domain/**/*.{ts,tsx,js,mjs}'], rules: domainRules() },
  { files: ['packages/domain/src/**/*.test.ts'], rules: domainRules(true) },
];
