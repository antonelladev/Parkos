# HANDOFF — Mapa en vivo y AWS · claude/mapa-en-vivo

Código escrito por Claude.

- Portada: se quitó el cuadro «Así se ve tu parqueo» y se agregó, bajo el hero, una vista aérea interactiva (`apps/web/app/lot.tsx`). Datos **simulados**, rotulados en pantalla. No hay cámaras, lectura automática de placas ni barreras.
- App: `kind` se muestra como «Parqueo» (marcador cuadrado con «P») o «Particular», y se puede filtrar por tipo. No cambia la base ni el API.
- El API corre dentro de la web (`apps/web/lib/backend.ts`, `app/v1/[...path]/route.ts`). Con el pooler en el puerto 6543 no se usan sentencias preparadas.
- AWS Amplify, app `parkos`: producción en `parkos.amplify.app`; dominio `parkos.antonella.cloud` con dos CNAME en Cloudflare. Render se retiró del repo.
- APK: el fallo de compilación se investiga con los errores visibles en el resumen del workflow.

Verificado en la Mac: formato, lint, tipos, 83 pruebas unitarias, portada en Chrome a 1440 y 375 px sin desborde y sin fallos de axe. En AWS: portada, ingreso y registro responden 200.

Sin verificar: `/v1` contra la base de Supabase (responde 503 hasta guardar `DATABASE_URL`), app en un teléfono, integración y E2E (los corre CI en el PR).

Pendiente de la propietaria: `docs/DEPLOY.md`.
