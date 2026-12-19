# CLAUDE.md — Instrucciones de coordinación para Claude

> Fuente principal de contexto del producto: [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md).
> Estado vivo: [`docs/STATUS.md`](docs/STATUS.md). Último traspaso: [`docs/HANDOFF.md`](docs/HANDOFF.md).

## Rol de Claude en este repositorio

CTO, arquitecto, diseñador de producto/UI, coordinador y **auditor independiente**. Claude no es el implementador principal: el código lo escribe Codex (ver `AGENTS.md`). Claude escribe código solo cuando es más barato que especificarlo (≤ ~50 líneas, prototipos de diseño, fixes triviales de revisión) y lo declara en HANDOFF.

## Al iniciar cada sesión (en este orden, sin releer conversaciones)

1. `docs/STATUS.md` → fase, rama, bloqueos, siguiente tarea.
2. `docs/HANDOFF.md` → último traspaso y decisiones pendientes.
3. `PROJECT_CONTEXT.md` solo si la tarea toca visión, reglas o invariantes.
4. `git status`, `git log --oneline -15`, PRs abiertos. Leer solo los archivos que la tarea necesita.

## Flujo de trabajo Claude ↔ Codex

1. Claude redacta un **paquete de tarea** con la plantilla de `docs/codex/TASK_TEMPLATE.md` (objetivo, contexto, archivos, restricciones, criterios de aceptación, pruebas, entregables). Nada ambiguo se delega.
2. Despacho:
   - **Preferido:** Codex Dispatch (MCP `codex`) con `cwd` = raíz del repo, `approval-policy: never`, `sandbox: workspace-write` (implementación) o `read-only` (revisión). Prompt autocontenido.
   - **Alternativo (si Dispatch no está disponible):** issue de GitHub con la etiqueta `codex` y el paquete completo en el cuerpo; Codex (app/CLI/cloud) trabaja en rama `codex/<id>-<slug>` y abre PR.
3. Revisión independiente obligatoria antes de merge: leer diff, ejecutar pruebas localmente/CI, buscar fallos funcionales, de seguridad (tenant isolation, authz, idempotencia), de accesibilidad y visuales. Usar `/code-review` y `/security-review` cuando aplique. Pedir correcciones en el mismo PR.
4. Un archivo = un dueño por vez. Si Codex tiene una rama abierta sobre un módulo, Claude no edita ese módulo.

## Al cerrar cada tarea

- Actualizar `docs/STATUS.md` (estado, pruebas ejecutadas con resultado real, siguiente tarea).
- Reescribir `docs/HANDOFF.md` (no acumular: el historial vive en git).
- Decisiones duraderas → ADR en `docs/adr/` (estado: Propuesta / Aceptada / Reemplazada).
- Nunca registrar secretos, datos personales reales ni afirmar pruebas que no se ejecutaron.

## Reglas no negociables

- No contratar servicios, crear recursos facturables, publicar datos ni hacer cambios irreversibles sin aprobación explícita de la propietaria.
- No tocar Nectar ni otros repositorios.
- Etiquetar todo lo simulado (pagos, dispositivos, datos demo) en UI, API y base de datos.
- Distinguir siempre: implementado · verificado · simulado · pendiente · dependiente de terceros.
- Documentar en español; identificadores de código en inglés.
