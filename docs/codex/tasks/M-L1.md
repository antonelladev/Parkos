# M-L1 — Marketplace: publicaciones, disponibilidad, búsqueda y reservas (API)

- **Rama:** `codex/M-L1-marketplace-api` (desde `main`).
- **Contexto:** propuesta aprobada en `docs/discovery/MARKETPLACE.md`; decisión en `docs/adr/0005-marketplace-y-app-movil.md`. Mismo monolito (ADR-0001), mismo stack (ADR-0002).
- **Objetivo:** que un dueño publique un espacio con horarios y tarifa, y que un conductor autenticado lo busque cerca de un punto, vea el precio cotizado y lo reserve; el dueño acepta o rechaza. Solo API, base de datos y contratos. Sin app móvil.

## Fuera de alcance

App móvil (L2, L3), fotos y almacenamiento de archivos, comprobantes de pago, check-in y check-out, calificaciones, verificación de CI, parqueos comerciales en la búsqueda (L4), notificaciones push, pagos integrados, dispositivos. No dejes rutas ni columnas vacías para ellos.

## Base de datos: una sola migración nueva, aditiva

No edites migraciones existentes. Debe aplicarse con `supabase migration up` sobre una base con datos, sin perderlos. Sigue "Agregar una tabla" de `docs/DATA_MODEL.md` (grants por columna, RLS forzado y política restrictiva `api_only`; la prueba de integración falla si falta).

1. `listings`: `id`, `organization_id`, `facility_id` (FK compuesta como `facilityFk`), `vehicle_type`, `title` (3–80), `description` (≤ 1000), `address` (texto exacto), `lat`/`lng` (`numeric(9,6)`, rangos válidos), `status` (`draft` · `published` · `paused`, default `draft`), `is_demo` (copiado de la instalación al crear, sin update), `created_at`. Índice por `(status, lat, lng)`. Una publicación por instalación y tipo de vehículo.
2. `listing_windows`: horarios semanales. `listing_id`, `weekday` (0–6), `starts_at`/`ends_at` (`time`, `starts_at < ends_at`), en la zona horaria de la instalación. Sin solapes dentro de la misma publicación y día.
3. `bookings`: `id`, `organization_id`, `facility_id`, `listing_id`, `space_id` (asignada al reservar), `driver_id` (usuario, default `auth.uid()`), `period` (`tstzrange`, `[)`), `status` (`requested` · `confirmed` · `rejected` · `cancelled` · `expired`), `expires_at` (solicitud vence a los 15 min sin respuesta), `quoted_cents` (`bigint`), `currency`, `tariff_version_id`, `is_demo`, `created_at`, `decided_at`, `decided_by`.
   - Restricción de exclusión (`btree_gist`): una plaza no puede tener dos reservas `requested` o `confirmed` con períodos que se solapan.
   - Transiciones válidas solo `requested → confirmed|rejected|cancelled|expired` y `confirmed → cancelled` (trigger o check en la función).
4. Permisos nuevos `listings.manage` y `bookings.manage` (owner, admin), también en organizaciones existentes y en `app.create_organization`.
5. **Conductor:** no es miembro de la organización. RLS de `bookings` le deja leer e insertar **solo filas con `driver_id = auth.uid()`** y cancelar solo las suyas. Los miembros con `bookings.manage` ven y deciden las de su organización.
6. Auditoría y eventos: agrega a las listas blancas `listing.created`, `listing.updated`, `booking.requested`, `booking.confirmed`, `booking.rejected`, `booking.cancelled`, `booking.expired`. Sin placas ni direcciones en auditoría ni eventos.

## API

Esquemas en `packages/contracts`. Mismo patrón de los lotes anteriores: autenticación, permisos, idempotencia en escrituras, auditoría y evento en una transacción, importes como cadena decimal, recurso ajeno 404. Todo lo demo lleva `demo: true`.

| Ruta                                                                               | Comportamiento                                                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST/PATCH `/v1/organizations/:orgId/facilities/:facilityId/listings[/:listingId]` | Con `listings.manage`. Crear y editar; `published` exige al menos un horario, una plaza activa del tipo y una tarifa vigente (409 propio si falta).                                                                                                                                                                                                                                                                  |
| PUT `.../listings/:listingId/windows`                                              | Con `listings.manage`. Reemplaza los horarios completos.                                                                                                                                                                                                                                                                                                                                                             |
| GET `/v1/marketplace/listings?lat&lng&radiusKm&from&to&vehicleType`                | Cualquier usuario autenticado. `radiusKm` ≤ 10. Solo `published`, con disponibilidad en todo `[from,to)` (dentro de los horarios y con alguna plaza libre). Devuelve `id, title, vehicleType, distanceKm, quote` y una **ubicación aproximada** (redondeada a 3 decimales), **nunca** `address` ni `lat/lng` exactos. Máx. 50 resultados por distancia. Sin N+1.                                                     |
| GET `/v1/marketplace/listings/:listingId`                                          | Igual que arriba para una publicación.                                                                                                                                                                                                                                                                                                                                                                               |
| POST `/v1/marketplace/bookings`                                                    | Conductor autenticado. `{ listingId, from, to }`, mínimo 30 min, máximo 7 días, `from` futuro. Bajo el bloqueo por instalación ya existente: marca como `expired` las solicitudes vencidas, elige una plaza activa libre del tipo, cotiza con `calculateFee` de `packages/domain` y la tarifa vigente, y crea la reserva `requested`. Sin plaza: 409 propio. El dueño no puede reservar su propia publicación (409). |
| GET `/v1/marketplace/bookings`                                                     | El conductor ve sus reservas. La `address` exacta y `lat/lng` solo aparecen si la reserva está `confirmed`.                                                                                                                                                                                                                                                                                                          |
| POST `/v1/marketplace/bookings/:id/cancel`                                         | El conductor cancela la suya (`requested` o `confirmed` con `from` futuro).                                                                                                                                                                                                                                                                                                                                          |
| GET `/v1/organizations/:orgId/bookings`                                            | Con `bookings.manage`. Reservas de la organización.                                                                                                                                                                                                                                                                                                                                                                  |
| POST `/v1/organizations/:orgId/bookings/:id/confirm` y `/reject`                   | Con `bookings.manage`. Solo desde `requested` no vencida; si no, 409 propio.                                                                                                                                                                                                                                                                                                                                         |

Documenta rutas, errores y la regla de privacidad de la ubicación en `docs/API.md`; tablas en `docs/DATA_MODEL.md`.

## Criterios de aceptación

- [ ] La migración aplica con `supabase migration up` sobre una base con datos del lote anterior sin perder filas.
- [ ] Dos reservas simultáneas para el último hueco: una sola queda `requested`; la otra recibe 409 (prueba concurrente).
- [ ] Un conductor no ve ni cancela reservas de otro (404). Un miembro sin `bookings.manage` no confirma (403).
- [ ] La búsqueda nunca devuelve `address` ni coordenadas exactas; la reserva confirmada sí, solo a su conductor.
- [ ] La cotización coincide con `calculateFee` para la misma tarifa y duración.
- [ ] Solicitudes vencidas pasan a `expired` y liberan la plaza.
- [ ] Nada demo aparece sin `demo: true`.

## Pruebas requeridas

- Unitarias: validación de esquemas, cotización, ventanas horarias (cruce de medianoche rechazado, zona horaria de la instalación).
- Integración (Testcontainers): RLS del conductor, exclusión de solapes, concurrencia, expiración, privacidad de ubicación, política `api_only` en las tablas nuevas.

## Comandos que deben pasar

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`.

## Entregables

PR con descripción y resultados reales de los comandos; `docs/HANDOFF.md` actualizado.
