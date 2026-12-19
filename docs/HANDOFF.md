# HANDOFF — P1-02

_2026-12-19 · Codex para Claude · codex/P1-02-ci → main_

## Cambios

El [workflow](../.github/workflows/ci.yml) verifica PR y push a main con lectura, cancelación por PR y acciones fijadas por SHA. Usa Node 26.15.1, Corepack 0.37.0 y pnpm 12.30.1. Restaura el store tras habilitar Corepack. Ver [Desarrollo](../README.md#desarrollo).

Turbo 2.11.17 compila dependencias antes de typecheck y test. La API limpia dist y excluye pruebas solo al emitir JS. Prettier 3.10.3 formateó los Markdown.

## Evidencia local

Copia limpia con Node 24.18.0 y cachés temporales. Todos salieron con código 0.

| Comando                        | Salida                                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ |
| pnpm install --frozen-lockfile | Lockfile is up to date, resolution step is skipped. Done in 40.8s using pnpm v12.30.1                  |
| pnpm format:check              | All matched files use Prettier code style!                                                             |
| pnpm lint                      | 7 successful, 7 total (3.676s)                                                                         |
| pnpm typecheck                 | 6 successful, 6 total (1.375s)                                                                         |
| pnpm test                      | 2 successful, 2 total (2.818s)                                                                         |
| pnpm build                     | 6 successful, 6 total (2.057s)                                                                         |
| pnpm test:boundaries           | ESLint interno salió con 1 y dos errores no-restricted-imports en boundary-probe.ts, como se esperaba. |

apps/api/dist contiene solo index.js y server.js.

## Pendientes para el PR

La raíz usa TypeScript 7.1.2. Config conserva 6.0.3 porque typescript-eslint 8.76.0 declara el peer `>=4.8.4 <6.1.0`. Incluir este dato y la evidencia en el PR tras los commits y push del operador. Falta enlazar Actions, verificar Node 26.15.1 y comprobar la duración inferior a 10 minutos.
