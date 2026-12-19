# AGENTS.md — Instrucciones operativas para Codex y otros agentes

Lee primero: `docs/STATUS.md`, `docs/HANDOFF.md` y el paquete de tarea que recibiste. `PROJECT_CONTEXT.md` contiene la visión y las invariantes del dominio; consúltalo cuando la tarea toque reglas de negocio.

## Tu rol
Eres el implementador principal: código, migraciones, pruebas, correcciones, refactorización y documentación técnica del código. Claude actúa como arquitecto y revisor independiente; sus paquetes de tarea son el contrato. Si un paquete es ambiguo o contradice este archivo, **detente y pregunta** (comentario en el issue/PR) en lugar de suponer.

## Estado del stack
Stack **aprobado**: TypeScript de punta a punta (ADR-0002, Aceptada). Seguimos en Fase 0: no crees estructura de aplicación, dependencias ni migraciones hasta que `docs/STATUS.md` indique "Fase 1 aprobada" (falta aprobar el alcance del MVP, D3). Solo ejecuta paquetes de tarea que Claude te envíe explícitamente.

## Reglas de trabajo
- Una tarea = una rama `codex/<issue>-<slug>` = un PR. No trabajes en `main`.
- Commits pequeños y descriptivos (Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`).
- Solo modifica los archivos que el paquete declara. Si necesitas tocar otros, explícalo en el PR.
- Toda funcionalidad lleva pruebas que la ejercitan de verdad. Prohibido: botones decorativos, datos ficticios sin etiqueta, pruebas que siempre pasan, `skip` para lograr verde.
- Nunca subas secretos. Variables en `.env.example` con valores ficticios.
- Pagos y dispositivos sin credenciales reales → proveedor/simulador explícitamente marcado `simulated`.

## Invariantes de dominio que el código debe respetar
- Sesión, reserva, asignación, ocupación física, identidad del vehículo, estado operativo del espacio, pago y autorización de acceso son **estados separados** con máquinas de estado explícitas.
- Toda tabla de negocio tiene `organization_id`; toda consulta se filtra por tenant en backend y además RLS como defensa en profundidad. Cada endpoint nuevo incluye una prueba negativa de acceso cruzado.
- Dinero: enteros en unidad mínima (centavos) + código ISO de moneda. Nunca `float`.
- Tiempo: `timestamptz` en UTC; zona horaria por instalación para cálculo tarifario.
- Eventos externos (webhooks, dispositivos): id único, deduplicación, tolerancia a desorden, transiciones válidas.
- Un pago se confirma solo por verificación servidor-a-servidor/webhook autenticado, nunca por redirección del navegador.

## Antes de abrir el PR
1. Ejecuta lint, typecheck y pruebas; pega en el PR los comandos y el resultado real.
2. Actualiza `docs/HANDOFF.md` con: qué cambió, evidencia, comandos, riesgos y pendientes.
3. Marca en el PR qué está implementado, probado, simulado o pendiente.
