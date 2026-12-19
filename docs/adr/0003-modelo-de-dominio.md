# ADR-0003 — Estados separados, evidencia de ocupación y dinero exacto

- Estado: **Propuesta**
- Fecha: 2026-12-19

## Decisiones

1. **Agregados separados** con máquina de estados propia: `ParkingSession`, `Ticket` (credencial), `Reservation`, `SpaceAssignment`, `OccupancyObservation` (append-only), `SpaceOperationalState`, `PaymentIntent`, `AccessDecision`.
2. **Ocupación = proyección** de observaciones con `source`, `confidence`, `observed_at`, `expires_at`. Sin evidencia vigente → `unknown`. Cerrar una sesión nunca marca una plaza como libre.
3. **Doble asignación imposible en la DB**: `EXCLUDE USING gist (space_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` (extensión `btree_gist`), además de transacción.
4. **Una sesión activa por vehículo e instalación**: índice único parcial `WHERE status IN ('open','exit_authorized')`.
5. **Dinero**: `bigint` en unidad mínima + `currency char(3)`; redondeo de efectivo configurable y registrado como línea aparte.
6. **Tarifas**: versiones inmutables con fecha efectiva; la sesión guarda `tariff_version_id`; cálculo como función pura en `packages/domain`.
7. **Idempotencia**: `Idempotency-Key` obligatorio en POST mutables; tabla con hash del payload y respuesta almacenada.
8. **Tickets QR firmados** (Ed25519, clave por instalación, rotación) para validación offline.
9. **Tenancy**: `organization_id` en toda tabla de negocio, filtrado en el API y RLS como defensa en profundidad; el API usa un rol de DB sin `BYPASSRLS`.
