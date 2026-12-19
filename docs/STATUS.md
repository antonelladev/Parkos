# STATUS — Parkos

_Última actualización: 2026-12-19 17:55 UTC (13:55 La Paz) · por Claude_

## Fase actual

**Fase 1 — Fundamentos (casi cerrada).** Fusionadas P1-01 (#2), P1-02 (#3), P1-03 (#4) y P1-09 (#5). Con CI verde y pendientes de fusión por la propietaria: P1-04 (#6) y P1-10 (#7, depende del #6). Desde P1-10 la propietaria puede crear cuenta, organización e instalaciones en local. Sin despliegues ni gastos.

## Dónde vive el trabajo

| Qué                            | Dónde                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Repositorio (fuente de verdad) | https://github.com/antonelladev/parkos — rama `main`                                                                   |
| Clon de trabajo de Codex       | Mac de la propietaria: `~/Documents/Claude Antonella Dev/parkos` (pnpm vía Corepack en `.corepack/`, ignorado por git) |
| Prototipo visual (D7)          | Artefacto "Parkos — dirección visual": landing con video, consola del operador, mapa en vivo                           |
| Video de portada optimizado    | Archivos del proyecto `parkos-media/` (WebM 0,4 MB, MP4 0,76 MB, póster)                                               |

## Decisiones tomadas

- D1 Nombre: **Parkos** (riesgo de marca con parkos.com aceptado; revisar SENAPI y dominio antes del lanzamiento comercial).
- D2 Stack: **TypeScript de punta a punta** (ADR-0002, Aceptada).
- D3 Alcance del MVP: **"Essential vivo"** — operación diaria + mapa en vivo, editor v1 y simulador (DISCOVERY §6).
- D5 Repo: `antonelladev/parkos` (privado).
- pnpm se usa solo dentro del proyecto vía Corepack (sin instalación global en la Mac).
- Docker Desktop y descarga de imágenes de Supabase en la Mac: aprobado (2026-12-19). ~5 GB de imágenes.

## Decisiones pendientes (propietaria)

- D4 Hosting de la demo · D8 Entrevistas con operadores.

## Notas de decisiones recientes

- D7 Dirección visual: **aprobada** el 2026-12-19 ("me gusta. continúa"). Video de portada optimizado en los archivos del proyecto (`parkos-media/`). Pendiente menor: el video muestra el emblema de Mercedes; pedir una versión sin marcas antes de usarlo en producción.

## Completado

| Tarea                                                                    | PR           | Verificación                                                                                                                           |
| ------------------------------------------------------------------------ | ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Fase 0: contexto, CLAUDE/AGENTS, DISCOVERY, ADR 0001–0004, plan          | #1           | Revisión documental                                                                                                                    |
| P1-01 Monorepo base                                                      | #2           | Local Node 24.18                                                                                                                       |
| P1-02 CI GitHub Actions                                                  | #3           | CI verde Node 26.15.1                                                                                                                  |
| P1-03 Base de datos, organizaciones, roles, RLS forzado                  | #4           | db:reset + integración 3/3 en la Mac; CI `integration` verde. Revisión: catálogo de permisos movido a la migración                     |
| P1-09 Tokens y 9 componentes, temas oscuro/claro                         | #5           | test 4, axe sin violaciones, check:contrast 45+45 pares; CI verde                                                                      |
| P1-04 Autenticación JWT (ES256/JWKS) y autorización con RLS por petición | #6 (abierto) | test 11, integración 5/5, 24 curl, 60 peticiones intercaladas; CI verde                                                                |
| P1-10 Web: registro, login, organización, instalaciones                  | #7 (abierto) | test 32, E2E Playwright 3× verde en la Mac; CI verde (job `integration` fijado a ubuntu-24.04 porque Playwright 1.60 no soporta 26.04) |

## Riesgos y pendientes de seguridad (antes de publicar)

- Sin límite de peticiones en el API. Tokens válidos hasta su vencimiento tras cerrar sesión.
- CSP estricta en la web (cookies de sesión legibles por JS por diseño de `@supabase/ssr`).
- Contraseña de `parkos_api` en producción se provisiona aparte.
- Supabase local escucha en la red local con claves de desarrollo: solo datos de prueba.
- Sin transferencia de propiedad de organización ni flujo de baja de cuenta (`memberships.user_id` sin `on delete`).
- "No encontrado" de la web responde 200. Sin recuperación de contraseña.

## Deuda técnica conocida

- `packages/config` en TS 6.0.3 por typescript-eslint (<6.1.0); raíz en TS 7.1.2.
- La Mac usa Node 24.18; el proyecto fija Node 26 (validado solo en CI).
- Pares de contraste listados a mano en `packages/ui/contrast.mjs`.
- Mac: restos de PostgreSQL 18 en `/Library/PostgreSQL/18/data` (no tocar).

## Codex

- `codex-cli 0.179.0` en la Mac con la cuenta de ChatGPT. Despacho: sesión Remote Control en la Mac ejecuta `codex exec`; Codex no ejecuta Docker ni escribe en `.git`; la sesión de la Mac verifica, hace commit y push; Claude revisa, corrige lo trivial y abre el PR.
- Codex envía a OpenAI los archivos que lee: nada de secretos ni datos reales en el repo.

## Siguiente tarea concreta

1. Propietaria: fusionar #6 y luego #7.
2. Claude: P1-05 (pruebas automáticas de aislamiento por ruta), P1-06 (Idempotency-Key + auditoría) y P1-07 (outbox), luego especificar Fase 2 (tarifas, plazas, entradas/salidas, caja, consola offline).
