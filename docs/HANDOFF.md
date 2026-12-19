# HANDOFF — P1-09

2026-12-19 · codex/P1-09-ui → main · evidencia local

## Implementación y simulación

Tokens, CSS generado, nueve componentes, fuentes locales, portada y catálogo con ambos temas. El catálogo etiqueta los datos simulados. Las acciones solo modifican estado local. Ver [sistema visual](DESIGN_SYSTEM.md).

Ejecutar `pnpm --filter @parkos/web dev` y abrir http://localhost:3000/design. HTTP 200, noindex y ambos data-theme comprobados. Next transpila directamente las fuentes de @parkos/ui mediante next.config.ts. No depende de dist. Se desactivó la generación automática de AGENTS.md de Next para respetar la lista cerrada. Turbopack dev falló solo dentro del sandbox de Codex. El operador comprobó fuera de él que `next dev` funciona y recarga los cambios de packages/ui, por lo que se conserva el comando estándar.

Tras la revisión visual, el operador cambió el estado inactivo de tachado a opacidad del 50 % y añadió contorno a Badge y Alert, que en el tema claro no se distinguían de la tarjeta.

## Evidencia local

| Comando              | Resultado                                                         |
| -------------------- | ----------------------------------------------------------------- |
| pnpm format:check    | All matched files use Prettier code style!                        |
| pnpm lint            | 7 successful, 7 total                                             |
| pnpm typecheck       | 7 successful, 7 total                                             |
| pnpm test            | 4 successful, 4 total. UI 2/2, dominio 1/1, API 1/1               |
| pnpm build           | 6 successful, 6 total. / y /design estáticas                      |
| pnpm test:boundaries | Salida 0. Dos errores no-restricted-imports esperados en la sonda |
| pnpm check:contrast  | dark 45 pares OK · light 45 pares OK                              |

CSS compilado verificado para bg-surface, text-muted, border-border-strong, rayado, primary-hover, foco de 2 px, alturas de 44 y 52 px y movimiento reducido. axe-core en jsdom no reportó violaciones en la muestra de estados. El contraste se calculó por separado sobre tokens. Se añadió el comando al flujo de CI.

## Riesgos y pendientes

Node local 24.18.0 con aviso de motor frente a 26.x declarado, pnpm 12.30.1. El operador repitió los siete comandos en una copia limpia y revisó capturas a 1440 y 390 px, sin desbordes, errores de consola ni recursos externos. El contraste se calcula sobre pares declarados a mano en contrast.mjs y hay que ampliarlos al añadir estilos. Los controles inactivos quedan fuera de ese cálculo, como permite WCAG. Pendientes verificación en Node 26 y Actions.

---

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
