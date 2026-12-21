# Demo pública (gratis)

Decisión D4 (2026-12-20): opción **Gratis**. Ver ADR-0004.

| Pieza                        | Dónde                                                                           | Costo |
| ---------------------------- | ------------------------------------------------------------------------------- | ----- |
| Base de datos y usuarios     | Supabase, proyecto `parkos-demo` (`dnpcyabskvdjftzrrudm`), São Paulo, plan Free | US$ 0 |
| Web + API (un solo servicio) | Render, servicio `parkos-demo` (`render.yaml`), plan Free                       | US$ 0 |
| Dirección                    | `parkos.antonella.cloud` (Cloudflare)                                           | US$ 0 |

Límites aceptados: el servicio se duerme tras 15 minutos sin visitas (primera carga ~1 minuto) y la base se pausa tras 7 días sin uso (se reactiva desde el panel de Supabase). El worker del outbox no corre en la demo: los eventos quedan pendientes.

El API escucha solo en `127.0.0.1:3001` dentro del servicio. La web reenvía `/v1/*` al API para que la app móvil use la misma dirección (`apps/web/next.config.ts`). Pagos QR: proveedor simulado y rotulado (`NODE_ENV=demo` para el API).

## Pasos de la propietaria (una sola vez)

1. **Supabase → SQL Editor** del proyecto `parkos-demo`: `alter role parkos_api password 'UNA-CONTRASEÑA-LARGA';` (elegirla y guardarla en el gestor de contraseñas; no pegarla en el chat ni en el repo).
2. **Supabase → Authentication → Sign In / Providers → Email**: desactivar "Confirm email" (la demo usa correos ficticios).
3. **Supabase → Project Settings → Data API**: desactivar la API de datos (segunda capa; la política `api_only` ya cierra las tablas).
4. **Render**: crear cuenta gratuita con GitHub, dar acceso al repo `parkos`, **New → Blueprint** y elegir el repo. En `DATABASE_URL` pegar:
   `postgresql://parkos_api.dnpcyabskvdjftzrrudm:UNA-CONTRASEÑA-LARGA@HOST:5432/postgres`
   donde `HOST` es el del "Session pooler" (Supabase → Connect).
5. Cuando Render muestre la dirección `https://….onrender.com`, ponerla en **Supabase → Authentication → URL Configuration → Site URL**.

## Base de datos

Las migraciones de `supabase/migrations/` se aplicaron el 2026-12-20 con el conector de Supabase (sin datos). Las siguientes se aplican igual, en orden, nunca con reset. El 2026-12-20 se aplicaron también `20261224` a `20261227`.

## APK de prueba

`.github/workflows/apk.yml` la compila gratis en GitHub Actions. En un PR solo comprueba que compile. Al fusionar en `main` la deja en `https://github.com/antonelladev/parkos/releases/download/apk/parkos.apk`, enlace que usa la portada (requiere que el repo sea público).

- Usa `https://parkos-demo.onrender.com`. Si Render asigna otra dirección, guardarla en GitHub → Settings → Secrets and variables → Actions → Variables → `PARKOS_PUBLIC_URL` y volver a ejecutar el workflow.
- Firmada con la clave de pruebas de la plantilla de Expo. No sirve para Google Play.
- El mapa usa MapLibre con OpenFreeMap (sin clave ni costo). Por eso la app **ya no abre en Expo Go**; se prueba con la APK.
