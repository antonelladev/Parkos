# HANDOFF — Fase 2, lote 3

2026-12-20. Contrato: `docs/codex/tasks/P2-L3.md`. PR #13. El traspaso del lote 2 está en el historial de git.

## Qué hay

Migración `20261222000000_map.sql`: `facilities.is_demo` (solo al crear), posición y giro de plazas (`pos_x`, `pos_y`, `rotation`, una plaza por celda), borrado de plazas sin historial, `parking_sessions.is_simulated` (solo en instalaciones demo, placa `SIM-####`, sin pagos), permiso `dashboard.read` (owner, admin, auditor) y `app.dashboard_cash`. API en `apps/api/src/map.ts` y `parking.ts` (rutas `map`, `dashboard`, `spaces/:id/layout`, `DELETE spaces/:id`, `simulation/step`). Web en `apps/web/app/live.tsx`: mapa con refresco cada 2 s, editor dentro de Plazas, simulador rotulado y panel con refresco cada 10 s.

## Verificación

| Comprobación                                         | Dónde | Resultado                                                                            |
| ---------------------------------------------------- | ----- | ------------------------------------------------------------------------------------ |
| format, lint, typecheck, build, test:boundaries      | Mac   | Correctos (segunda corrida; la primera chocó por correr dos comprobaciones a la vez) |
| test (unitarias)                                     | Mac   | 54/54                                                                                |
| test:integration                                     | Mac   | 11/11, con los casos nuevos dentro de las pruebas existentes                         |
| Migración con `supabase migration up` y copia previa | Mac   | Aplicada; 2 instalaciones, 1 plaza, 3 sesiones y 1 pago intactos                     |
| E2E (recorrido demo nuevo)                           | CI    | Pendiente en el PR                                                                   |

Revisión de Claude: migración aditiva, aislamiento por organización e instalación en todas las rutas nuevas, el mapa no expone placas, lo simulado no entra en caja ni en ingresos reales. Sin cambios de Claude en el código.

## Para quien siga

- **Nunca** `db:reset` en la Mac. Copia previa en `/tmp/parkos-backup-l3.dump` (se pierde al reiniciar).
- Parkos en la Mac debe reiniciarse (web y API) para cargar las rutas nuevas; requiere permiso de la propietaria.

## Riesgos abiertos

- En el panel, "QR" suma pagos del proveedor simulado; está rotulado así. Al conectar un proveedor real, separar real y simulado.
- La simulación automática elige pasos al azar; si no hay candidata muestra un aviso de 409 en vez de saltar el paso.
- Sin tiempo real: el mapa consulta cada 2 s mientras la pestaña está visible.
