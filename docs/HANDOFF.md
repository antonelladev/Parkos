# HANDOFF — Fase 2, lote 1

2026-12-19. Contrato: `docs/codex/tasks/P2-L1.md`. El traspaso de Fase 1 está en el historial de git.

## Qué hay

Plazas, tarifas versionadas y sesiones de entrada y salida, con sus pantallas Consola, Plazas y Tarifas. Código en `apps/api/src/parking.ts`, `apps/web/app/parking.tsx`, `packages/domain` (`calculateFee`) y la migración `20261220000000_parking.sql`.

La salida congela un importe **calculado**. No existe todavía registro de cobro. El lote 2 debe añadir el pago como estado separado, sin modificar sesiones cerradas.

## Verificación en la Mac (Node 24.18, el proyecto fija Node 26)

| Comprobación                                                | Resultado                                                                             |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| format:check, lint, typecheck, test, build, test:boundaries | Correctos                                                                             |
| Migración sobre la base con datos, con copia previa         | Aplicada, datos conservados y permisos asignados a los roles existentes               |
| test:integration                                            | 6 de DB, 4 del worker y 1 de API, correctas                                           |
| E2E                                                         | No ejecutado en la Mac: los puertos 3000 y 3001 los usa la propietaria. Lo ejecuta CI |

## Para quien siga

- **Nunca** `db:reset` en la Mac: la base contiene datos de la propietaria. Usar `supabase migration up`.
- `test:boundaries` crea un archivo de sondeo dentro de `packages/domain`: no ejecutarlo a la vez que `build`.
- La Mac no tiene `gh`. pnpm se carga con `. .corepack/env.sh`.
- Un lote por hilo, una corrida completa de pruebas por lote.

## Riesgos abiertos

Los de `docs/STATUS.md`. Un miembro con acceso SQL directo y permiso para operar podría cerrar una sesión con un importe distinto del calculado: mantener el API como única vía de escritura. La consola muestra hasta 100 vehículos y se busca el resto por placa.
