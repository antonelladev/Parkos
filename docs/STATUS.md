# STATUS — Parkos

_Última actualización: 2026-12-19 16:45 UTC (12:45 La Paz) · por Claude_

## Fase actual

**Fase 1 — Fundamentos (en curso).** P1-01 (PR #2) y P1-02 (PR #3, CI verde con Node 26 en 31 s) fusionadas. Siguiente: P1-03 (base de datos y RLS). Dirección visual (D7) aprobada. Sin despliegues ni gastos.

## Dónde vive el trabajo

| Qué                            | Dónde                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Repositorio (fuente de verdad) | https://github.com/antonelladev/parkos — rama `main`                                                                   |
| Clon de trabajo de Codex       | Mac de la propietaria: `~/Documents/Claude Antonella Dev/parkos` (pnpm vía Corepack en `.corepack/`, ignorado por git) |
| Prototipo visual (D7)          | Artefacto "Parkos — dirección visual": landing, consola del operador, mapa en vivo                                     |
| Borrador antiguo               | `/mnt/project-files/parkos-repo/` (obsoleto; usar GitHub)                                                              |

## Decisiones tomadas

- D1 Nombre: **Parkos** (riesgo de marca con parkos.com aceptado; revisar SENAPI y dominio antes del lanzamiento comercial).
- D2 Stack: **TypeScript de punta a punta** (ADR-0002, Aceptada).
- D3 Alcance del MVP: **"Essential vivo"** — operación diaria + mapa en vivo, editor v1 y simulador (DISCOVERY §6).
- D5 Repo: `antonelladev/parkos` (privado).
- pnpm se usa solo dentro del proyecto vía Corepack (sin instalación global en la Mac).

## Decisiones pendientes (propietaria)

- D4 Hosting de la demo · D8 Entrevistas con operadores.
- D7 Dirección visual: **aprobada** el 2026-12-19 ("me gusta. continúa"). Video de portada optimizado en los archivos del proyecto (`parkos-media/`). Pendiente menor: el video muestra el emblema de Mercedes; pedir una versión sin marcas antes de usarlo en producción.

## Completado

| Tarea                                                                           | PR  | Verificación                                                                                                  |
| ------------------------------------------------------------------------------- | --- | ------------------------------------------------------------------------------------------------------------- |
| Fase 0: contexto, CLAUDE/AGENTS, DISCOVERY, ADR 0001–0004, plan de Codex        | #1  | Revisión documental                                                                                           |
| P1-02 CI GitHub Actions + deuda de P1-01                                        | #3  | CI verde (Node 26.15.1) y local (Node 24.18)                                                                  |
| P1-01 Monorepo base (Next.js 16.5, Fastify 5.12, Turborepo, pnpm 12.30, TS 7.1) | #2  | Local, Node 24.18: install, lint 7/7, typecheck 6/6, test 2/2, build 6/6, `test:boundaries` OK, `/health` 200 |

## Codex

- `codex-cli 0.179.0` en la Mac, sesión con ChatGPT (cuota del plan). MCP `codex` vía `~/.claude/mcp/codex-bridge.mjs` conectado.
- Despacho: Claude abre Remote Control en la Mac (permiso de la propietaria) y ejecuta `codex exec` en el clon. Codex no puede escribir en `.git`: la sesión de la Mac hace los commits y el push; Claude abre el PR y revisa.
- Codex envía a OpenAI los archivos que lee: nada de secretos ni datos personales reales en el repo.

## Deuda técnica conocida (para P1-02)

1. `.nvmrc` = Node 26.15.1 pero solo se verificó con 24.18.0; falta `engines`.
2. `packages/config` usa TypeScript 6.0.3 por typescript-eslint; la raíz usa 7.1.2.
3. `typecheck`/`test` de Turbo sin `dependsOn: ["^build"]`.
4. `apps/api` compila `*.test.ts` a `dist/`.
5. `prettier --check .` falla en 13 Markdown.

## Pruebas ejecutadas

Ver tabla "Completado". No hay CI todavía.

## Siguiente tarea concreta

P1-03 — base de datos local, organizaciones y RLS (`docs/codex/tasks/P1-03.md`): en curso en la Mac (Docker y descarga de Supabase aprobados el 2026-12-19). Después: P1-09 (`docs/codex/tasks/P1-09.md`, tokens y componentes), luego P1-04.
