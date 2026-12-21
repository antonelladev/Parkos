# HANDOFF — M-L5 · claude/publicar-web-y-apk

Código escrito por Claude.

- Portada nueva (`apps/web/app/page.tsx`, `landing.css`) según la dirección D7. Imagen fija del video aprobado, retocada para quitar emblemas de marca. El texto solo describe funciones que existen; se omitieron modo sin conexión, sensores y barreras.
- La web reenvía `/v1/*` al API.
- App: `react-native-maps` reemplazado por MapLibre + OpenFreeMap (`src/ParkMap.tsx`), porque en una APK el mapa de Google exige clave. Ya no abre en Expo Go. Icono propio.
- APK por GitHub Actions. Ver `docs/DEPLOY.md`.
- Supabase `parkos-demo`: migraciones `20261224` a `20261227` aplicadas con el conector; la base no tenía usuarios ni organizaciones.

Verificado en la Mac: formato, contraste, lint 9/9, tipos 12/12, unitarias 83, bundle de Android, expo-doctor 20/20, `expo prebuild`, compilación de la web, portada en Chrome a 1440 y 375 px sin desborde y sin fallos de axe, y `/v1` a través de la web.

Sin verificar: compilación de la APK (la hace GitHub), mapa y app en un teléfono, despliegue en Render, integración y E2E (los corre CI).

Pendiente de la propietaria: pasos 1 a 5 de `docs/DEPLOY.md`. Dominio `parkos.antonella.cloud` después.
