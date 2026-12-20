# API de Parkos

## Desarrollo local

Desde la raíz, con el entorno Supabase local disponible, ejecuta lo siguiente. db:start aplica las migraciones pendientes al volumen local antes de configurar parkos_api y conserva los datos.

```sh
set -a
. ./.env.example
set +a
pnpm db:start
pnpm build
pnpm --filter @parkos/api start
```

El servidor escucha en 127.0.0.1 y usa PORT. GET /health es público. CORS admite http://localhost:3000 en desarrollo. SIGTERM cierra Fastify y el pool.

PARKOS_API_DB_PASSWORD configura el rol local al iniciar o reiniciar la base. Si la cambias, actualiza también DATABASE_URL con la contraseña codificada para URL. El script usa PARKOS_TEST_DATABASE_URL o postgres local en 54322 y solo admite loopback. En producción provisiona la contraseña por separado y usa el rol parkos_api. La migración lo crea sin contraseña.

## Token local

En otra terminal, sin trazado de shell, registra una cuenta temporal en el Auth local con confirmación de correo desactivada. Estos ejemplos requieren jq y el CLI del proyecto.

```sh
AUTH=http://127.0.0.1:54321/auth/v1
API=http://127.0.0.1:3001/v1
KEY=$(pnpm exec supabase status -o env | sed -n 's/^ANON_KEY="\([^"]*\)"/\1/p')
TOKEN=$(curl -fsS "$AUTH/signup" -H "apikey: $KEY" -H 'Content-Type: application/json' \
  -d "{\"email\":\"parkos-$(uuidgen)@example.com\",\"password\":\"$(uuidgen)\"}" | jq -er .access_token)
bearer="Authorization: Bearer $TOKEN"
curl -fsS "$API/me" -H "$bearer"
ORG=$(curl -fsS "$API/organizations" -H "$bearer" -H "Idempotency-Key: $(uuidgen)" -H 'Content-Type: application/json' \
  -d "{\"name\":\"Demo\",\"slug\":\"demo-$(date +%s)\"}" | jq -er .id)
curl -fsS "$API/organizations/$ORG/facilities" -H "$bearer" -H "Idempotency-Key: $(uuidgen)" -H 'Content-Type: application/json' \
  -d '{"name":"Centro","timezone":"America/La_Paz","currency":"BOB"}'
curl -fsS "$API/organizations/$ORG/facilities" -H "$bearer"
```

El API solo admite firmas asimétricas. jose consulta y cachea SUPABASE_URL/auth/v1/.well-known/jwks.json para ES256 o RS256. El emisor debe coincidir con SUPABASE_URL/auth/v1. Se exigen audiencia y rol authenticated, sub UUID y exp con tolerancia de 30 segundos. Con NODE_ENV=production, SUPABASE_URL debe usar HTTPS.

## Contratos

Todas las rutas /v1 requieren Authorization Bearer. Usa application/json para POST.

| Ruta                                     | Resultado                                                                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| GET /v1/me                               | 200 con userId y organizations (id, name, slug, role)                                                                          |
| POST /v1/organizations                   | name y slug en minúsculas con números o guiones. Devuelve 201 con id y asigna owner                                            |
| GET /v1/organizations/:orgId/facilities  | facilities.read. Devuelve 200 con una lista de instalaciones                                                                   |
| POST /v1/organizations/:orgId/facilities | facilities.manage. Recibe name, timezone IANA y currency de tres mayúsculas. Devuelve 201 con esos campos, id y organizationId |
| GET /v1/organizations/:orgId/audit       | audit.read. Lista por id descendente. limit de 1 a 100 (50 por defecto), before exclusivo con el id decimal de la última fila. |

Cada evento incluye id como texto decimal, organizationId, actorUserId, action, entityType, entityId, data, requestId y createdAt. Fastify genera el UUID de petición e ignora identificadores del cliente.

POST, PUT, PATCH y DELETE requieren una sola cabecera `Idempotency-Key` de 8 a 128 caracteres ASCII imprimibles sin comas. Tras la autenticación, una clave ausente o inválida da 400. Usa un UUID v4 por envío y consérvalo al reintentar. Los ejemplos generan claves nuevas para altas independientes. Durante 24 horas se repiten el estado y el cuerpo del éxito para el mismo usuario, método, URL concreta y JSON con claves ordenadas. Se vuelven a comprobar los permisos. Si falla la operación se revierte también la reserva. El límite local de espera por bloqueo es de tres segundos (503).

Las HEAD automáticas heredan el caso GET y se ejecutan sin comprobar contenido. La matriz compara los métodos y patrones de onRoute, comprueba 401 y, en rutas de organización, 404 y conteos acotados a los datos de prueba.

Los errores siguen la forma `{"error":{"code":"not_found","message":"Recurso no encontrado"}}`.

| HTTP      | Código                       | Motivo                                                              |
| --------- | ---------------------------- | ------------------------------------------------------------------- |
| 400 / 413 | validation_failed            | Datos o JSON inválidos / cuerpo excesivo                            |
| 401       | unauthorized                 | Bearer ausente, inválido o vencido. Incluye WWW-Authenticate Bearer |
| 403       | forbidden                    | Permiso insuficiente                                                |
| 404       | not_found                    | Ruta desconocida u organización ajena                               |
| 409       | conflict                     | Slug duplicado                                                      |
| 409       | request_in_progress          | Clave sin respuesta todavía                                         |
| 422       | idempotency_mismatch         | Misma clave con otra solicitud                                      |
| 500 / 503 | internal_error / unavailable | Fallo interno o de infraestructura                                  |

Ejecuta pnpm test:integration después del reset. La suite consulta el CLI en memoria, registra usuarios reales de prueba, verifica permisos y limpia sus filas. También comprueba el aislamiento del pool tras commit y rollback.

Las respuestas conservan las cadenas almacenadas sin aplicar validaciones de alta. Para errores 5xx se registra el estado, el nombre del error y su código si está disponible, sin mensajes internos, SQL, parámetros, cabeceras ni tokens.

## Operación por instalación

Bajo `/v1/organizations/:orgId/facilities/:facilityId`, GET devuelve 200 y cada escritura requiere Idempotency-Key y devuelve 201. Tipos car, motorcycle y truck. Fechas UTC del servidor e importes de centavos como cadenas decimales.

- GET /spaces incluye occupied. POST /spaces recibe zone (General), prefix, from, count (1–200) y vehicleType. PATCH /spaces/:spaceId recibe status (active u out_of_service).
- GET /tariffs devuelve la última versión por tipo. POST /tariffs recibe vehicleType, freeMinutes, fractionMinutes (divisor de 60), fractionCents, hourCents y dayCents en orden no decreciente.
- GET /sessions?status=open&plate=AB filtra por prefijo normalizado y estado (open por defecto o closed), máximo 100 por entrada descendente. amountCents es estimado en abiertas y definitivo en cerradas. POST /sessions recibe plate, vehicleType y opcionalmente spaceId. POST /sessions/:sessionId/exit recibe {} y devuelve la sesión cerrada.
- 404 para recursos ajenos. Conflictos 409 con conflict para etiquetas repetidas, plate_inside, space_occupied, space_unavailable, missing_tariff o already_closed.

## Caja y pagos

Bajo la instalación, con `payments.collect` y clave idempotente en POST. Importes en cadenas de centavos.

- POST `/shifts` con `openingFloat`. GET `/shifts/current` devuelve null o el turno propio con cantidades y QR pendientes. POST `/shifts/current/close` recibe `counted` y `note` opcional y devuelve `expected`, `counted` y `difference`. GET `/shifts?status=closed` lista hasta 50 cierres propios o todos con `shifts.read_all`.
- GET `/sessions/unpaid` lista hasta 100 salidas pendientes. POST `/sessions/:sessionId/payments` recibe `method` cash con `received` o qr_simulated. GET `/payments/:paymentId` consulta el estado. POST en ese recurso con sufijo `/cancel` cancela un QR pendiente y `/simulate-confirmation` genera una confirmación firmada solo fuera de producción.
- POST público `/v1/providers/simulated/webhook` recibe JSON con eventId, reference y status succeeded. X-Signature contiene HMAC-SHA256 hexadecimal minúsculo del cuerpo crudo con SIMULATED_PROVIDER_SECRET. Sin secreto en producción se deshabilitan webhook y creación de QR. Firma inválida devuelve 401, cancelado 409 y repetición válida 200.

## Plano, simulación y panel

Bajo `/v1/organizations/:orgId/facilities/:facilityId`. Todas las escrituras requieren Idempotency-Key. El alta de instalación acepta `isDemo` (por defecto false). Las sesiones incluyen `simulated`.

- GET `/map` requiere sessions.read. Devuelve isDemo, generatedAt y spaces con id, label, zone, vehicleType, x, y, rotation y state (free, occupied, out_of_service). Solo las ocupadas incluyen since y simulated. Se omiten las placas.
- PATCH `/spaces/:spaceId/layout` guarda x e y entre 0 y 59 y rotation en grados (0, 90, 180 o 270). Devuelve 201 o 409 cell_taken. DELETE `/spaces/:spaceId` devuelve 204 o 409 space_history. Ambas operaciones requieren spaces.manage. La creación asigna las primeras celdas libres y responde 409 grid_full si el lote no cabe.
- POST `/simulation/step` requiere spaces.manage y demo (403 demo_required). Recibe action (enter, exit, fault, repair) y devuelve 201 con action, spaceId y simulated verdadero. Elige al azar entre candidatas válidas. Sin candidata devuelve 409 no_candidate y sin tarifa, 409 missing_tariff. La salida usa la versión de entrada. Las sesiones de prueba quedan fuera de cobros y de salidas manuales.
- GET `/dashboard` requiere dashboard.read (owner, admin, auditor). Hoy es el día calendario en la zona de la instalación. Los importes se expresan como cadenas de centavos en currency.

El porcentaje percent redondea 100 × occupied / active, contando solo plazas activas con sesión abierta sobre todas las activas. Sin activas devuelve null. unassigned cuenta abiertas sin plaza. open y simulation.open separan abiertas reales y simuladas. oldest es la entrada abierta más antigua de ambos grupos o null.

total suma pagos succeeded con confirmed_at hoy, desglosados en cash y qr (proveedor QR simulado del lote 2). simulation.amount suma exclusivamente amount_cents de sesiones simuladas con exited_at hoy y se excluye de total. incidents identifica plazas fuera de servicio, sesiones abiertas más de 24 horas, cierres de hoy con diferencia distinta de cero y QR pendientes creados hace más de 15 minutos.

## Marketplace M-L1

Todas las rutas requieren Bearer. POST, PATCH y PUT requieren Idempotency-Key y devuelven 201. Las respuestas de demostración llevan `demo: true`.

Con `listings.manage`, bajo `/v1/organizations/:orgId/facilities/:facilityId/listings`:

- POST crea con vehicleType, title (3–80), description opcional (hasta 1000), address, lat, lng y status (draft por defecto). PATCH `/:listingId` modifica los campos enviados.
- PUT `/:listingId/windows` reemplaza todo con `{"windows":[{"weekday":1,"startsAt":"09:00","endsAt":"18:00"}]}`. Domingo es 0. Horas locales HH:mm, con 24:00 solo como fin. Divide los cruces de medianoche en dos días.
- Para publicar, crea un borrador, configura horarios y envía PATCH con `{"status":"published"}`. Requiere plaza activa y última tarifa del tipo. Usa paused para retirar la oferta.

Bajo `/v1/marketplace`, sin membresía:

- GET `/listings` y GET `/listings/:listingId` reciben lat, lng, radiusKm (mayor que 0 y hasta 10), vehicleType, from y to. Intervalo futuro ISO 8601 con zona, de 30 minutos a 168 horas. Solo se ofrecen períodos completos con plaza libre. Lista de hasta 50 por distancia o detalle individual con id, title, vehicleType, demo, distanceKm, approximateLocation y quote (amountCents decimal como texto y currency). La distancia se calcula desde la ubicación redondeada a tres decimales. No se entrega la dirección.
- POST `/bookings` recibe listingId, from y to. Devuelve id, status requested, expiresAt, demo y quote. La solicitud vence tras 15 minutos.
- GET `/bookings` lista las propias. Solo el conductor de una reserva confirmed recibe address, lat y lng exactos. POST `/bookings/:id/cancel` cancela una solicitud vigente o confirmación antes del inicio.

Con `bookings.manage`, GET `/v1/organizations/:orgId/bookings` lista las reservas de la organización sin ubicación exacta. POST en `/:id/confirm` o `/:id/reject` bajo esa ruta decide una solicitud vigente. Las acciones sin campos admiten un objeto vacío.

Errores 409 específicos: `listing_incomplete` si faltan requisitos de publicación, `booking_unavailable` sin disponibilidad, `own_listing` para el dueño y `booking_state` por transición inválida o cambio incompatible con reservas. Los duplicados devuelven conflict. Los datos inválidos devuelven 400, la falta de permiso de un miembro 403 y los recursos ajenos o detalles no disponibles 404.
