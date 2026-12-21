# Demo pública (gratis)

Decisión D4 actualizada el 2026-12-20: la web va en **AWS Amplify**, igual que Nectar. Reemplaza a Render.

| Pieza                    | Dónde                                                                           |
| ------------------------ | ------------------------------------------------------------------------------- |
| Base de datos y usuarios | Supabase, proyecto `parkos-demo` (`dnpcyabskvdjftzrrudm`), São Paulo, plan Free |
| Web + API                | AWS Amplify Gen 3, app `parkos`, región us-east-2 (`apps/web/amplify.jsonc`)    |
| Dirección                | `parkos.antonella.cloud` (CNAME en Cloudflare a `parkos.amplify.app`)           |

El API corre dentro de la web: `/v1/*` lo atiende `apps/web/app/v1/[...path]/route.ts` con `apps/web/lib/backend.ts`. Si se define `PARKOS_API_URL`, la web llama a un API externo (así trabaja el entorno local). Pagos QR: proveedor simulado y rotulado (`NODE_ENV: 'demo'`).

Límites: la base se pausa tras 7 días sin uso (se reactiva desde Supabase). El worker del outbox no corre en la demo. Cuerpo máximo por petición: 6 MB.

## Pasos de la propietaria (una sola vez)

1. En la terminal, desde la carpeta del repo: `bash scripts/amplify-secret.sh`. Crea la contraseña de la base, la guarda como secreto en AWS y abre Supabase. Allí pegar (Cmd+V) y pulsar **Run**; después volver a la terminal y pulsar Enter para publicar de nuevo. La contraseña no se muestra ni se guarda en el disco.
2. **Supabase → Authentication → Sign In / Providers**: en la sección **User Signups**, apagar "Confirm email" (la demo usa correos ficticios) y guardar. El proveedor **Email**, más abajo, debe quedar encendido: sin él nadie puede entrar ni crear cuenta.
3. **Supabase → Authentication → URL Configuration → Site URL**: `https://parkos.antonella.cloud`.
4. **Supabase → Project Settings → Data API**: desactivar la API de datos (segunda capa; la política `api_only` ya cierra las tablas).

Un secreto nuevo solo entra en vigor con el siguiente despliegue.

## Desplegar

Desde la raíz del repo (sin `-e production` va a una vista previa):

```bash
aws amplifygen3 deploy --filter apps/web -e production
```

La instalación usa `node_modules` plano (`pnpm_config_node_linker=hoisted`) porque el empaquetador de Amplify no admite los enlaces de pnpm. Los comandos guardados en la app mandan sobre `amplify.jsonc`; si cambian, actualizarlos también con `aws amplifygen3 app edit`.

## Base de datos

Las migraciones de `supabase/migrations/` se aplicaron el 2026-12-20 con el conector de Supabase, hasta `20261227`. Las siguientes se aplican igual, en orden, nunca con reset.

## APK de prueba

`.github/workflows/apk.yml` la compila gratis en GitHub Actions. En un PR o una rama `claude/**` solo comprueba que compile. Al fusionar en `main` la deja en `https://github.com/antonelladev/parkos/releases/download/apk/parkos.apk`, enlace que usa la portada (requiere que el repo sea público).

- Usa `https://parkos.antonella.cloud`. Se puede cambiar con la variable `PARKOS_PUBLIC_URL` del repo en GitHub.
- Firmada con la clave de pruebas de la plantilla de Expo. No sirve para Google Play.
- El mapa usa MapLibre con OpenFreeMap (sin clave ni costo). La app no abre en Expo Go.
