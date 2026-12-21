# Diseño del modo dueño (M-L3)

Especificación visual y de experiencia del modo "Soy dueño" en `apps/mobile`. Complementa `docs/codex/tasks/M-L3.md`: si algo choca, manda el paquete en datos y API, y este documento en pantallas, textos y estilo. Hereda todo lo de `docs/design/MOBILE_DRIVER.md` (tokens D7, tipografía, escala, accesibilidad, vocabulario y calidad mínima). Aquí solo va lo nuevo.

## Quién lo usa y para qué

Una persona en Bolivia con un garaje o una cochera que queda libre parte del día. No es operadora profesional: usa el teléfono entre otras cosas. Necesita responder rápido: ¿alguien quiere mi espacio?, ¿me pagó?, ¿cuánto llevo ganado? Cada pestaña responde una de esas preguntas.

## Principios

1. **La bandeja manda.** Lo que espera una decisión del dueño va primero y con su plazo visible. Una solicitud vence en 15 minutos.
2. **Saber quién viene.** Cada solicitud muestra nombre, placa y cuántas visitas completó esa persona en Parkos, antes del precio.
3. **El monto esperado al lado del comprobante.** Al revisar un pago, el monto que debía pagar se ve grande junto a la imagen, para comparar sin cálculos.
4. **Publicar en pasos cortos.** Un paso por pantalla, con su progreso ("Paso 2 de 6") y "Guardar y seguir después" en cada uno.
5. **Honestidad.** Parkos no cobra ni guarda dinero: lo dice en Ganancias y al cargar el QR. Lo demo lleva "DEMO".

## Cambio de modo

En Cuenta, una tarjeta arriba de "Cerrar sesión":

- Conductor: "¿Tienes un garaje libre? Publícalo y gana con tus horas libres." con el botón "Soy dueño".
- Dueño: "Estás en modo dueño." con el botón secundario "Volver a modo conductor".

Al cambiar, las pestañas se reemplazan sin animación llamativa y se abre la primera pestaña del modo. El modo se recuerda entre aperturas.

## Navegación del modo dueño

Pestañas con ícono y texto: **Solicitudes** (con contador de pendientes, escrito, no solo un punto), **Espacios**, **Ganancias**, **Cuenta**.

## Pantallas

### Solicitudes (bandeja)

```
┌──────────────────────────────┐
│ Solicitudes                  │
│ Necesitan tu respuesta (2)   │
│ ┌──────────────────────────┐ │
│ │ María Q. · 3 visitas     │ │  ← nombre en Space Grotesk
│ │ 2345-ABC · auto          │ │
│ │ Garaje Sopocachi         │ │
│ │ Sáb 21 · 14:00 – 16:00   │ │  ← mono
│ │ Bs 12,00    vence en 9:41│ │  ← contador ámbar
│ │ [Rechazar]   [Confirmar] │ │
│ └──────────────────────────┘ │
│ Pagos por revisar (1)        │
│ ┌──────────────────────────┐ │
│ │ Juan P. · Bs 6,00        │ │
│ │ Comprobante enviado 13:05│ │
│ │ [Ver comprobante]        │ │
│ └──────────────────────────┘ │
│ Próximas (3)                 │
│ fila compacta ...            │
└──────────────────────────────┘
```

- Grupos en este orden: "Necesitan tu respuesta" (solicitudes vigentes, la que vence antes primero), "Pagos por revisar" (comprobantes `submitted`, incluido el exceso), "Próximas" (confirmadas futuras o en curso, con su estado de pago escrito) y "Anteriores" (plegado).
- Visitas: "Primera visita" si es 0, "1 visita", "N visitas".
- "Confirmar" es primario y "Rechazar" secundario con confirmación: "¿Rechazar la solicitud de María? No se puede deshacer." con "Rechazar" y "Volver".
- Al confirmar: "Reserva confirmada. María ya ve la dirección y tu QR."
- Vacío: "No hay solicitudes por ahora. Te las mostramos aquí apenas lleguen." Si no hay ningún espacio publicado: "Publica tu espacio para empezar a recibir solicitudes." con "Publicar mi espacio".
- Sin aviso push en este lote: debajo del título, en texto pequeño, "Se actualiza sola mientras la tienes abierta." Deslizar hacia abajo actualiza.

### Detalle de la reserva (dueño)

Encabezado con el conductor (nombre, placa, visitas y, solo si está confirmada, el teléfono con "Llamar" y "WhatsApp"), luego la misma tarjeta tipo pase del conductor con el stepper (Solicitada, Confirmada, Pago, Estacionado, Finalizada) para que ambos vean la misma secuencia. La acción siguiente es la del dueño:

- Solicitada: "Confirmar" y "Rechazar".
- Comprobante enviado: "Ver comprobante".
- Esperando pago: "Esperando el comprobante de María."
- Estacionado: "María marcó la entrada a las 14:02."
- Exceso pendiente: "María se pasó 25 min. Exceso: Bs 3,00. Esperando su comprobante."

### Revisar comprobante

Pantalla completa con fondo oscuro: imagen del comprobante con pellizcar para ampliar, y una barra fija abajo con "Debe pagar" y el monto en Space Grotesk 30, el tipo ("Reserva" o "Exceso") y dos botones: "Aceptar pago" (primario, `success`) y "Rechazar pago" (secundario, `danger`). Texto de ayuda: "Revisa en tu app del banco que el dinero llegó antes de aceptar." Al aceptar: "Pago aceptado". Al rechazar, confirmación: "María tendrá que subir otro comprobante."

### Espacios

Lista de tarjetas con la primera foto (o un marcador gris con "Sin foto"), título, estado escrito con punto ("Publicado", "Pausado", "Borrador: falta precio"), precio por hora y horario resumido ("Lun a vie · 08:00 – 18:00"). Botón fijo "Publicar un espacio". Vacío: "Todavía no publicaste ningún espacio." con "Publicar mi espacio".

Detalle: carrusel de fotos, secciones editables en filas (Ubicación, Fotos, Detalles, Horarios, Precio, QR de cobro) cada una con "Editar", y abajo "Pausar publicación" o "Reanudar publicación". Pausar no cancela reservas confirmadas y lo dice.

### Publicar un espacio (asistente)

Encabezado con "Paso N de 6" y barra de progreso. Pie fijo con "Seguir" (primario, 52 px) y "Guardar y seguir después".

1. **Ubicación.** Mapa con un pin fijo al centro que se mueve arrastrando el mapa, centrado en la ubicación del teléfono. Campo "Dirección" (calle, número y referencia). Nota: "Los conductores solo ven la zona aproximada hasta que confirmas su reserva."
2. **Fotos.** Hasta 6, con "Tomar foto" y "Elegir de la galería", comprimidas a JPEG ≤ 1280 px. Mínimo 1 para seguir. Consejo: "Muestra la entrada y el espacio. Evita que se lea el número de casa." Mantener presionada una foto para quitarla o hacerla portada (posición 0).
3. **Detalles.** Título ("Garaje en Sopocachi"), tipo de vehículo (auto, moto, camioneta), cantidad de lugares (1 a 10, con pasos) y descripción opcional ("Portón negro, techo, entrada angosta").
4. **Horarios.** Plantillas en chips: "Todos los días, 24 h", "Lun a vie, 08:00 – 18:00", "Noches, 19:00 – 07:00", "Personalizado". Personalizado: días como chips y desde-hasta con selector de hora. Vista previa escrita del horario resultante.
5. **Precio.** "Precio por hora" (Bs) y "Tope por día" (Bs, sugerido 8 × la hora, editable). Vista previa en vivo: "2 h = Bs 10,00 · 1 día = Bs 40,00", calculada con la misma función que cobra. Regla de la tarifa derivada: sin minutos gratis, fracción de 30 min a la mitad de la hora redondeada hacia arriba, hora y día como los escribió. El día debe ser mayor o igual que la hora.
6. **QR de cobro.** Subir la imagen del QR de su banco. Texto: "Los conductores te pagan directo con este QR. Parkos no recibe ni guarda tu dinero." Opción "Cargar después": entonces el espacio se publica igual y el conductor confirmado ve "El dueño todavía no cargó su QR".

Revisar y publicar: resumen de las seis secciones con "Editar" en cada una y el botón "Publicar". Al publicar: "Tu espacio está publicado. Ya aparece en Buscar." con "Ver en el mapa" y "Listo".

Si es la primera vez y no hay organización, antes del paso 1: "¿A nombre de quién publicas?" con un campo prellenado ("Espacios de ana") y "Seguir".

### Ganancias

```
┌──────────────────────────────┐
│ Ganancias                    │
│ [Este mes][Mes pasado][7 días]│
│ Bs 186,00                    │  ← Space Grotesk 30
│ 14 pagos aceptados           │
│ Por revisar Bs 12,00 · Por   │
│ cobrar Bs 6,00               │
│ ▁▃▂▅▇▂▁ … barras por día     │
│ Por espacio                  │
│ Garaje Sopocachi  Bs 120,00  │
│ Cochera Achumani  Bs 66,00   │
└──────────────────────────────┘
```

- Barras por día en `primary`, sin ejes decorativos, con el monto del día al tocar y una lista accesible equivalente.
- "Por revisar" lleva a Solicitudes. Texto al pie: "Parkos no cobra comisión en esta etapa. Lo que ves es lo que aceptaste como recibido."
- Lo demo va en una fila aparte con "DEMO" y no suma al total.
- Vacío: "Aún no hay pagos aceptados en este periodo."

### Cuenta (cambios)

Agrega "Tu nombre y placa" (fila editable: nombre, placa, teléfono opcional con la nota "El dueño solo lo ve cuando confirma tu reserva"), la tarjeta de modo y, en modo dueño con varias organizaciones, "Publicas como" con selector.

## Vocabulario

| Acción                      | Botón                | Confirmación        |
| --------------------------- | -------------------- | ------------------- |
| Aceptar una solicitud       | Confirmar            | Reserva confirmada  |
| No aceptarla                | Rechazar             | Solicitud rechazada |
| Dar por recibido un pago    | Aceptar pago         | Pago aceptado       |
| No reconocer un pago        | Rechazar pago        | Pago rechazado      |
| Poner un espacio en Buscar  | Publicar             | Espacio publicado   |
| Sacarlo de Buscar un tiempo | Pausar publicación   | Publicación pausada |
| Volver a ponerlo            | Reanudar publicación | Publicación activa  |

Errores nuevos: `profile_required` "Antes de reservar, dinos tu nombre y tu placa. El dueño los ve para saber quién llega."; `listing_incomplete` "Falta completar: <sección>." con el botón a esa sección; `booking_state` en el dueño "Esa solicitud ya no está vigente." y se actualiza la bandeja; `payment_state` "Ese pago ya se decidió." y se actualiza.

## Calidad mínima

La de `MOBILE_DRIVER.md`, más: el contador de vencimiento se lee como texto ("vence en 9 minutos") para TalkBack; el asistente conserva lo escrito al girar o salir de la app; las fotos muestran progreso de subida por foto. Capturas de Solicitudes, Revisar comprobante, un paso del asistente y Ganancias, en claro y oscuro, en el HANDOFF si hay teléfono.
