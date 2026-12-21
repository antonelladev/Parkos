# Modelo de datos de Parkos

Las migraciones SQL definen el esquema y sus privilegios. Drizzle refleja las tablas para consultas. El catálogo global de permisos se inserta en la migración inicial (es dato de referencia, necesario también fuera de desarrollo); el seed queda para datos de desarrollo.

## Relaciones y acceso

| Tabla            | Relación y lectura                                                                  | Escritura de authenticated                                |
| ---------------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------- |
| organizations    | Raíz del tenant, slug único, visible para miembros                                  | org.manage permite cambiar nombre y slug                  |
| permissions      | Catálogo global visible para authenticated                                          | Ninguna                                                   |
| roles            | Clave única por organización, visible para miembros                                 | Ninguna                                                   |
| role_permissions | Par único de rol y permiso. Hereda el tenant y la visibilidad del rol               | Ninguna                                                   |
| memberships      | Una fila por organización y usuario de auth.users. Los miembros ven su organización | members.manage con las restricciones siguientes           |
| facilities       | Pertenece a una organización. Requiere facilities.read para consulta                | facilities.manage permite crear, cambiar datos y eliminar |

La FK compuesta de memberships a roles impide combinar organizaciones. La zona debe existir en pg_timezone_names. La moneda se valida por formato de tres mayúsculas, sin consultar el catálogo ISO. Las marcas de tiempo usan timestamptz.

## Roles del sistema

La función app.create_organization crea en una transacción la organización, los cinco roles, sus permisos y la membresía owner de auth.uid(). Todos reciben facilities.read. Operator y cashier solo reciben esa lectura. Auditor añade audit.read. Admin recibe además de ambas lecturas members.manage y facilities.manage. Owner añade org.manage.

Solo la función inicial asigna owner. Quien gestiona miembros puede asignar roles distintos de owner a terceros. No puede cambiar ni borrar su propia membresía, intervenir sobre un owner ni editar roles o permisos. La transferencia de propiedad queda pendiente. Antes de admitir roles personalizados hay que limitar también qué permisos puede delegar cada gestor.

Todas las tablas fuerzan RLS. Se retiran los privilegios predeterminados, incluido TRUNCATE. Anon carece de acceso. Las funciones app.is_member y app.has_permission consultan la identidad del JWT. Estas y la creación usan SECURITY DEFINER con search_path fijo y propietario con BYPASSRLS para evitar recursión. Solo authenticated recibe EXECUTE entre los roles de aplicación. El API deberá usar un rol sin BYPASSRLS y filtrar cada consulta por organización.

## Agregar una tabla

1. Añadir migración con organization_id UUID NOT NULL e índice, FK a organizations y referencias compuestas para relaciones dentro del tenant.
2. Activar ENABLE y FORCE ROW LEVEL SECURITY, revocar privilegios por defecto y conceder solo operaciones y columnas necesarias. Mantener inmutable organization_id.
3. Definir políticas para authenticated con USING y WITH CHECK según membresía y permisos. Si hay permisos nuevos, agregarlos en una migración nueva (no en el seed); actualizar asignaciones y esquema Drizzle.
4. Probar acceso permitido, aislamiento entre organizaciones, denegación a anon y FK cruzadas. Verificar SQLSTATE o cantidad de filas y repetir tras el reset local.

## Idempotencia y auditoría

La migración 20261219020000 se aplica con migration up en una transacción y conserva las filas existentes. No reconstruye eventos históricos. Ambas tablas fuerzan RLS. idempotency_keys pertenece al usuario, incluso antes de que exista una organización. La PK combina usuario y clave. El hash SHA-256 incluye la URL concreta. Tras un conflicto, una nueva lectura FOR UPDATE serializa la renovación a las 24 horas. La limpieza física queda pendiente. Las respuestas guardadas contienen datos de negocio y deben protegerse como tales.

audit_log referencia la organización sin cascada. Solo audit.read permite leer. La función SECURITY DEFINER app.audit toma el actor de auth.uid(), exige membresía y valida las parejas organization.created y facility.created con sus entidades. Para instalaciones exige además facilities.manage. Los identificadores tienen columnas propias y data solo admite el objeto vacío. La creación de organización conserva firma y permisos. El API registra el alta de instalación en su misma transacción.

Un miembro con acceso SQL directo podría repetir eventos válidos, inventar el request_id o alterar sus propias claves. El rol authenticated conserva permisos de escritura en instalaciones y una escritura SQL directa omitiría el registro del API. Restringir el acceso a SQL y RPC y mantener el API como punto de escritura. Los triggers bloquean UPDATE, DELETE y TRUNCATE incluso para postgres mientras están activos. El propietario siempre puede desactivarlos. Limitar y supervisar privilegios administrativos y cambios DDL.

La suite DB revierte cada escenario. API y E2E solo usan postgres local para la limpieza, desactivan audit_change bajo bloqueo exclusivo, borran por organización de prueba y vuelven a activarlo y comprobarlo antes del commit. Un fallo revierte también el DDL. La web mantiene su propia limpieza por la frontera que impide importar el paquete DB.

## Outbox transaccional (20261219030000)

La migración conserva los datos previos y solo emite altas nuevas. outbox_events pertenece a la organización y bloquea su borrado. processed_events hereda el tenant mediante event_id y se borra en cascada con el evento. Su clave primaria combina consumidor y evento. El índice parcial outbox_pending ordena pendientes por available_at. attempts es no negativo y last_error admite hasta 500 caracteres.

Ambas tablas fuerzan RLS. authenticated solo puede solicitar la emisión mediante app.emit. parkos_worker cruza organizaciones para entregar eventos y solo puede leer ambas tablas, insertar recibos y actualizar attempts, last_error, available_at y processed_at de la cola. No hereda authenticated. El rol de migración con privilegios administrativos posee las funciones SECURITY DEFINER. [Entrega, límites y operación](EVENTS.md).

## Plazas, tarifas y sesiones

La migración 20261220000000 agrega spaces, tariff_versions y parking_sessions con RLS forzado. Las referencias incluyen organización, instalación y tipo. Los índices parciales reservan placa por instalación y plaza mientras la sesión está abierta. occupied indica asignación abierta, no lectura física. Las escrituras API toman un bloqueo asesor transaccional por instalación y la salida bloquea además la sesión. Solo se permite actualizar una sesión abierta para cerrarla.

La versión fija moneda e importes bigint. El total usa numeric(30,0) para admitir múltiples días sin desbordar bigint. Se redondea al minuto superior y, superada la gratuidad, se cuenta desde la entrada. Cada 24 horas transcurridas cuesta un día. El resto suma horas completas y fracciones iniciadas con topes horario y diario.

Los cinco roles leen sesiones con sessions.read y plazas y tarifas con facilities.read. Salvo auditor, todos reciben sessions.operate. Solo owner y admin reciben spaces.manage y tariffs.manage, también en organizaciones anteriores.

## Caja

La migración 20261221000000 agrega cash_shifts, payments y provider_events con RLS forzado. Owner, admin, operator y cashier cobran en su turno. Owner y admin consultan todos los cierres. La FK simple a la sesión se complementa con un trigger que verifica organización, instalación, cierre e importe sin alterar parking_sessions. Un índice único conjunto excluye pagos pendientes y exitosos simultáneos. El cierre bloquea el turno y suma al fondo solo el efectivo cobrado, sin vuelto ni QR. La diferencia es contado menos esperado. Los importes de caja deben caber en bigint.

## Plano de instalación

La migración 20261222000000_map agrega facilities.is_demo inmutable para authenticated y parking_sessions.is_simulated, ambos falsos inicialmente. Un trigger exige demo para las sesiones simuladas, con placa SIM- y cuatro dígitos. Las políticas restringen su escritura a gestores de plazas y bloquean cobros de estas sesiones.

spaces tiene pos_x y pos_y de 0 a 59, únicos por instalación como par, y rotation en cuartos de vuelta expresados en grados. El relleno ordena por zona y etiqueta en bloques de diez columnas y sesenta filas. El API asigna el primer hueco en ese orden bajo bloqueo por instalación. Capacidad máxima de 3600 plazas por instalación. La FK de sesiones conserva el historial.

dashboard.read se asigna a owner, admin y auditor en organizaciones nuevas y existentes. app.dashboard_cash comprueba ese permiso y limita la consulta de caja a totales e identificadores de incidencias.

## Marketplace M-L1

La migración aditiva 20261224000000 incorpora listings (una por instalación y tipo), listing_windows (día local 0–6, exclusión GiST de solapes) y bookings. Cada tabla fuerza RLS y api_only. Owner y admin reciben listings.manage y bookings.manage en organizaciones nuevas y existentes. La instalación determina is_demo. Las FK compuestas conservan organización, instalación y tipo entre publicación, plaza, reserva y versión tarifaria.

El conductor inserta con auth.uid() y solo lee o cancela sus reservas. El gestor decide en su organización. El trigger de estado permite requested a confirmed, rejected, cancelled o expired y confirmed a cancelled. La exclusión GiST protege los períodos [inicio, fin) de una misma plaza en requested y confirmed. El precio se conserva en quoted_cents bigint y currency. La búsqueda ignora solicitudes vencidas y la siguiente alta de reserva en esa instalación materializa expired bajo bloqueo transaccional. No hay tarea periódica.

Las funciones SECURITY DEFINER limitan el acceso transversal a sesiones del API y administración local con identidad. market_options une ventanas contiguas en la zona IANA de la instalación, consulta disponibilidad y proyecta coordenadas redondeadas. booking_location exige conductor y confirmación. lock_listing reutiliza el bloqueo de la instalación. El trigger market_event conserva una lista cerrada de acciones y escribe auditoría y outbox en la misma transacción, solo con identificadores y marca demo en el payload. El reemplazo de horarios actualiza la publicación una vez. La auditoría de expiración registra al actor que provocó la limpieza y deja decided_by nulo.

## M-L2 · Reserva, visita y pago

`20261225000000_driver.sql` añade a `bookings` las horas UTC `checked_in_at` y `checked_out_at`, la distancia redondeada `check_in_distance_m` y el total `final_cents` al salir. La visita conserva el estado de reserva y no altera el mapa de sesiones de mostrador. La base no almacena coordenadas del conductor.

- `payment_qr_codes` tiene una fila por organización e instalación, con FK compuesta, imagen binaria de hasta 1 MiB, MIME, fecha de actualización y marca demo. La gestión exige `listings.manage`. La función `app.driver_qr` comprueba la identidad, la reserva confirmada y la sesión de API.
- `booking_payments` referencia la reserva por organización e identificador. Cada combinación de reserva y concepto es única. La confirmación genera `booking` por el importe cotizado, incluidas confirmaciones anteriores al aplicar la migración. La salida genera `overtime` solo por una diferencia positiva. Usa bigint en centavos, moneda ISO, marca demo y comprobante de hasta 1,5 MiB con MIME. Registra envío y decisión con fecha y responsable de la decisión.
- El titular envía desde `pending` o `rejected` hacia `submitted`. Un gestor con `bookings.manage` acepta o rechaza desde `submitted`. Reenviar reemplaza el archivo y limpia la decisión anterior. La aceptación manual declara una revisión del dueño y no verifica fondos bancarios.
- Ambas tablas fuerzan RLS con restricción `api_only`. La API serializa los cambios por reserva. Los triggers crean las obligaciones sin conceder INSERT directo al conductor. `app.driver_rate` expone los parámetros de la tarifa de la reserva propia confirmada y `app.space_reserved` devuelve únicamente un booleano al operador autorizado.

M-L2 comprueba toda membresía dentro de `app.lock_listing` en la transacción de reserva. Los índices por conductor y organización ordenan por fecha de creación e id descendentes. `app.booking_title` limita el título al conductor o gestor autorizado. Los listados y el detalle proyectan el vencimiento aunque aún no se haya materializado.

## M-L3

La migración 20261226000000 agrega driver_profiles (PK user_id de Auth, display_name, vehicle_plate, phone y updated_at). Excepción global como idempotency_keys, RLS solo del titular. app.owner_driver verifica la organización, reserva y permiso antes de proyectar el perfil y contar salidas globales sin exponer otras filas. app.demo_driver consulta exclusivamente metadatos administrados por servidor. La reserva hereda DEMO de la publicación o del conductor y los pagos de su reserva.

listing_photos tiene UUID, FK compuesta (organization_id, listing_id), posición única 0–5, image bytea de hasta 1 MiB, mime, created_at e is_demo. Solo listings.manage administra el contenido. app.public_photos exige usuario autenticado y publicación activa. Ambas tablas fuerzan RLS y api_only.

## M-L4

La migración aditiva 20261227000000 agrega listings.kind (`private` o `commercial`, `private` en las filas existentes), que se fija al crear. app.market_live devuelve solo conteos de publicaciones comerciales activas a usuarios autenticados del API, sin placas, plazas ni reservas. app.market_options conserva su firma y descuenta las sesiones abiertas sin plaza.
