# M-L3 — App del dueño del espacio (modo "Soy dueño" en la misma app)

- **Rama:** `codex/M-L3-owner-app`, desde `claude/project-thread-jq8vsz` (que parte de `codex/M-L2-fix-arranque`, PR #19, porque aún no está en `main`). Si #19 se fusiona antes, rebasa sobre `main`.
- **Contexto:** `docs/discovery/MARKETPLACE.md` §2 (dueño) y §6 L3; ADR-0005; API del M-L1 y M-L2 en `apps/api/src/marketplace.ts`; app del conductor en `apps/mobile`. Mismo monolito y stack (ADR-0001, ADR-0002).
- **Objetivo:** que el dueño de un garaje, desde la misma app Android, publique su espacio (ubicación, fotos, horarios, precio y QR de cobro), vea quién le solicita, confirme o rechace reservas, acepte o rechace comprobantes de pago y vea sus ganancias. El conductor carga su nombre y placa una vez para que el dueño sepa quién pide.
- **Decisión de producto:** una sola app con un modo "Soy dueño" (misma cuenta, mapa y diseño). Diseño en `docs/design/MOBILE_OWNER.md`, que es parte del contrato.

## Fuera de alcance

Notificaciones push, calificaciones, verificación de CI, chat, cambiar la cantidad de plazas después de publicar, varias publicaciones por tipo de vehículo en una instalación, pagos integrados o comisión, parqueos comerciales en la búsqueda (L4), APK y Play Store (L5), iOS. No dejes pantallas, rutas ni columnas vacías para ellos.

## Base de datos: una sola migración nueva y aditiva (`20261226000000_owner.sql`)

No edites migraciones existentes. Debe aplicarse con `supabase migration up` sobre la base de la Mac con datos, sin perder filas. **Nunca** `db:reset`. Sigue "Agregar una tabla" de `docs/DATA_MODEL.md` (grants por columna, RLS forzado, `api_only`).

1. `driver_profiles`: perfil público mínimo del conductor, sin tenant (pertenece al usuario, como `idempotency_keys`). `user_id` (PK, FK `auth.users`), `display_name` (2–60, sin espacios en los extremos), `vehicle_plate` (nulo o 2–12, mayúsculas, letras, números y guion), `phone` (nulo o `^\+?[0-9]{7,15}$`), `updated_at`. Solo el titular lee y escribe la suya, a través del API.
2. `listing_photos`: `id`, `organization_id`, `listing_id` (FK compuesta), `position` (0–5, único por publicación), `image` (`bytea`, ≤ 1 MB), `mime` (`image/jpeg` o `image/png`), `created_at`, `is_demo`. Máximo 6 por publicación por la restricción de `position`.
3. Eventos y auditoría con el trigger existente, lista cerrada ampliada con `listing.photo_added` y `listing.photo_removed`. Sin imágenes, nombres, teléfonos ni placas en auditoría ni eventos.

## API

Esquemas en `packages/contracts`. Mismo patrón que el M-L2: Bearer, `Idempotency-Key` en escrituras (201; repetir devuelve lo mismo), recurso ajeno 404, falta de permiso 403, 409 con código propio, importes como cadena de centavos, `demo: true` en datos de muestra, imágenes en JSON base64 con firma PNG/JPEG comprobada y `bodyLimit` por ruta.

Abreviaturas: `O` = `/v1/organizations/:orgId`, `L` = `O/facilities/:facilityId/listings/:listingId`, `M` = `/v1/marketplace`.

| Ruta                                         | Comportamiento                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET / PUT `M/profile`                        | El usuario lee o guarda su perfil. GET sin perfil devuelve 200 con `null`.                                                                                                                                                                                                                                                                                                                              |
| POST `M/bookings` (existente)                | Sin perfil con `display_name`: 409 `profile_required`.                                                                                                                                                                                                                                                                                                                                                  |
| GET `O/listings`                             | `listings.manage`. Todas las publicaciones de la organización con `facilityId`, `title`, `description`, `address`, `lat`, `lng`, `vehicleType`, `status`, `windows`, `spaces` (activas), `tariff` (última versión del tipo), `photos` (posiciones), `hasPaymentQr` y `demo`. Sin paginación (máximo 50, ordenadas por creación).                                                                        |
| PUT / DELETE `L/photos/:position`            | `listings.manage`. Sube o reemplaza, y quita una foto. ≤ 1 MB decodificado; si no, 413.                                                                                                                                                                                                                                                                                                                 |
| GET `L/photos/:position`                     | `listings.manage`. Devuelve la imagen.                                                                                                                                                                                                                                                                                                                                                                  |
| GET `M/listings/:listingId/photos/:position` | Cualquier usuario autenticado, solo si la publicación está `published`. Si no, 404. Devuelve la imagen.                                                                                                                                                                                                                                                                                                 |
| GET `M/listings` y `M/listings/:listingId`   | Agregan `photos` (lista de posiciones). Nada más cambia.                                                                                                                                                                                                                                                                                                                                                |
| GET `O/bookings` (existente)                 | Agrega por fila: `listingId`, `driver` (`displayName`, `vehiclePlate`, `completedVisits` = reservas del conductor con salida registrada en cualquier organización) y `phone` **solo** si la reserva está `confirmed`; y `payments` (`kind`, `status`, `amountCents`, `submittedAt`, sin imágenes). Filtro opcional `status`. Conductor sin perfil: `driver.displayName` = `"Conductor sin nombre"`.     |
| GET `O/earnings?from&to`                     | `bookings.manage`. Intervalo ISO con zona, máximo 366 días. Por moneda: `accepted` (suma y cantidad de pagos `accepted` con `decided_at` en el intervalo), `submitted` y `pending` (estado actual, sin filtro de fecha), `byListing` (`listingId`, `title`, `acceptedCents`, `count`) y `byDay` (fecha local de la instalación, `acceptedCents`). Lo demo va aparte en `demo` y no suma en los totales. |

Precio: la app lo guarda como una versión de tarifa con el POST `/tariffs` existente (ver diseño). Las reservas ya hechas conservan su versión. Publicar sigue usando las rutas del M-L1 (crear instalación, plazas, tarifa, publicación, horarios, PATCH `published`) y el QR del M-L2; no crees una ruta "todo en uno".

Documenta rutas, errores y la regla de privacidad del teléfono en `docs/API.md`, tablas en `docs/DATA_MODEL.md` y eventos en `docs/EVENTS.md`.

## App `apps/mobile`

Sigue `docs/design/MOBILE_OWNER.md` (pantallas, textos exactos, estados y estilo D7) y reutiliza los componentes de `src/ui.tsx`. Mismas librerías permitidas que el M-L2; nada nuevo salvo lo que agregue `pnpm expo install` para algo de esa lista. Si una pieza no funciona en Expo Go con SDK 58, detente y explícalo en el HANDOFF.

1. **Modo:** interruptor "Soy dueño" en Cuenta, guardado con `expo-secure-store`. En modo dueño las pestañas son Solicitudes, Espacios, Ganancias y Cuenta. Volver a "Soy conductor" restaura las del conductor.
2. **Perfil del conductor:** en Cuenta ("Tu nombre y placa") y como hoja al recibir `profile_required` al reservar; luego reintenta la reserva con la misma `Idempotency-Key`.
3. **Organización:** la primera vez que publica, si el usuario no es miembro con `listings.manage` de ninguna organización, la app crea una (nombre editable, slug derivado y único con sufijo). Si tiene varias, selector en Cuenta.
4. **Publicar un espacio:** asistente de 6 pasos del diseño. Crea instalación (zona del teléfono, BOB), plazas, tarifa, publicación en borrador, horarios, fotos y QR, y al final PATCH `published`. Si un paso falla, el borrador queda y se puede retomar desde Espacios.
5. **Espacios:** lista y detalle con editar cada sección, pausar y reanudar.
6. **Solicitudes:** bandeja con lo que necesita acción (solicitudes vigentes y comprobantes por revisar), detalle con quién solicita, confirmar o rechazar, ver comprobante a pantalla completa y aceptar o rechazar. Se actualiza al enfocar, al deslizar hacia abajo y cada 30 s mientras está visible.
7. **Ganancias:** periodos, totales, por espacio y por día.

Lógica pura (armado de tarifa desde el precio, vista previa del precio con `calculateFee` de `@parkos/domain`, plantillas de horario, slug, armado de la bandeja, traducción de errores nuevos) en `apps/mobile/src/lib` con pruebas de Vitest. Cuidado con Hermes: nada de `BigInt` dentro de `Intl` (ver #19); las pruebas deben imitarlo.

## Datos de demostración

`scripts/market-demo.mjs` agrega `--driver-profile` (crea el perfil del conductor DEMO "Conductor DEMO", placa `DEMO-123`) y `--request <listingId>` (el conductor DEMO pide 2 h desde la próxima media hora en esa publicación). Sirve para que la propietaria pruebe la bandeja del dueño con su propia cuenta. Solo contra el API local; no borra nada.

## Criterios de aceptación

- [ ] La migración aplica con `supabase migration up` sobre la base de la Mac sin perder filas.
- [ ] Otra organización recibe 404 en publicaciones, fotos, reservas, comprobantes y ganancias; un miembro sin permiso recibe 403.
- [ ] El teléfono del conductor no aparece en reservas `requested`, `rejected`, `cancelled` ni `expired`; nunca en auditoría ni eventos.
- [ ] Las fotos de una publicación no publicada no se ven desde el marketplace (404).
- [ ] Reservar sin perfil devuelve 409 `profile_required` y la app lo resuelve sin perder el intento.
- [ ] Ganancias: suma solo pagos `accepted` del intervalo, separa demo y coincide con una suma independiente en la prueba de integración.
- [ ] Una propietaria sin organización publica un espacio de punta a punta desde la app y lo ve en Buscar con otra cuenta.
- [ ] `pnpm --filter @parkos/mobile exec expo export --platform android` genera el bundle y `npx expo-doctor` no reporta fallas.
- [ ] Recorrido manual documentado; si no hubo teléfono, dilo.

## Pruebas requeridas

- Unitarias: esquemas nuevos, lógica pura de la app, firma de imágenes en fotos.
- Integración: RLS y 404 cruzados en las rutas nuevas, `api_only` en las tablas nuevas, privacidad del teléfono por estado, fotos solo de publicadas, `profile_required`, ganancias con pagos de varios estados, días y demo.

## Comandos que deben pasar (una sola corrida al final)

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, más el `expo export` y `expo-doctor` de arriba.

## Entregables

Commits en la rama, `docs/HANDOFF.md` reescrito con resultados reales y cómo probar el modo dueño en Expo Go, y `docs/STATUS.md` actualizado. Claude abre el PR tras la revisión.
