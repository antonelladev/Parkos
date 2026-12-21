# HANDOFF — M-L4 · claude/M-L4-commercial-lots

Los estacionamientos que ya se operan en la web pueden aparecer en la búsqueda del conductor con sus plazas libres del momento.

- Web: sección «Publicar» (propietario y administrador). Nombre, dirección, ubicación, vehículos, horario y QR de cobro. Repetir un envío fallido retoma sin duplicar. Desmarcar un vehículo pausa su publicación.
- App: «parqueo comercial · 7 de 12 libres ahora» en lista y detalle, y «7 libres» en el pin. Se actualiza cada 30 s con la pantalla a la vista. Si falla la actualización, el conteo se oculta.
- Migración `20261227000000_commercial.sql`, aditiva. Aplicada en la Mac con `supabase migration up`, sin cambio en el número de filas. Respaldo previo en `parkos-backups/2026-12-20-antes-M-L4/`, fuera del repo.
- Las solicitudes y comprobantes se deciden en la app, modo «Soy dueño». La web no tiene bandeja.
- La ubicación exacta sigue oculta hasta confirmar, también en los comerciales.
- Datos de prueba: `pnpm exec node scripts/market-demo.mjs --near lat,lng --commercial` crea «DEMO Parqueo Central» con 12 plazas y 5 entradas simuladas.

Verificación en la Mac (Node 24.18, el proyecto declara 26.x): formato, lint 9/9, tipos 12/12, unitarias 81, integración de db 9, worker 4 y api 1, bundle de Android y expo-doctor 20/20. Página «Publicar» recorrida en Chrome con API y web de producción locales: publicar, recargar, entrada de un vehículo (de 8 a 7 libres), pausar y volver a publicar; axe sin violaciones. Sin probar en un teléfono. E2E de Playwright no ejecutado en la Mac: lo corre CI.

---

# HANDOFF — M-L3 · codex/M-L3-owner-app

Prueba en Android (Expo Go, 2026-12-20): la propietaria publicó un espacio real desde el modo dueño (ubicación, 1 foto, horarios, precio y QR) y vio en Solicitudes la solicitud del conductor DEMO con nombre y placa; dijo que se ve bien. Sin probar en teléfono: decisión de comprobantes, Ganancias con datos y TalkBack. Nota: `market-demo.mjs --request` pide 2 h desde la próxima media hora y falla con `booking_unavailable` fuera del horario publicado.

## Decisiones del 20 de diciembre

- Excepción acotada a AGENTS.md. driver_profiles es global como idempotency_keys. Solo el titular lee y escribe su perfil vía API. El dueño recibe una proyección de su reserva y completedVisits cuenta salidas del conductor en cualquier organización sin revelar filas, identificadores ni otros datos externos.
- El conductor DEMO solicita solo vía script local. La reserva es DEMO incluso en una publicación real. Sus pagos se separan en demo y nunca suman como ganancias reales.

## Implementación y evidencia

Migración aditiva 20261226000000_owner.sql aplicada con `pnpm exec supabase migration up` en 127.0.0.1:54322. El primer intento rechazó la declaración de position en RETURNS TABLE. Corregida antes de aplicar. No se reinició la base. Antes de lanzar a Codex se guardó un recuento de filas y un respaldo (`parkos-backups/2026-12-20-antes-M-L3/`, fuera del repo). Tras migrar y probar ninguna tabla perdió filas; las nuevas tienen driver_profiles 1 y listing_photos 0. Prueba SQL con rol authenticated de perfil, organización, instalación, publicación y alta y baja de foto completada con rollback. Build de API y dependencias 4/4.

API, contratos y Drizzle incorporan perfiles, fotos, bandeja y ganancias. El cambio en hardening.ts permite 201 idempotente en DELETE de foto sin cambiar otros DELETE. La app usa el paquete interno domain para la vista previa. No se añadieron dependencias externas. DEMO usa app_metadata de Auth administrado localmente. Cobros por revisión manual del comprobante, sin transferencia de fondos por Parkos.

## Recorrido pendiente en Expo Go SDK 58

Desde la raíz ejecutar `. .corepack/env.sh` antes de cada comando pnpm. Usar la IP LAN de la Mac para la app y la clave pública local de Supabase. No poner la clave de servicio en Expo.

1. Compilar con `pnpm exec turbo run build --filter=@parkos/api`. En apps/api ejecutar `HOST=0.0.0.0 PORT=3013 node --env-file=../../.env.example dist/server.js`. Con Supabase ya activo, desde la raíz usar `EXPO_PUBLIC_API_URL=http://IP_DE_LA_MAC:3013 pnpm --filter @parkos/mobile exec expo start --lan --port 8093` con la URL LAN de Supabase en apps/mobile/.env.
2. Abrir Expo Go y entrar con una cuenta nueva. En Cuenta elegir Soy dueño. Publicar desde Espacios, cambiar el nombre de organización, mover el mapa, escribir la dirección, añadir fotos y elegir portada. Guardar y retomar el borrador. Completar detalles, horarios que incluyan las dos horas de prueba, precio y QR. Revisar y publicar. Pausar y reanudar.
3. Desde otra cuenta buscar cerca, ver las fotos, reservar y completar el perfil en la hoja. Revisar en Solicitudes que la placa sea visible y el teléfono solo después de confirmar. Subir un comprobante de prueba y ensayar rechazo, reenvío y aceptación en una publicación DEMO. Revisar Ganancias y sus periodos.
4. Para la bandeja local usar `pnpm exec node scripts/market-demo.mjs --driver-profile` y después `pnpm exec node scripts/market-demo.mjs --request ID_PUBLICACION` con el id de GET listings del dueño. Puerto local 3013 por defecto; para otro API usar `PARKOS_API_URL=http://127.0.0.1:PUERTO`. La reserva ocupa una plaza desde la próxima media hora durante dos horas. No pagar. Comprobar que aparezca DEMO y probar rechazo o vencimiento.
5. Alternar tema claro y oscuro y comprobar TalkBack, contador, ampliación de comprobantes, cambio de organización y persistencia del modo al reiniciar.

Sin teléfono ni capturas. El bundle no verifica permisos, mapas, navegación, cámara, gestos o publicación desde Expo Go. Un borrador local por usuario y organización en SecureStore. Conserva referencias de imágenes en caché hasta subirlas. Si Android las limpia se deben elegir otra vez. Los pasos de publicación usan rutas separadas y pueden dejar recursos parciales hasta retomar. El SDK no se probó en dispositivo.

### Verificación final del 20 de diciembre de 2026

Una corrida de los siete comandos sobre los commits finales, fuera del sandbox de Codex (la corrida dentro del sandbox falló por permisos en `~/.supabase` y `~/.expo` y por un error de tipos ya corregido). `. .corepack/env.sh` antes de cada comando. Node 24.18.0; el proyecto declara 26.x.

| Comando                                                            | Resultado                                                              |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| `pnpm format:check`                                                | Pasó                                                                   |
| `pnpm lint`                                                        | Pasó, 9/9                                                              |
| `pnpm typecheck`                                                   | Pasó, 12/12                                                            |
| `pnpm test`                                                        | Pasó, 77 pruebas (mobile 17, api 21, web 29, domain 6, ui 2, worker 2) |
| `pnpm test:integration`                                            | Pasó, 7/7 tareas (db 8, worker 4, api 1)                               |
| `pnpm --filter @parkos/mobile exec expo export --platform android` | Pasó, bundle Hermes de 3,8 MB                                          |
| `npx expo-doctor` en apps/mobile                                   | Pasó, 20/20                                                            |

Los commits los hizo la sesión de Claude en la Mac con la lista exacta que dejó Codex (su sandbox no puede escribir en `.git`). Revisión de Claude: migración, rutas nuevas, privacidad del teléfono, fotos solo de publicadas y ganancias; sin hallazgos bloqueantes.

Prueba manual local con Auth y API en 3013, sin teléfono. Se dejaron tres publicaciones DEMO, una solicitud confirmada y un comprobante DEMO aceptado. Alta, lectura pública y baja de foto devolvieron 201, 200 y 201. Ganancias dio inicialmente 500 por el alias SQL day. Tras corregirlo y recompilar el API, GET earnings devolvió 200, un pago de 2000 centavos DEMO y 0 reales. Se cerró el servidor temporal. Quedan sin verificar la suite completa de integración, la solicitud DEMO en publicación real y el recorrido en Android.
