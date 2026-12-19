# STATUS — PARKOS

_Última actualización: 2026-12-19 07:00 UTC (03:00 La Paz) · por Claude_

## Fase actual
**Fase 1 aprobada — Fundamentos.** Primera tarea despachada a Codex: P1-01 (monorepo base, `docs/codex/tasks/P1-01.md`). P1-09/P1-10 esperan la dirección visual (D7). Sin despliegues ni gastos.

## Dónde vive el trabajo
| Qué | Dónde | Estado |
|---|---|---|
| Borrador del repositorio | Carpeta del proyecto Claude: `/mnt/project-files/parkos-repo/` (persistente, no depende de la Mac) | En curso |
| Repositorio GitHub `antonelladev/parkos` | https://github.com/antonelladev/parkos | Creado; documentos de Fase 0 en PR |
| Mac de la propietaria | Solo se consultó información del dispositivo (lectura). Ningún proceso corre ahí | Seguro para apagar |

## Completado
- PROJECT_CONTEXT.md copiado a la raíz del borrador.
- CLAUDE.md y AGENTS.md creados.
- Verificación de Codex Dispatch (ver resultado abajo).
- Investigación inicial: pagos en Bolivia (QR interoperable, OpenBCB, dLocal, EBANX/PagosNet, Libélula), facturación SIN/SFV, estado de la ley de datos personales, competidores, conflicto de nombre "Parkos", costos de Supabase.

## Resultado de la verificación de Codex (2026-12-19, en la Mac, verificado)
- `codex-cli 0.179.0` en `~/.npm-global/bin/codex`; sesión iniciada con la cuenta de ChatGPT (consume la cuota del plan, no API key).
- MCP en Claude Code de la Mac: `codex` vía `~/.claude/mcp/codex-bridge.mjs` — conectado. (`codex mcp-server` ya no existe desde la versión 0.154; el puente lo reemplaza.)
- Prueba: `codex exec --sandbox read-only` sobre este repo (rama `docs/phase-0`) → exit 0, respuesta correcta, `git status` limpio.
- Clon de trabajo en la Mac: `~/Documents/Claude Antonella Dev/parkos`.
- **Ruta de despacho:** Claude abre una sesión Remote Control en la Mac (requiere el permiso de la propietaria en la app) y ejecuta Codex ahí. La sesión cloud de Claude no tiene acceso directo al MCP de Codex.
- Nota: Codex envía a OpenAI los archivos que lee. No poner secretos ni datos personales reales en el repo.

## Completado en esta sesión (además de lo anterior)
- `docs/discovery/DISCOVERY.md`: verificación de herramientas, competidores, pagos/facturación/datos en Bolivia, auditoría crítica (12 requisitos faltantes), matriz de 20 riesgos, alcance MVP y versiones, arquitectura, modelo comercial, costos, dirección visual, criterios de aceptación y 8 decisiones.
- ADRs propuestos 0001–0004 (monolito modular, stack, modelo de dominio, hosting).
- `docs/codex/TASK_TEMPLATE.md` y `docs/codex/PHASE1_PLAN.md` (10 paquetes, **no despachar** hasta aprobar D2/D3/D5).
- README y .gitignore. Commits locales `db267a4` y `1b5d45f` en `main` del borrador (sin remoto).

## Pospuesto a propósito
- Prototipos visuales de 3 pantallas: esperan el nombre (D1) y el concepto visual (D7) para no rehacer trabajo.
- `docs/PRD.md`, `DATA_MODEL.md`, `SECURITY.md` (threat model), `TEST_PLAN.md`: se redactan tras aprobar el alcance (D3).

## Decisiones tomadas
- D1 Nombre: **Parkos** (decisión de la propietaria, riesgo de marca aceptado).
- D2 Stack: **TypeScript de punta a punta** (ADR-0002 aceptado, 2026-12-19 15:46 UTC).
- D3 Alcance del MVP: **"Essential vivo"** — operación diaria + mapa en vivo, editor v1 y simulador (DISCOVERY §6). Decidido 2026-12-19 15:58 UTC.
- D5 Repo: **antonelladev/parkos** creado por la propietaria (privado).

## Bloqueos que requieren a la propietaria (para las 9:00 La Paz)
3. Decisiones pendientes: D4 hosting, D7 dirección visual, D8 entrevistas.

## Nombre del producto
**Decidido por la propietaria (2026-12-19): Parkos.** Riesgo conocido y aceptado: parkos.com es una marca activa de reservas de estacionamiento en aeropuertos (Europa/Australia). Mitigación pendiente: revisar disponibilidad en SENAPI (Bolivia) y dominio antes de lanzar comercialmente; el producto se presenta como "Parkos" con identidad visual propia.

## Pruebas ejecutadas
Ninguna (no existe código).

## Siguiente tarea concreta
Esperar decisiones D1–D8 de la propietaria. Luego: subir el borrador al repo, verificar Codex en la Mac, prototipar 3 pantallas y redactar PRD + modelo de datos + threat model.
