# HANDOFF — M-L2 · App del conductor

2026-12-20 · Rama `codex/M-L2-driver-app`. Implementado por Codex en dos rondas (lote, y después diseño y pendientes del M-L1) y verificado en la Mac de la propietaria. Sin PR todavía. El traspaso del M-L1 está en el historial de git.

## Implementado

- **Base de datos:** una migración aditiva, `20261225000000_driver.sql`: `payment_qr_codes`, `booking_payments`, columnas de visita en `bookings`, RLS forzado con `api_only`, transiciones por trigger y eventos nuevos. Crea el pago pendiente de las reservas que ya estaban confirmadas.
- **API:** QR del dueño, comprobantes, aceptar o rechazar pagos, check-in, check-out con exceso, `space_reserved` en mostrador y simulador, y `HOST` configurable.
- **Pendientes del M-L1:** `own_listing` para cualquier miembro, actor de sistema en `booking.expired` (UUID de ceros y `actor: system`), vencimiento perezoso y paginación por cursor.
- **App `apps/mobile`:** acceso, Buscar, lugar, Reservas, pase con stepper y Cuenta, según `docs/design/MOBILE_DRIVER.md`.
- **`scripts/market-demo.mjs`:** siembra y aprobación DEMO, solo contra el API local. `PARKOS_API_URL` permite usar otro puerto local.

## Verificación en la Mac (Node 24.18; el proyecto fija Node 26)

| Comando                                                            | Resultado                                                   |
| ------------------------------------------------------------------ | ----------------------------------------------------------- |
| `supabase migration up` (base local con datos)                     | Correcto, sin pérdida de filas                              |
| `pnpm format:check`                                                | Correcto                                                    |
| `turbo run lint typecheck test` (equivale a los tres `pnpm`)       | 27 tareas correctas; 73 unitarias                           |
| `pnpm test:integration`                                            | db 7/7, worker 4/4; api falló en la primera corrida         |
| `pnpm --filter @parkos/api test:integration`, tras la corrección   | 1/1                                                         |
| `pnpm --filter @parkos/mobile exec expo export --platform android` | Bundle Hermes de 3,8 MB                                     |
| `npx expo-doctor` en `apps/mobile`                                 | 20/20                                                       |
| `node --test packages/db/integration/marketplace.container.ts`     | 2/2, migración sobre datos del M-L1 en un contenedor aparte |

- **Filas:** antes y después de migrar solo cambian las dos tablas nuevas, vacías, y el registro de migraciones (9 a 10). La base no tenía reservas.
- **Fallo corregido:** la paginación perdía los microsegundos del cursor (el controlador lo convertía a milisegundos) y omitía reservas. Se corrigió en `marketplace.ts` y se repitieron lint, tipos, unitarias e integración del API, y el formato. No se repitieron las pruebas de los otros paquetes.
- **Prueba rápida por HTTP**, con el API nuevo en un puerto aparte: siembra, búsqueda (3 resultados sin dirección exacta), reserva de Bs 6,00, QR bloqueado antes de confirmar, confirmación, QR y dirección visibles, entrada rechazada sin pago y lejos del lugar, comprobante, aceptación, entrada y salida. El exceso quedó en cero; el caso con exceso lo cubre la integración.
- La prueba dejó en la base local un dueño DEMO con 3 publicaciones, un conductor DEMO y una reserva.

## Prueba en un teléfono (Expo Go, Android 14)

La propietaria buscó, reservó y subió un comprobante (JPEG de 19 KB) desde su teléfono. El dueño DEMO confirmó y aceptó el pago con `market-demo.mjs --approve`. Correcciones en `codex/M-L2-fix-arranque`:

- **Caída al mostrar precios** (`TypeError: Cannot convert BigInt to number`): Hermes no acepta `BigInt` en `Intl.NumberFormat`. Node sí, por eso las pruebas no lo detectaban. Ahora hay una prueba que imita esa limitación. Confirmado en el teléfono.
- **Pantalla de error** con "Reintentar" en la raíz de la app. No se probó provocando un fallo en el teléfono.
- **Franja vacía** entre la lista y las pestañas: el borde inferior se reservaba dos veces. Falta confirmarlo en el teléfono.

Comprobaciones de `apps/mobile` tras los cambios: formato, lint y tipos correctos, 14/14 pruebas.

## No ejecutado

- `pnpm test:e2e` y `pnpm build`.
- **Capturas para el repositorio:** Buscar, Detalle, Reserva con QR y Reserva con exceso, en claro y oscuro.
- **En el teléfono:** entrada, salida y exceso, cancelar, hoja arrastrable, fuentes grandes y TalkBack.

## Abrir la app en Expo Go

Con el teléfono y la Mac en la misma red Wi-Fi de confianza, y Expo Go para SDK 58 instalado.

1. En la raíz, `. .corepack/env.sh`. Detener el API anterior si ocupa el puerto 3001 y arrancar con `HOST=0.0.0.0 pnpm dev`.
2. Copiar `apps/mobile/.env.example` a `apps/mobile/.env`. Usar `http://<IP_DE_LA_MAC>:3001` para el API, `http://<IP_DE_LA_MAC>:54321` para Supabase y la clave pública local (`pnpm exec supabase status`). Nunca la clave de servicio. La IP se ve con `ipconfig getifaddr en0`.
3. `pnpm --filter @parkos/mobile exec expo start --lan` y escanear el código con Expo Go.
   Si el API y la web salieron del mismo `pnpm dev`, detener uno cierra los dos. Para no tocarlos, compilar con `pnpm exec turbo run build --filter=@parkos/api...`, arrancar en `apps/api` con `HOST=0.0.0.0 PORT=3002 node --env-file=../../.env.example dist/server.js`, y usar el 3002 en `.env` y `PARKOS_API_URL=http://127.0.0.1:3002` con el script DEMO.
4. `pnpm exec node scripts/market-demo.mjs --near <lat,lng>` con la ubicación de prueba. Tras reservar, y otra vez tras subir el comprobante, ejecutar el mismo script con `--approve` y actualizar la pantalla.

## Desviaciones y decisiones

- React Native 0.88.2 en lugar de 0.89: es la versión que Expo 58.1.4 declara compatible. `pnpm peers check` señala dos diferencias transitivas (metro-config y React DOM).
- Se agregaron `expo-font` y `@expo-google-fonts`, que pide el diseño.
- El QR se amplía sin subir el brillo: las librerías permitidas no lo ofrecen.
- El vencimiento se muestra siempre en las lecturas, pero se guarda en la siguiente reserva de la instalación.
- La reserva sigue `confirmed` tras la salida, para poder pagar el exceso. No se puede cancelar después de entrar.
- Sin plaza explícita, el mostrador registra la entrada sin asignar plaza, como antes.

## Riesgos para la revisión

- Las imágenes se validan por firma PNG/JPEG, no por su contenido completo.
- Los comprobantes quedan en la base sin política de retención.
- La app no avisa cuando el dueño decide: hay que actualizar a mano.
- La ubicación del check-in la declara el teléfono y se puede falsear.
- La prueba de Testcontainers no corre en `pnpm test:integration` ni en la CI. Con red y Docker:

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" @testcontainers/postgresql
NODE_PATH="$deps/node_modules" node --test packages/db/integration/marketplace.container.ts
```
