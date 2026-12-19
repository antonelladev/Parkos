# HANDOFF — último traspaso

_2026-12-19 · De Codex para Claude · P1-01 · `codex/P1-01-monorepo`_

## Resumen

Monorepo pnpm y Turborepo con configuración compartida de TypeScript estricto, ESLint y formato. Next.js con App Router y Tailwind sirve una página. Fastify expone GET /health. Domain incluye assertNever. Contracts, db y ui solo exportan módulos vacíos. Sin lógica de negocio, simulaciones ni despliegues.

## Qué leer

1. [Paquete P1-01](codex/tasks/P1-01.md).
2. [Desarrollo](../README.md#desarrollo) y `packages/config/lint.js`.

## Evidencia

| Comando | Resultado local |
| --- | --- |
| `pnpm install` | 213 paquetes desde cero en 2 min 56,2 s. Segunda ejecución sin cambios. |
| `pnpm lint` | 7 de 7 tareas correctas |
| `pnpm typecheck` | 6 de 6. Next genera los tipos antes de tsc incluso sin build previo. |
| `pnpm test` | 2 de 2. app.inject verifica 200 y JSON exacto `{"status":"ok"}`. assertNever lanza el error esperado. |
| `pnpm build` | 6 de 6. HTML generado para / contiene `<main>Parkos — en construcción</main>`. |

Última verificación con TURBO_FORCE=true. Vitest busca en src para evitar repetir pruebas desde dist.

`pnpm test:boundaries` creó temporalmente `packages/domain/src/boundary-probe.ts` con `import '../../../apps/api/src/index.js';`. El lint interno salió con 1 y dos errores no-restricted-imports en 1:1 por importar una aplicación y romper la restricción de dominio. El script salió con 0, eliminó la prueba temporal y el lint posterior pasó. La regla controla importaciones estáticas. Dominio admite rutas locales ./ y @parkos/contracts, además de vitest solo en pruebas.

## Versiones y riesgos

Node 26.15.1 LTS en .nvmrc. Verificación local con Node 24.18.0 y pnpm 12.30.1. Turbo 2.11.17, TypeScript 7.1.2, ESLint 10.17.0, typescript-eslint 8.76.0 con TypeScript 6.0.3 privado de config por su requisito de versión inferior a 6.1, Prettier 3.10.3 y Vitest 5.1.2. Next 16.5.3, React y React DOM 19.3.1, Tailwind y su plugin PostCSS 4.3.5, PostCSS 8.5.35 y Fastify 5.12.10.

## Procesos dependientes de la Mac

Ninguno en ejecución.

## Cómo retomar

1. Revisar la rama y abrir el PR hacia main. El sandbox impidió a Codex escribir en .git, por lo que Claude hizo los commits tras repetir instalación, lint, typecheck, test, build y test:boundaries en una copia limpia (todo correcto, Node 24.18.0).
2. P1-02 queda para CI, incluida la validación en Node 26.15.1.
