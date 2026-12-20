# Diseño de la app del conductor (M-L2)

Especificación visual y de experiencia para `apps/mobile`. Complementa el paquete `docs/codex/tasks/M-L2.md`; si algo choca, manda el paquete en datos y API, y este documento en pantallas, textos y estilo.

Parte de la dirección visual D7 aprobada (artefacto "Parkos — dirección visual": consola y mapa en vivo): mismos colores, Space Grotesk, Inter y JetBrains Mono, azul `primary` para ocupado y acción, ámbar para reservado. La app trae D7 al teléfono, no inventa otra marca.

## Quién la usa y para qué

Un conductor en Bolivia, con el teléfono en la mano, a menudo al sol, en el auto o caminando, buscando dónde dejar el auto en la próxima hora. Necesita responder rápido tres preguntas: dónde hay lugar, cuánto cuesta y qué tengo que hacer ahora. Cada pantalla responde una sola de ellas.

## Principios

1. **Un paso visible a la vez.** La reserva es una secuencia real (solicitada, confirmada, pagada, estacionado, finalizada). La pantalla de la reserva muestra esa secuencia y destaca una sola acción: la siguiente.
2. **El precio manda.** En el mapa, la lista y el detalle, el precio total para el horario elegido es el dato más grande. Nunca "desde", siempre el total cotizado.
3. **Legible al sol.** Sigue el tema del sistema; el oscuro replica la consola D7 y el claro usa los tokens claros ya verificados. Texto mínimo 14 px, cuerpo 16 px, botones de 52 px de alto en las acciones principales.
4. **Lo único memorable es el pase.** La tarjeta de reserva confirmada (el "pase") es el elemento con carácter: el resto de la app es sobrio y disciplinado.
5. **Honestidad.** Lo demo lleva la etiqueta "DEMO" junto al contenido. Antes de confirmar, solo zona aproximada y se dice por qué ("La dirección exacta aparece cuando el dueño confirma").

## Tokens

Usa los valores de `packages/ui/src/tokens.ts` (mismos colores que la consola web), exportados a un archivo `apps/mobile/src/theme.ts` que los importe o los copie con una prueba que verifique que coinciden.

| Uso                   | Token                                                      |
| --------------------- | ---------------------------------------------------------- |
| Fondo de pantalla     | `bg` (claro `#F7F8FA`)                                     |
| Hojas, tarjetas       | `surface`, borde `border`                                  |
| Acción principal      | `primary` con texto `paper`                                |
| Texto y secundario    | `text`, `text-muted`                                       |
| Reservado / esperando | `fixed.reserved` (ámbar) con tinta `fixed.ink`             |
| Confirmado / aceptado | `success`                                                  |
| Error / rechazado     | `danger`                                                   |
| Espaciado y radios    | múltiplos de 4 px; radios 8 (controles), 16 (hojas y pase) |

Tipografía (vía `@expo-google-fonts`, cargadas con `expo-font`): **Space Grotesk** para títulos y para el precio grande; **Inter** para todo lo demás; **JetBrains Mono** solo para horas e importes dentro del pase y el comprobante. Escala: 12, 14, 16, 20, 30 px. Títulos en sentence case. Nada en mayúsculas salvo "DEMO".

## Navegación

Pestañas inferiores con ícono y texto: **Buscar**, **Reservas**, **Cuenta**. Acceso (iniciar sesión y crear cuenta) fuera de las pestañas. Botón atrás del sistema respetado.

## Pantallas

### Buscar (mapa)

```
┌──────────────────────────────┐
│ [Hoy 14:00 · 2 h  ▾] [Filtros]│  ← barra flotante, una línea
│                              │
│      (Bs 12)     (Bs 9)      │  ← pines con precio total
│            ●  tú             │
│   (Bs 15)                    │
│                              │
├──────────────────────────────┤
│ ── 3 lugares a menos de 2 km │  ← hoja inferior arrastrable
│ Garaje Sopocachi   Bs 12,00  │
│ 450 m · auto · DEMO          │
└──────────────────────────────┘
```

- Pines como pastilla con el precio en Space Grotesk; el seleccionado se invierte (fondo `primary`). Zona aproximada como círculo tenue al seleccionar, no un punto exacto.
- La hoja inferior es la lista accesible de los mismos resultados, ordenada por distancia; al tocar una fila, el mapa centra el pin.
- Filtros en hoja modal: inicio (hoy, mañana o fecha y hora), duración con pasos (30 min, 1, 2, 4, 8 h, 1 día, otro), precio máximo con deslizador, tipo de vehículo (auto, moto, camioneta según contratos), radio (1, 2, 5, 10 km). Botón "Ver 3 lugares" con el conteo en vivo; "Limpiar" secundario.
- Vacío: "No hay lugares libres en este horario. Prueba otra hora o amplía el radio." con botón "Ampliar a 5 km".
- Sin permiso de ubicación: aviso discreto arriba "Mostrando el centro de la ciudad. Activa la ubicación para ver lo más cercano." con botón "Activar".

### Detalle del lugar

Título, zona aproximada con mapa pequeño (círculo), distancia, tipo de vehículo, horario elegido editable, y abajo una barra fija con el precio total grande a la izquierda y el botón "Reservar" a la derecha. Texto de ayuda: "Pagas al dueño con su QR cuando confirme. Parkos no cobra ni guarda tu dinero."

Tras reservar: transición a la reserva con el mensaje "Reserva enviada. El dueño tiene 15 minutos para confirmar."

### Reservas (lista)

Dos grupos: "Próximas y en curso" y "Anteriores". Cada fila: lugar, fecha y horario, total, y el estado escrito con un punto de color (nunca solo color). Vacío: "Todavía no reservaste. Busca un lugar cerca." con botón "Buscar".

### Reserva (el pase)

```
┌──────────────────────────────┐
│ Garaje Sopocachi        DEMO │
│ Sáb 21 dic · 14:00 – 16:00   │  ← mono
│ Bs 12,00                     │  ← grande
│ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─  │  ← perforación del pase
│ ✓ Solicitada                 │
│ ✓ Confirmada                 │
│ ● Pago      Comprobante en   │
│             revisión         │
│ ○ Estacionado                │
│ ○ Finalizada                 │
├──────────────────────────────┤
│ [ Acción siguiente (52 px) ] │
└──────────────────────────────┘
```

- La tarjeta tiene radio 16 y un corte de perforación (dos medias lunas laterales y línea discontinua) que separa los datos del recorrido: es el único gesto decorativo de la app.
- El recorrido es un stepper vertical, porque sí es una secuencia. El paso actual lleva texto de estado; los demás solo su nombre.
- La acción siguiente según el estado:
  - Solicitada: "Esperando al dueño" (contador hasta el vencimiento) y "Cancelar reserva" secundario.
  - Confirmada sin pago: dirección exacta con "Abrir en Maps", QR del dueño grande (tocar para pantalla completa con brillo al máximo si la plataforma lo permite) y "Subir comprobante".
  - Comprobante enviado: "El dueño está revisando tu comprobante."
  - Comprobante rechazado: alerta `danger` "El dueño no reconoció el pago. Revisa el monto y sube otro comprobante." y "Subir otro comprobante".
  - Pago aceptado, dentro de la ventana: "Llegué, marcar entrada". Fuera de la ventana: el botón deshabilitado con el motivo escrito ("Disponible desde las 13:45").
  - Estacionado: tiempo transcurrido y "Salir, marcar salida".
  - Con exceso: "Te pasaste 25 min. Exceso: Bs 3,00", QR y "Subir comprobante del exceso".
  - Finalizada: resumen con total final.
- Subir comprobante: hoja con "Tomar foto" y "Elegir de la galería", vista previa, "Enviar comprobante". Al terminar: "Comprobante enviado".

### Cuenta

Correo, "Cerrar sesión", versión de la app y un texto breve: "Parkos conecta conductores con dueños de espacios. Los pagos van directo al dueño."

## Vocabulario (una acción, un nombre)

| Acción         | Botón                  | Confirmación        |
| -------------- | ---------------------- | ------------------- |
| Pedir un lugar | Reservar               | Reserva enviada     |
| Anular         | Cancelar reserva       | Reserva cancelada   |
| Pagar          | Subir comprobante      | Comprobante enviado |
| Llegar         | Llegué, marcar entrada | Entrada marcada     |
| Irse           | Salir, marcar salida   | Salida marcada      |

Errores 409 por código, sin disculpas y con la salida: `booking_unavailable` "Ese horario ya no está libre. Elige otra hora."; `too_far` "Estás a más de 200 m del lugar. Acércate y vuelve a intentar."; `low_accuracy` "El GPS no es preciso todavía. Sal al aire libre y espera unos segundos."; `too_early` "Puedes marcar la entrada desde las HH:MM."; `payment_not_accepted` "El dueño aún no aceptó tu pago."; `payment_qr_missing` "El dueño todavía no cargó su QR. Te avisaremos cuando esté." (sin aviso real en este lote: dilo como "Vuelve a revisar en unos minutos."). Sin red: "Sin conexión. Revisa tus datos o Wi-Fi." con "Reintentar".

## Calidad mínima

- Estados de carga con esqueletos de la forma del contenido, no spinners a pantalla completa.
- Movimiento: solo el cambio de paso del pase (el punto avanza) y la apertura de hojas; respeta "reducir movimiento".
- Objetivos táctiles ≥ 44 px, `accessibilityLabel` y `accessibilityRole` en todo control, orden de lectura lógico, tamaño de fuente del sistema respetado sin romper el diseño.
- Capturas de Buscar, Detalle, Reserva confirmada con QR y Reserva con exceso, en claro y oscuro, adjuntas en el HANDOFF.
