# HANDOFF — M-L3 · codex/M-L3-owner-app

## Decisiones del 20 de diciembre

- Excepción acotada a AGENTS.md. driver_profiles es global como idempotency_keys. Solo el titular lee y escribe su perfil vía API. El dueño recibe una proyección de su reserva y completedVisits cuenta salidas del conductor en cualquier organización sin revelar filas, identificadores ni otros datos externos.
- El conductor DEMO solicita solo vía script local. La reserva es DEMO incluso en una publicación real. Sus pagos se separan en demo y nunca suman como ganancias reales.

## Implementación y evidencia

Migración aditiva 20261226000000_owner.sql aplicada con `pnpm exec supabase migration up` en 127.0.0.1:54322. El primer intento rechazó la declaración de position en RETURNS TABLE. Corregida antes de aplicar. No se reinició la base. La migración no borra filas y no se hizo un recuento anterior. Prueba SQL con rol authenticated de perfil, organización, instalación, publicación y alta y baja de foto completada con rollback. Build de API y dependencias 4/4.

API, contratos y Drizzle incorporan perfiles, fotos, bandeja y ganancias. El cambio en hardening.ts permite 201 idempotente en DELETE de foto sin cambiar otros DELETE. La app usa el paquete interno domain para la vista previa. No se añadieron dependencias externas. DEMO usa app_metadata de Auth administrado localmente. Cobros por revisión manual del comprobante, sin transferencia de fondos por Parkos.

## Recorrido pendiente en Expo Go SDK 58

Desde la raíz ejecutar `. .corepack/env.sh` antes de cada comando pnpm. Usar la IP LAN de la Mac para la app y la clave pública local de Supabase. No poner la clave de servicio en Expo.

1. Compilar con `pnpm exec turbo run build --filter=@parkos/api`. En apps/api ejecutar `HOST=0.0.0.0 PORT=3013 node --env-file=../../.env.example dist/server.js`. Con Supabase ya activo, desde la raíz usar `EXPO_PUBLIC_API_URL=http://IP_DE_LA_MAC:3013 pnpm --filter @parkos/mobile exec expo start --lan --port 8093` con la URL LAN de Supabase en apps/mobile/.env.
2. Abrir Expo Go y entrar con una cuenta nueva. En Cuenta elegir Soy dueño. Publicar desde Espacios, cambiar el nombre de organización, mover el mapa, escribir la dirección, añadir fotos y elegir portada. Guardar y retomar el borrador. Completar detalles, horarios que incluyan las dos horas de prueba, precio y QR. Revisar y publicar. Pausar y reanudar.
3. Desde otra cuenta buscar cerca, ver las fotos, reservar y completar el perfil en la hoja. Revisar en Solicitudes que la placa sea visible y el teléfono solo después de confirmar. Subir un comprobante de prueba y ensayar rechazo, reenvío y aceptación en una publicación DEMO. Revisar Ganancias y sus periodos.
4. Para la bandeja local usar `pnpm exec node scripts/market-demo.mjs --driver-profile` y después `pnpm exec node scripts/market-demo.mjs --request ID_PUBLICACION` con el id de GET listings del dueño. Puerto local 3013 por defecto. La reserva ocupa una plaza desde la próxima media hora durante dos horas. No pagar. Comprobar que aparezca DEMO y probar rechazo o vencimiento.
5. Alternar tema claro y oscuro y comprobar TalkBack, contador, ampliación de comprobantes, cambio de organización y persistencia del modo al reiniciar.

Sin teléfono ni capturas. El bundle no verifica permisos, mapas, navegación, cámara, gestos o publicación desde Expo Go. Un borrador local por usuario y organización en SecureStore. Conserva referencias de imágenes en caché hasta subirlas. Si Android las limpia se deben elegir otra vez. Los pasos de publicación usan rutas separadas y pueden dejar recursos parciales hasta retomar. El SDK no se probó en dispositivo.

### Verificación única del 20 de diciembre de 2026

Se cargó `. .corepack/env.sh` antes de cada comando pnpm. Node 24.18.0, el proyecto declara 26.x.

| Comando                                                            | Resultado de la corrida                                                                                                       |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`                                                | Pasó, 0 archivos con diferencias.                                                                                             |
| `pnpm lint`                                                        | Pasó, 9/9 tareas.                                                                                                             |
| `pnpm typecheck`                                                   | Falló, 10/12 tareas completadas, 1 error TS2322 en Tabs.                                                                      |
| `pnpm test`                                                        | Pasó, 77/77 pruebas en 19 archivos, 17 de móvil.                                                                              |
| `pnpm test:integration`                                            | Falló, 4/7 tareas completadas (builds), 1/1 prueba del API falló al obtener credenciales. Sin resultado final de DB y worker. |
| `pnpm --filter @parkos/mobile exec expo export --platform android` | Pasó, 1 bundle Hermes de 3,8 MB en dist.                                                                                      |
| `npx expo-doctor` en apps/mobile                                   | Falló, 19/20 controles. Falló la comprobación de versiones.                                                                   |

Después de la corrida se quitó initialRouteName de Tabs, que Expo Router no admite como prop. Supabase status fallaba por EPERM al escribir telemetría en ~/.supabase. Se verificó status con SUPABASE_TELEMETRY_DISABLED=1 y se incorporó al script y a la prueba. El diagnóstico separado expo install --check reprodujo EPERM en ~/.expo/native-modules-cache y con HOME temporal indicó dependencias al día. Los siete comandos no se repitieron. Los resultados corresponden al código previo a estos ajustes y a la corrección SQL de ganancias.

Prueba manual local con Auth y API en 3013, sin teléfono. Se dejaron tres publicaciones DEMO, una solicitud confirmada y un comprobante DEMO aceptado. Alta, lectura pública y baja de foto devolvieron 201, 200 y 201. Ganancias dio inicialmente 500 por el alias SQL day. Tras corregirlo y recompilar el API, GET earnings devolvió 200, un pago de 2000 centavos DEMO y 0 reales. Se cerró el servidor temporal. Quedan sin verificar la suite completa de integración, la solicitud DEMO en publicación real y el recorrido en Android.
