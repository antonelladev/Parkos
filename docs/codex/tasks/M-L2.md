# M-L2 — App del conductor (Expo) y API de pago con comprobante, check-in y check-out

- **Rama:** `codex/M-L2-driver-app` (desde la rama del paquete, que parte de `main` con el M-L1 fusionado).
- **Contexto:** `docs/discovery/MARKETPLACE.md` §2 (conductor) y §3; ADR-0005; API del M-L1 en `apps/api/src/marketplace.ts` y contratos en `packages/contracts`. Mismo monolito y stack (ADR-0001, ADR-0002).
- **Objetivo:** que un conductor, desde una app Expo (React Native) en Android, inicie sesión, vea en un mapa los espacios cercanos con filtro por hora, duración, precio y tipo de vehículo, reserve, pague al QR del dueño subiendo el comprobante, y haga check-in y check-out con cálculo de exceso con la misma tarifa. Además, el registro de entradas del mostrador debe respetar las reservas.

## Fuera de alcance

App del dueño (L3: publicar con fotos, decidir reservas y pagos desde el teléfono), calificaciones, verificación de CI, notificaciones push, pagos integrados o con comisión, check-in por QR pegado en la plaza, parqueos comerciales en la búsqueda (L4), APK firmada y Play Store (L5), iOS. No dejes pantallas, rutas ni columnas vacías para ellos.

## Versiones (fijadas con Context7 y npm el 2026-12-20)

Expo SDK 58 (`expo` ~58.1, React Native 0.89, React 19.3). Instala todo con `pnpm expo install <paquete>` dentro de `apps/mobile` para que Expo elija versiones compatibles, y fija versiones exactas en `package.json` como el resto del repo. Librerías permitidas: `expo-router`, `react-native-maps` (incluida en Expo Go; en Android no necesita clave dentro de Expo Go), `expo-location`, `expo-image-picker`, `expo-image-manipulator`, `expo-secure-store`, `@supabase/supabase-js`, `zod` (misma versión del repo) y las dependencias que `expo install` agregue. Nada de servicios de pago ni SDKs de analítica. Si una librería no funciona en Expo Go con SDK 58, detente y explícalo en el HANDOFF en lugar de sustituirla.

## Base de datos: una sola migración nueva, aditiva

No edites migraciones existentes. Debe aplicarse con `supabase migration up` sobre la base de la Mac con datos, sin perder filas. Sigue "Agregar una tabla" de `docs/DATA_MODEL.md` (grants por columna, RLS forzado, política `api_only`).

1. `payment_qr_codes`: QR bancario del dueño por instalación. `organization_id`, `facility_id` (FK compuesta, único), `image` (`bytea`, ≤ 1 MB), `mime` (`image/png` o `image/jpeg`), `updated_at`, `is_demo`. Lectura del conductor **solo** a través de una función `security definer` que exige una reserva suya `confirmed` en esa instalación.
2. `booking_payments`: estado de pago **separado** del estado de la reserva. `id`, `organization_id`, `booking_id`, `kind` (`booking` · `overtime`), `amount_cents` (`bigint`), `currency`, `status` (`pending` · `submitted` · `accepted` · `rejected`), `proof` (`bytea`, ≤ 1,5 MB, nulo hasta subirlo), `proof_mime`, `submitted_at`, `decided_at`, `decided_by`, `is_demo`. Único por `(booking_id, kind)`. Transiciones: `pending → submitted`, `submitted → accepted|rejected`, `rejected → submitted` (reintento). La fila `booking` se crea al confirmar la reserva con `quoted_cents`.
3. `bookings`: columnas nuevas `checked_in_at`, `checked_out_at`, `final_cents` (`bigint`, nulo hasta el check-out). Sin coordenadas del conductor: solo se guarda `check_in_distance_m` (entero redondeado).
4. Conductor: lee y actualiza solo lo suyo vía `bookings.driver_id = auth.uid()`; los miembros con `bookings.manage` deciden los pagos de su organización.
5. Eventos y auditoría por el trigger `app.market_event` existente, con su lista cerrada ampliada: `booking.payment_submitted`, `booking.payment_accepted`, `booking.payment_rejected`, `booking.checked_in`, `booking.checked_out`. Sin imágenes, placas, direcciones ni coordenadas en auditoría ni eventos.

## API

Esquemas en `packages/contracts`. Mismo patrón: autenticación, idempotencia en escrituras, recurso ajeno 404, estado inválido 409 propio, importes como cadena decimal, todo lo demo con `demo: true`. Imágenes en JSON como base64 con `bodyLimit` por ruta (≈ 2,5 MB); verifica tipo por bytes mágicos (PNG/JPEG), no por el `mime` declarado.

| Ruta                                                                           | Comportamiento                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PUT/GET `/v1/organizations/:orgId/facilities/:facilityId/payment-qr`           | Con `listings.manage`. Sube o lee el QR bancario del dueño.                                                                                                                                                                                                                                                             |
| Confirmar reserva (ruta existente)                                             | Además crea el pago `booking` en `pending`.                                                                                                                                                                                                                                                                             |
| GET `/v1/marketplace/bookings/:id`                                             | Detalle de una reserva propia: lo del listado más `payments` (sin imágenes), `checkedInAt`, `checkedOutAt`, `finalCents` y `overtime` si aplica.                                                                                                                                                                        |
| GET `/v1/marketplace/bookings/:id/payment-qr`                                  | Imagen del QR del dueño, solo si la reserva propia está `confirmed`. Si no hay QR: 409 `payment_qr_missing`.                                                                                                                                                                                                            |
| PUT `/v1/marketplace/bookings/:id/payments/:kind/proof`                        | El conductor sube el comprobante; `pending` o `rejected` → `submitted`.                                                                                                                                                                                                                                                 |
| POST `/v1/organizations/:orgId/bookings/:id/payments/:kind/accept` y `/reject` | Con `bookings.manage`. Solo desde `submitted`. (La interfaz del dueño llega en L3; aquí solo API.)                                                                                                                                                                                                                      |
| GET `/v1/organizations/:orgId/bookings/:id/payments/:kind/proof`               | Con `bookings.manage`. Devuelve la imagen del comprobante.                                                                                                                                                                                                                                                              |
| POST `/v1/marketplace/bookings/:id/check-in`                                   | `{ lat, lng, accuracyM }`. Reserva propia `confirmed`, pago `booking` `accepted`, hora entre `from − 15 min` y `to`, distancia a la ubicación exacta ≤ 200 m y `accuracyM` ≤ 100. Si no: 409 con código propio (`too_early`, `too_late`, `too_far`, `payment_not_accepted`, `low_accuracy`). No guarda las coordenadas. |
| POST `/v1/marketplace/bookings/:id/check-out`                                  | Tras check-in. `final_cents = calculateFee(tarifa de la reserva, from, max(to, ahora))`. Si `final_cents > quoted_cents`, crea el pago `overtime` `pending` por la diferencia.                                                                                                                                          |

Registro de entradas del mostrador y simulador (`apps/api/src/parking.ts`): una plaza con reserva `confirmed` cuyo período contiene el momento actual (con 15 min de margen antes de `from`) no se ocupa: 409 `space_reserved`; el simulador y la elección automática la saltan. El mapa en vivo no cambia en este lote.

`apps/api/src/server.ts`: host configurable con `HOST` (por defecto `127.0.0.1`), para que el teléfono alcance el API en la red local durante el desarrollo. Documéntalo.

Documenta rutas, errores y la regla de privacidad en `docs/API.md`; tablas en `docs/DATA_MODEL.md`; eventos en `docs/EVENTS.md`.

## App `apps/mobile`

Expo Router, TypeScript estricto, textos en español, montos en BOB con `Intl` (`Bs 12,50`), fechas en la zona horaria del teléfono. Colores tomados de `packages/ui/src/tokens.ts` (tema claro y oscuro según el sistema). Comparte `@parkos/contracts` para validar respuestas; no dupliques esquemas. Si Metro necesita resolver el código fuente de `contracts`, usa una condición de export que no rompa la API ni la web.

Pantallas:

1. **Acceso:** iniciar sesión y crear cuenta con Supabase Auth (correo y contraseña). Sesión guardada con `expo-secure-store` (respeta su límite de tamaño, por ejemplo dividiendo en partes). Cerrar sesión.
2. **Mapa:** ubicación del teléfono (permiso en primer plano; si se niega, centro por defecto de `EXPO_PUBLIC_DEFAULT_CENTER` y aviso). Marcadores en la ubicación aproximada con el precio. Filtros: inicio (fecha y hora), duración (30 min a 7 días), precio máximo (filtra en el cliente sobre la cotización), tipo de vehículo y radio (1–10 km). Lista accesible debajo del mapa con los mismos resultados.
3. **Detalle y reserva:** título, zona aproximada, distancia, precio cotizado; botón "Reservar" con `Idempotency-Key` estable por intento.
4. **Mis reservas:** lista y detalle con estado de reserva y de pago separados. Confirmada: dirección exacta, QR del dueño (ampliable), "Subir comprobante" con cámara o galería (comprime a JPEG ≤ 1280 px antes de enviar). Check-in con GPS dentro de la ventana; check-out con el exceso y su QR y comprobante. Cancelar cuando el API lo permite.
5. Todo lo demo con la etiqueta visible "DEMO". Estados de carga, vacío y error en cada pantalla; mensajes de error 409 traducidos por código.

Accesibilidad: `accessibilityLabel` en controles e íconos, objetivos táctiles ≥ 44 px, contraste con los pares de tokens ya verificados, sin depender solo del color para el estado.

Configuración: `apps/mobile/.env.example` con `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_DEFAULT_CENTER` (valores ficticios). `app.json` con nombre "Parkos", paquete Android `dev.antonella.parkos`, permisos de ubicación y cámara con textos en español. Sin clave de Google Maps (eso es L5).

Lógica pura (filtros, armado del período, formato de dinero, traducción de errores, cliente HTTP) en `apps/mobile/src/lib` con pruebas de Vitest. Scripts `lint`, `typecheck` y `test` para que turbo los ejecute; **no** agregues `build` de la app a turbo.

## Pendientes del M-L1 que entran en este lote

- Registro de entradas que respeta reservas (sección API, arriba).
- Ningún **miembro** de la organización dueña (no solo el dueño) puede reservar sus publicaciones: 409 `own_listing`.
- Evento `booking.expired`: actor de sistema explícito (sin `auth.uid()`), documentado en `docs/EVENTS.md`.
- Vencimiento perezoso: además de al reservar, al leer listados y detalles las solicitudes vencidas se guardan como `expired` (o se presentan así de forma consistente); nunca se muestra `requested` con `expiresAt` pasado.
- Paginación por cursor (`limit` ≤ 50, `before`) en `GET /v1/marketplace/bookings` y `GET /v1/organizations/:orgId/bookings`.
- Queda para L3: que el dueño vea quién solicita.

## Diseño

La app sigue `docs/design/MOBILE_DRIVER.md` (pantallas, textos, estados y estilo D7). Es parte del contrato: textos exactos, vocabulario, estados vacíos y de error, y capturas en el HANDOFF.

## Datos de demostración

`scripts/market-demo.mjs` (como `demo-day.mjs`, contra la base local; no borra nada): crea un dueño DEMO con 3 publicaciones publicadas cerca de `--near lat,lng`, con horario amplio, plazas, tarifa y un QR de pago de muestra rotulado "DEMO, no pagar". Con `--approve`, confirma las reservas y acepta los comprobantes pendientes de esas publicaciones (hace de dueño mientras no exista L3). Imprime qué hizo.

## Criterios de aceptación

- [ ] La migración aplica con `supabase migration up` sobre la base de la Mac sin perder filas.
- [ ] Un conductor no ve el QR, la dirección ni los comprobantes de reservas ajenas (404); sin reserva confirmada no ve el QR.
- [ ] Un miembro sin `bookings.manage` no acepta pagos (403); otra organización recibe 404.
- [ ] Check-in rechaza fuera de horario, lejos, con baja precisión o sin pago aceptado; nunca guarda coordenadas del conductor.
- [ ] El exceso coincide con `calculateFee` para la misma tarifa.
- [ ] Una imagen que no es PNG/JPEG o supera el límite recibe 400/413.
- [ ] El mostrador no ocupa una plaza reservada en curso (409 `space_reserved`).
- [ ] `pnpm --filter @parkos/mobile exec expo export --platform android` genera el bundle sin errores y `npx expo-doctor` no reporta fallas (o se documentan).
- [ ] Recorrido manual en Expo Go o emulador documentado con capturas en el HANDOFF si es posible; si no, dilo.

## Pruebas requeridas

- Unitarias: esquemas nuevos, cálculo de exceso, detección de bytes mágicos, lógica pura de la app.
- Integración: RLS y 404 cruzados del QR y comprobantes, transiciones de pago, check-in (ventana, distancia, precisión), check-out con exceso, `space_reserved` en el mostrador, `api_only` en las tablas nuevas.

## Comandos que deben pasar (una sola corrida al final)

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:integration`, más el `expo export` de arriba.

## Entregables

Commits en la rama, `docs/HANDOFF.md` reescrito con resultados reales y cómo abrir la app en Expo Go, y `docs/STATUS.md` actualizado. Claude abre el PR tras la revisión.
