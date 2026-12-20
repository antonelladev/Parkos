# HANDOFF — Fase 2, lote 2

2026-12-20. Contrato: `docs/codex/tasks/P2-L2.md`. PR #11. El traspaso del lote 1 está en el historial de git.

## Qué hay

Turnos de caja (`cash_shifts`), pagos (`payments`) y eventos del proveedor (`provider_events`) en la migración `20261221000000_cash.sql`. API en `apps/api/src/cash.ts` y `provider.ts` (`SimulatedProvider` con webhook HMAC). Pantallas Caja y cobro en Consola en `apps/web/app/parking.tsx`. Las sesiones cerradas no se modifican: el pago es un estado aparte.

## Verificación

| Comprobación                                         | Dónde      | Resultado                                                                                   |
| ---------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------- |
| format, lint, typecheck, build, test:boundaries      | Mac        | Correctos                                                                                   |
| test (unitarias)                                     | Mac        | 48/48                                                                                       |
| test:integration                                     | Mac        | 11/11 en la segunda corrida (la primera falló por formato de fecha en el cierre; corregido) |
| Migración con `supabase migration up` y copia previa | Mac        | Aplicada, datos de la propietaria intactos                                                  |
| typecheck, lint, test tras el ajuste de Claude       | Contenedor | Correctos                                                                                   |
| E2E                                                  | CI         | Pendiente en el PR                                                                          |

Claude escribió un ajuste pequeño: la lista de cierres muestra "Tu caja" u "Otro cajero (código …)" en vez del identificador completo (campo `mine` en el contrato `closure`).

## Para quien siga

- **Nunca** `db:reset` en la Mac. Copias previas a la migración en `/tmp/parkos-backup-l2.sql` y `/tmp/parkos-backup-l2-completa.dump` (se pierden al reiniciar).
- La Mac tiene la rama local `respaldo/P2-L2-docs-e2e-lote1` con un commit de documentación sin empujar (`12e6274`, resultado del E2E del lote 1). Decidir si se incorpora.
- Tras fusionar, Parkos en la Mac debe reiniciarse para que el API cargue las rutas nuevas.

## Riesgos abiertos

- Sin nombres de usuario en la base: los cierres de otros cajeros se ven por código. Resolver con perfiles o invitaciones.
- El QR se refresca con botón "Actualizar", no solo.
- En producción, `NODE_ENV=production` es obligatorio; sin él, el API acepta el secreto de desarrollo y permite simular pagos.
- E2E en CI: reaparece a veces el fallo conocido de hidratación de `/app` (ver STATUS).
