# STATUS — Parkos

_Última actualización: 2026-12-20 · por Claude_

## Fase actual

**Web publicada en AWS (`claude/mapa-en-vivo`, en revisión).** M-L5 fusionado en el PR #23. Portada con vista aérea interactiva (datos simulados y rotulados); la app distingue parqueos y particulares. Falta: apagar «Confirm email» en Supabase, y probar la APK en un teléfono. Ver `docs/HANDOFF.md`.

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

**Fase 2 — Operación diaria completa (lotes 1 a 3 fusionados).** Nuevo frente aprobado: marketplace y app Android (lotes M-L0 a M-L6). Revisión de seguridad y recorrido de un día completo en el PR #14. Sin despliegues ni gastos.

**M-L2 fusionado (#18).** La propietaria buscó, reservó y subió un comprobante en su teléfono con Expo Go. Correcciones en `codex/M-L2-fix-arranque`, por revisar. Falta probar entrada, salida y exceso en el teléfono. Ver `docs/HANDOFF.md`.

## Dónde vive el trabajo

| Qué                            | Dónde                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Repositorio (fuente de verdad) | https://github.com/antonelladev/parkos — rama `main`                                                                   |
| Clon de trabajo de Codex       | Mac de la propietaria: `~/Documents/Claude Antonella Dev/parkos` (pnpm vía Corepack en `.corepack/`, ignorado por git) |
| Prototipo visual (D7)          | Artefacto "Parkos — dirección visual": landing con video, consola del operador, mapa en vivo                           |
| Video de portada optimizado    | Archivos del proyecto `parkos-media/` (WebM 0,4 MB, MP4 0,76 MB, póster)                                               |

## Decisiones tomadas

- D1 Nombre: **Parkos** (riesgo de marca con parkos.com aceptado; revisar SENAPI y dominio antes del lanzamiento comercial).
- D2 Stack: **TypeScript de punta a punta** (ADR-0002, Aceptada).
- D3 Alcance del MVP: **"Essential vivo"** — operación diaria + mapa en vivo, editor v1 y simulador (DISCOVERY §6).
- D5 Repo: `antonelladev/parkos` (público desde el 2026-12-20, necesario para descargar la APK).
- D9 Marketplace de parqueos con app Android: **aprobado** (2026-12-20). Mismo monolito, app Expo (React Native), sin custodia de fondos en el MVP (ADR-0005, `docs/discovery/MARKETPLACE.md`).
- pnpm se usa solo dentro del proyecto vía Corepack (sin instalación global en la Mac).
- Docker Desktop y descarga de imágenes de Supabase en la Mac: aprobado (2026-12-19). ~5 GB de imágenes.

## Decisiones pendientes (propietaria)

- D8 Entrevistas con operadores.

## Notas de decisiones recientes

- D4 Hosting de la demo: **Gratis** (2026-12-20). Supabase Free `parkos-demo` en São Paulo, ya creado con todas las migraciones; web y API en AWS Amplify, como Nectar (cambio del mismo día, ADR-0004). Pasos pendientes de la propietaria en `docs/DEPLOY.md`.
- D7 Dirección visual: **aprobada** el 2026-12-19 ("me gusta. continúa"). Video de portada optimizado en los archivos del proyecto (`parkos-media/`). Pendiente menor: el video muestra el emblema de Mercedes; pedir una versión sin marcas antes de usarlo en producción.

## Completado

| Tarea                                                                             | PR  | Verificación                                                                                                                           |
| --------------------------------------------------------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Fase 0: contexto, CLAUDE/AGENTS, DISCOVERY, ADR 0001–0004, plan                   | #1  | Revisión documental                                                                                                                    |
| P1-01 Monorepo base                                                               | #2  | Local Node 24.18                                                                                                                       |
| P1-02 CI GitHub Actions                                                           | #3  | CI verde Node 26.15.1                                                                                                                  |
| P1-03 Base de datos, organizaciones, roles, RLS forzado                           | #4  | db:reset + integración 3/3 en la Mac; CI `integration` verde. Revisión: catálogo de permisos movido a la migración                     |
| P1-09 Tokens y 9 componentes, temas oscuro/claro                                  | #5  | test 4, axe sin violaciones, check:contrast 45+45 pares; CI verde                                                                      |
| P1-04 Autenticación JWT (ES256/JWKS) y autorización con RLS por petición          | #6  | test 11, integración 5/5, 24 curl, 60 peticiones intercaladas; CI verde                                                                |
| P1-10 Web: registro, login, organización, instalaciones                           | #7  | test 32, E2E Playwright 3× verde en la Mac; CI verde (job `integration` fijado a ubuntu-24.04 porque Playwright 1.60 no soporta 26.04) |
| P1-05/06 Aislamiento obligatorio por ruta, Idempotency-Key, auditoría append-only | #8  | test 42, integración 2/2, E2E 3/3 y 10/10 con CPU ×5; CI verde tras el arreglo f79e7f2                                                 |
| P1-07 Outbox transaccional y worker                                               | #9  | test 44, integración 3/3 (2 workers × 200 eventos, reinicio, 10 intentos), E2E 3/3                                                     |
| P2-L1 Plazas, tarifas, entradas y salidas                                         | #10 | Estáticas e integración en la Mac; E2E en CI                                                                                           |
| P2-L2 Cobro en efectivo, QR simulado, apertura y cierre de caja                   | #11 | En la Mac: estáticas, unitarias 48/48, integración 11/11, migración con `migration up`; E2E en CI                                      |
| UX: guía "siguiente paso", ayudas y navegación por pasos (sobre #11)              | #12 | En la nube (Node 22): formato, lint, tipos, unitarias 51/51 y build; E2E en CI. Sin cambios de datos ni de cobro                       |

| P2-L3 Mapa en vivo, editor de plazas, simulador rotulado y panel del dueño | #13 | En la Mac: estáticas, unitarias 54/54, integración 11/11 (ampliada), migración con `migration up` y copia previa; E2E en CI |
| Seguridad: tablas cerradas a la API de datos de Supabase + recorrido de un día (`scripts/demo-day.mjs`) | #14 | En la Mac (Node 24.18): estáticas, unitarias 54/54, integración 12/12, migración sin cambio de filas, recorrido 10/10 etapas; E2E en CI |
| Propuesta del marketplace, ADR-0005 y paquete M-L1 | — | Revisión documental; sin código |
| M-L1 Marketplace: publicaciones, horarios, búsqueda y reservas (API) | #17 | En la Mac: estáticas, unitarias 57/57, integración 12/12, `migration up` sin pérdida de filas; E2E y build no ejecutados |
| M-L2 App del conductor, pago con comprobante, entrada y salida | #18 | En la Mac: estáticas, unitarias 73/73, integración 12/12 (api tras corregir la paginación), `migration up` sin pérdida de filas, bundle de Android y expo-doctor 20/20; búsqueda, reserva y comprobante en un teléfono; sin E2E ni build local |

## Riesgos y pendientes de seguridad (antes de publicar)

- Al crear el proyecto en Supabase alojado: desactivar la API de datos (Data API) en el panel. La política `api_only` ya bloquea las tablas, esto es la segunda capa.
- Cualquier cajero ve el detalle de pagos de su instalación por id (incluidos los de otros cajeros). Bajo.

- Sin límite de peticiones en el API. Tokens válidos hasta su vencimiento tras cerrar sesión.
- CSP estricta en la web (cookies de sesión legibles por JS por diseño de `@supabase/ssr`).
- Contraseña de `parkos_api` en producción se provisiona aparte.
- Supabase local escucha en la red local con claves de desarrollo: solo datos de prueba.
- Sin transferencia de propiedad de organización ni flujo de baja de cuenta (`memberships.user_id` sin `on delete`).
- "No encontrado" de la web responde 200. Sin recuperación de contraseña.

- E2E: en CI, una carga de `/app` no hidrató dos veces (#7 y #8). Mitigado: los formularios de alta funcionan sin JS (f79e7f2). Causa sin demostrar; acceso, registro, menú y salida aún requieren JS. Si reaparece, el artefacto `playwright-failure` de CI trae la traza (bajarlo desde el navegador).
- Worker: `pnpm dev` no lo arranca (`pnpm worker`); sin limpieza de eventos procesados ni de claves de idempotencia vencidas.

## Deuda técnica conocida

- `packages/config` en TS 6.0.3 por typescript-eslint (<6.1.0); raíz en TS 7.1.2.
- La Mac usa Node 24.18; el proyecto fija Node 26 (validado solo en CI).
- Pares de contraste listados a mano en `packages/ui/contrast.mjs`.
- Mac: restos de PostgreSQL 18 en `/Library/PostgreSQL/18/data` (no tocar).

## Codex

- `codex-cli 0.179.0` en la Mac con la cuenta de ChatGPT. Despacho: sesión Remote Control en la Mac ejecuta `codex exec`; Codex no ejecuta Docker ni escribe en `.git`; la sesión de la Mac verifica, hace commit y push; Claude revisa, corrige lo trivial y abre el PR.
- Codex envía a OpenAI los archivos que lee: nada de secretos ni datos reales en el repo.

## Siguiente tarea concreta

1. Propietaria: fusionar el PR de despliegue y seguir los 5 pasos de `docs/DEPLOY.md` (contraseña de `parkos_api`, confirmación de correo, Data API, Render, Site URL).
2. Claude: con la dirección de Render, apuntar `parkos.antonella.cloud` en Cloudflare y probar el día completo contra la demo.
3. Marketplace: probar el modo dueño del PR #21 en Expo Go (y entrada, salida y exceso del conductor), fusionarlo y preparar L4 o L5. En paralelo, preparar las entrevistas del M-L0.
