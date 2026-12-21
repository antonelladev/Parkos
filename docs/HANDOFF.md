# HANDOFF — Ingreso y mapa de la portada · claude/ingreso-y-mapa

Código escrito por Claude.

- Portada: se quitó el cuadro «Así se ve tu parqueo» y se agregó, bajo el hero, una vista aérea interactiva (`apps/web/app/lot.tsx`). Datos **simulados**, rotulados en pantalla. No hay cámaras, lectura automática de placas ni barreras.
- Portada: video de la propietaria en bucle de ida y vuelta (`public/hero.mp4`, sin audio), con pausa e imagen fija si se pide movimiento reducido. Muestra el emblema de Mercedes: cambiar antes del lanzamiento comercial.
- Mapa de la portada: tocar una plaza verde trae un auto que se estaciona; tocar una ocupada lo hace salir. Sin precios ni registro en esa sección, por pedido de la propietaria.
- El mapa abre en Santa Cruz si no hay ubicación del teléfono (`src/location.ts`); publicar tiene «Usar mi ubicación» y su paso de mapa no se desplaza (`Page fixed`), porque la página robaba el gesto.
- App: bienvenida, inicio de sesión y registro en pantallas separadas (`src/Access.tsx`). Sin ver en un teléfono.
- Ingreso: la web y la app explican el motivo real del rechazo (`authMessage` en `packages/contracts`).
- App: `kind` se muestra como «Parqueo» (marcador cuadrado con «P») o «Particular», y se puede filtrar por tipo. No cambia la base ni el API.
- El API corre dentro de la web (`apps/web/lib/backend.ts`, `app/v1/[...path]/route.ts`). Con el pooler en el puerto 6543 no se usan sentencias preparadas.
- AWS Amplify, app `parkos`: producción en `parkos.amplify.app`; dominio `parkos.antonella.cloud` con dos CNAME en Cloudflare. Render se retiró del repo.
- APK: fallaba porque los paquetes del repo no se compilaban antes de Gradle. Corregido en el workflow; los errores quedan visibles en su resumen.

Verificado en la Mac: formato, lint, tipos, 83 pruebas unitarias, portada en Chrome a 1440 y 375 px sin desborde y sin fallos de axe. En AWS: portada, ingreso y registro responden 200, el video corre y repite, y `/v1/me` sin sesión responde 401 (configuración completa).

Sin verificar: una cuenta y una reserva reales en producción, app en un teléfono, integración y E2E (los corre CI en el PR).

Pendiente de la propietaria: en Supabase, encender el proveedor Email y apagar solo «Confirm email» (al revisar, el proveedor estaba apagado y nadie podía entrar).
