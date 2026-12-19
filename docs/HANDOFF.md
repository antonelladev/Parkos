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

Anterior: P1-03 (base de datos y RLS) fusionada en el PR #4; su traspaso está en el historial de git.
