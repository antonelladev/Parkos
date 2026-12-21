# Entrega de eventos

El alta de organización en app.create_organization y la de instalación en el API llaman a app.emit junto a app.audit dentro de la transacción de negocio. Una reversión descarta todo y repetir una clave vigente reproduce la respuesta guardada sin emitir. No hay reconstrucción histórica.

| Tipo                 | Payload JSON exacto           | Condición                                                       |
| -------------------- | ----------------------------- | --------------------------------------------------------------- |
| organization.created | `{"organizationId":"<uuid>"}` | Miembro de esa organización                                     |
| facility.created     | `{"facilityId":"<uuid>"}`     | Miembro con facilities.manage e instalación de esa organización |

La función comprueba los identificadores contra la base. Un miembro con SQL directo puede repetir una emisión válida con un nuevo id y una escritura directa de instalaciones puede omitirla. Restringir SQL y RPC. Cada consumidor debe verificar el estado de negocio antes de realizar efectos sensibles.

## Operación

Con la migración aplicada y las contraseñas locales configuradas por setup:local de DB, en una terminal aparte desde la raíz ejecuta

```sh
set -a
. ./.env.example
set +a
pnpm worker
```

pnpm dev no inicia el worker. PARKOS_WORKER_DB_PASSWORD configura el login local. Mantenerla sincronizada con WORKER_DATABASE_URL. Usar credenciales propias fuera de desarrollo. La URL exige parkos_worker y no admite parámetros. En producción (también si falta NODE_ENV) se exige TLS con verificación del certificado. El proceso reintenta tras un segundo en vacío o ante errores de conexión. SIGINT y SIGTERM interrumpen la espera, dejan terminar el evento actual y cierran ambos pools. El límite de salida es 35 segundos. Una interrupción abrupta puede dejar pendiente la entrega.

## Concurrencia y reintentos

Cada vuelta reserva un solo evento vencido con FOR NO KEY UPDATE SKIP LOCKED. Así un consumidor lento no retiene el resto del lote. FOR UPDATE bloquearía el KEY SHARE que necesita la FK del recibo en otra conexión. Dos pools de una conexión por instancia separan la reserva del consumo. El bloqueo dura hasta el resultado y ambas actualizaciones verifican la transacción de reserva, organización, id, intentos y estado pendiente. Los límites de bloqueo, sentencia e inactividad en transacción son 2, 5 y 30 segundos.

Cada consumidor inserta su recibo y aplica su efecto en la misma transacción. Si el recibo ya existe se salta el efecto. Un fallo revierte ambos y permite continuar con los demás. Una caída tras el commit conserva el recibo. Los efectos externos como el log de audit-mirror son **al menos una vez** y pueden repetirse si el proceso cae antes del commit. Solo se registran tipo e id del evento. No se garantiza orden global.

Los fallos incrementan attempts una vez por vuelta. Solo se guarda nombre y código de error filtrados. El siguiente intento usa clock_timestamp() más 2 elevado a (intento menos uno) segundos con tope de 900 segundos. Consultar muertos con una sesión autorizada y el UUID de la organización como primer parámetro

```sql
select id, type, attempts, last_error, available_at
from public.outbox_events
where organization_id = $1 and processed_at is null and attempts >= 10
order by available_at;
```

No hay purga ni reactivación automática. Investigar la causa antes de decidir un reenvío.

## Extensión

Agregar cada tipo mediante migración con create or replace de app.emit, manteniendo firma, permisos y search_path fijo. Validar membresía, permiso, entidad del tenant y JSON exacto de identificadores. Emitir en la transacción del cambio y probar reversión, aislamiento y repetición.

Registrar cada Consumer con nombre estable y único junto a mirror en apps/worker/src/worker.ts. Usar el tx recibido para los efectos SQL y filtrar por organization_id. Lanzar un error para revertir. No abrir otra conexión ni esperar servicios externos dentro del bloqueo. Probar recuperación y deduplicación. Un consumidor nuevo solo recibe eventos todavía pendientes. Las pruebas pasan organizaciones propias al constructor interno. El filtro no existe en el entorno del proceso.

## Operación

Cada escritura publica un evento y una auditoría con datos vacíos en la misma transacción. El payload contiene solo el UUID indicado. spaces.created usa facilityId una vez por lote, space.updated usa spaceId, tariff.created usa tariffVersionId y session.opened y session.closed usan sessionId. No se incluyen placas.

## Caja y cobros

`shift.opened` y `shift.closed` llevan shiftId. El cierre agrega expected, counted y difference en cadenas de centavos. `payment.intent_created`, `payment.cancelled` y `payment.succeeded` llevan paymentId y simulated. Sin placas ni notas. La confirmación firmada deduplica eventId y escribe el cambio, auditoría y outbox en una transacción. El actor registrado es el creador de la intención y la confirmación automática carece de request_id.

## Plano y demostración

space.moved y space.deleted incluyen spaceId. El borrado registra el evento y la auditoría antes de eliminar la fila para verificar su pertenencia. Si falla la FK se revierte la transacción completa. simulation.step incluye facilityId y simulated verdadero y exige instalación demo. Los tres requieren spaces.manage y no incluyen placas. La simulación no genera eventos de pago.

## M-L2 · Comprobantes y visitas

El trigger `app.market_event` escribe en auditoría y outbox en la misma transacción. La entidad sigue siendo la reserva. El payload contiene únicamente `bookingId` y `demo`. No contiene imágenes, dirección, placa ni coordenadas.

| Evento                      | Momento                                |
| --------------------------- | -------------------------------------- |
| `booking.payment_submitted` | Envío inicial o reintento tras rechazo |
| `booking.payment_accepted`  | El gestor acepta el comprobante        |
| `booking.payment_rejected`  | El gestor rechaza el comprobante       |
| `booking.checked_in`        | Entrada autorizada                     |
| `booking.checked_out`       | Salida con total definitivo            |

Los pagos iniciales y por exceso comparten los tipos de evento. Para consultar el estado actual de cada concepto se usa el detalle autorizado de la reserva.

Al materializar el vencimiento, `booking.expired` añade `"actor": "system"` al payload y a `audit_log.data`. El UUID nulo convencional `00000000-0000-0000-0000-000000000000` identifica al sistema en `actor_user_id` (columna obligatoria). La lectura proyecta el estado sin emitir eventos. La siguiente reserva exitosa en la instalación guarda la transición y emite el evento una vez.

## Fotos de publicaciones

El trigger market_event registra listing.photo_added al agregar o reemplazar y listing.photo_removed al quitar. Auditoría con entidad listing y datos vacíos. El evento contiene solo listingId y demo. No se emiten imágenes, nombres, placas ni teléfonos.
