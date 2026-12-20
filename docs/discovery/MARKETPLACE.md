# Parkos Marketplace — app para alquilar parqueos

- Estado: **Aprobada** por la propietaria el 2026-12-20 ("apruebo todo lo que me dijiste… sobre todo lo de react").
- Origen: idea de su padre. En Bolivia cuesta encontrar parqueo; quien tiene un espacio libre lo publica y quien busca lo encuentra y lo alquila. Sirve también para parqueos comerciales.
- Decisión técnica: ADR-0005.

## 1. Encaje con Parkos actual

No se descarta nada. Lo hecho en las Fases 1 y 2 pasa a ser la **oferta comercial** del marketplace.

| Se reusa                                     | Cómo                                                          |
| -------------------------------------------- | ------------------------------------------------------------- |
| API, base de datos, autenticación, auditoría | Mismo monolito modular (ADR-0001); módulo nuevo `marketplace` |
| Organización → instalación → plazas          | Un particular es una organización pequeña con una instalación |
| Motor de tarifas (`packages/domain`)         | Cotiza la reserva y cobra el exceso de tiempo                 |
| Sesiones de entrada y salida                 | El check-in y check-out de la app abren y cierran una sesión  |
| Caja y pagos (QR simulado)                   | Base para pagos integrados en una fase posterior              |
| Mapa en vivo                                 | Los parqueos comerciales publican sus plazas libres (lote L4) |

Lo nuevo: publicaciones (listings), horarios de disponibilidad, reservas, comprobantes de pago, calificaciones y la app Android.

## 2. MVP

**Dueño del espacio**

1. Se registra y verifica su identidad (CI).
2. Publica el espacio: ubicación, fotos, horarios, tipo de vehículo, precio por hora o por día.
3. Recibe reservas y las acepta o rechaza.
4. Confirma que recibió el pago (ve el comprobante).
5. Ve sus ganancias e historial.

**Conductor**

1. Ve un mapa con espacios cerca y filtra por horario, precio y tipo de vehículo.
2. Reserva y ve el precio cotizado con la tarifa del espacio.
3. Paga al QR bancario del dueño y sube el comprobante.
4. Al confirmarse la reserva ve la dirección exacta (antes, solo la zona aproximada).
5. Check-in al llegar (QR pegado en el espacio o GPS) y check-out al salir; el exceso de tiempo se calcula con la misma tarifa.
6. Califica al dueño y el dueño al conductor.

**Pago en el MVP:** Parkos **no custodia dinero**. El conductor paga al QR del dueño y sube el comprobante; el dueño confirma. Evita regulación de ASFI al inicio. Pagos integrados con comisión llegan después.

## 3. App Android (APK)

- **Expo (React Native) en TypeScript**, en `apps/mobile` del monorepo. Comparte `packages/contracts` y `packages/domain` con el API.
- Mapa y GPS con librerías de Expo; versiones exactas se fijan con Context7 al iniciar el lote L2.
- APK compilada gratis (en la Mac con Android Studio o con el plan gratuito de Expo) e instalada directo para un piloto cerrado.
- Play Store después: cuenta de desarrollador de US$ 25 una sola vez, solo con aprobación de la propietaria.
- La web (Next.js) sigue siendo la consola de operadores y el panel de administración.

## 4. Detección física (fase posterior)

Encaja con lo ya previsto: MQTT (Fase 6) y worker de Python (Fase 7). Costos **estimados** por espacio, a confirmar con cotización real:

| Opción                                            | Costo aproximado                               | Nota                                  |
| ------------------------------------------------- | ---------------------------------------------- | ------------------------------------- |
| Sin hardware: check-in por app, GPS y foto        | US$ 0                                          | Suficiente para el MVP                |
| Sensor ESP32 ultrasónico o magnético por WiFi     | US$ 15–30                                      | Bueno para garajes particulares       |
| Cámara con Raspberry Pi y Python (OpenCV, placas) | US$ 120–200 por cámara (cubre varios espacios) | Bueno para parqueos con varias plazas |
| Sensores comerciales LoRaWAN                      | US$ 50–100 cada uno + gateway ~US$ 200         | Para despliegues grandes              |

Flujo: dispositivo → script Python → MQTT → API (`/v1/devices/...` firmado) → la plaza cambia de estado. Todo dispositivo de prueba se rotula como simulado.

## 5. Riesgos en Bolivia

- **Pagos:** el QR interbancario es el medio dominante. Cobrar y retener dinero de terceros puede requerir regulación de ASFI; por eso el MVP no custodia fondos. Cobrar comisión implica facturar ante el SIN.
- **Confianza:** verificación de identidad, fotos reales, calificaciones, reglas claras ante daño o robo, canal de disputas.
- **Legal:** muchos condominios (propiedad horizontal) prohíben alquilar garajes a terceros; términos de uso que limiten la responsabilidad de Parkos; permisos municipales de parqueos comerciales; protección de datos (ubicación exacta solo tras reserva confirmada).
- **Mercado:** sin oferta inicial la app está vacía. Arrancar en una zona piloto y sumar los parqueos comerciales (L4) desde el principio.

## 6. Plan en lotes

| Lote  | Contenido                                                                             | Depende de |
| ----- | ------------------------------------------------------------------------------------- | ---------- |
| L0    | 10 entrevistas (dueños y conductores) y zona piloto. Cubre D8                         | —          |
| L1    | API: publicaciones, disponibilidad, búsqueda, reservas con cotización                 | —          |
| L2    | App del conductor: mapa, reserva, comprobante de pago, check-in y check-out           | L1         |
| L3    | App del dueño: publicar con fotos, aceptar reservas, confirmar pagos, ganancias       | L1         |
| L4    | Parqueos comerciales de Parkos visibles en la app con disponibilidad del mapa en vivo | L1         |
| L5    | APK para piloto cerrado                                                               | L2, L3     |
| L6    | Prototipo de sensor o cámara con Python y MQTT                                        | L5         |
| Luego | Pagos integrados con comisión, Play Store                                             | L5         |

Paquetes: `docs/codex/tasks/M-L1.md`, `docs/codex/tasks/M-L2.md` y `docs/codex/tasks/M-L3.md` (diseño en `docs/design/MOBILE_OWNER.md`).
