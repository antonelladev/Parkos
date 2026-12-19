# HANDOFF — último traspaso

_2026-12-19 07:00 UTC (03:00 La Paz) · De: Claude (sesión cloud) · Para: la propietaria / cualquier agente_

## Resumen
Fase 0 lista para revisión. Todo vive en `/mnt/project-files/parkos-repo/` (carpeta persistente del proyecto Claude) con commits locales en `main`. No hay remoto en GitHub, ni código, ni despliegues, ni gastos. Codex verificado con una prueba de solo lectura; aún no implementó nada.

## Qué leer
1. `docs/discovery/DISCOVERY.md` §0 (resumen) y §12 (decisiones D1–D8).
2. `docs/STATUS.md` (candidatos de nombre y bloqueos).

## Hallazgos que cambian el plan original
- Nombre: la propietaria decidió **Parkos** pese al conflicto con parkos.com (riesgo aceptado; revisar SENAPI antes del lanzamiento).
- Stack: TypeScript de punta a punta (ADR-0002 aceptado).
- Recomendación de TypeScript de punta a punta (ADR-0002) por el requisito de operación offline: el motor de tarifas debe correr igual en la consola sin conexión y en el servidor.
- MVP recortado a "Essential vivo" (consola offline, tarifas, caja, mapa + editor v1 + simulador); el simulador sube de Fase 6 a Fase 3.
- Pagos: QR interoperable y OpenBCB como foco; proveedor simulado rotulado hasta tener credenciales.

## Procesos dependientes de la Mac
Ninguno. No se abrió Remote Control ni se accedió a carpetas.

## Cómo retomar (en orden)
1. ✅ Repo `antonelladev/parkos` creado; documentos de Fase 0 en la rama `docs/phase-0` con PR hacia `main`.
2. ✅ Codex verificado en la Mac (ver STATUS). Para despachar: sesión Remote Control en la Mac → `codex exec` (o el MCP `codex` del puente) dentro de `~/Documents/Claude Antonella Dev/parkos`, `--sandbox workspace-write` solo para tareas aprobadas.
3. Con D1/D7 decididas: prototipos de landing, consola y mapa.
4. Con D2/D3 decididas: PRD, DATA_MODEL, SECURITY (threat model), TEST_PLAN; luego despachar P1-01.
