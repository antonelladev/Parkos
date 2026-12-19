# HANDOFF — P1-05 + P1-06

Rama `codex/P1-05-06-hardening` hacia main. Registro onRoute con HEAD derivadas de GET, matriz de aislamiento, idempotencia por usuario durante 24 horas, auditoría y lectura paginada. [Contrato HTTP](API.md) y [permisos, límites y limpieza](DATA_MODEL.md). El escenario de Auth existente se trasladó a tenant-isolation.test.ts para reutilizar las mismas tres cuentas.

Fastify 5.12.10 genera el request_id. Se comprueban permisos antes de repetir altas de instalación. La clave, el alta, la auditoría y la respuesta comparten transacción. En Next 16.5.3 acceso y registro usan POST y fieldset deshabilitado hasta la hidratación, para que la contraseña no llegue a la URL. Las altas de organización e instalación usan una Server Action con useActionState y se envían de forma nativa si los scripts no han cargado. El servidor entrega el UUID v4 inicial, lo valida y lo devuelve con los datos tras un fallo. El mismo envío conserva la clave y un cambio de datos genera otra. Si el identificador llega vacío, el servidor lo deriva del nombre. El proxy verifica claims y sesión con @supabase/ssr 0.10.3 y @supabase/supabase-js 2.105.3. Sobrescribe x-parkos-access en la petición interna de /app para evitar una segunda consulta de Auth durante el renderizado. El API vuelve a verificar el JWT. No registrar esa cabecera.

## Verificación local

Node 24.18.0 y pnpm 12.30.1. El proyecto pide Node 26.x.

| Comando              | Resultado                                       |
| -------------------- | ----------------------------------------------- |
| pnpm format:check    | All matched files use Prettier code style!      |
| pnpm lint            | 7 successful, 7 total                           |
| pnpm typecheck       | 9 successful, 9 total                           |
| pnpm test            | 7 successful, 7 total. Vitest 5.1.2, 39 pruebas |
| pnpm build           | 6 successful, 6 total                           |
| pnpm test:boundaries | ESLint rechazó la importación prohibida         |
| pnpm check:contrast  | 45 pares por tema, oscuro y claro               |

Demostración sin base con Fastify, GET /v1/nueva y matriz vacía. El comparador compilado produjo literalmente `Ruta sin prueba de aislamiento: GET /v1/nueva`. Servidores falsos en puertos efímeros ejercitan Auth sin respuesta y HTTP 500. Ambos escenarios devuelven 503 con reintento sin Set-Cookie. El SDK imprime errores simulados durante esas pruebas.

## Verificación con base real

Ejecutada por el operador en Node 24.18.0 con PostgreSQL, Auth, API y Google Chrome reales.

| Comprobación                            | Resultado                                                                                |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| pnpm db:start sobre una base con datos  | Migración 20261219020000 aplicada sin reset. Usuarios, organizaciones y membresías igual |
| Migraciones desde cero                  | Las tres se aplican en un proyecto local aislado, retirado después                       |
| pnpm test:integration                   | Correcta en dos ejecuciones seguidas, 5 pruebas de DB y 1 de API                         |
| Ruta temporal sin caso                  | Falla con `Ruta sin prueba de aislamiento: GET /v1/organizations/:orgId/demo`            |
| PARKOS_E2E_CHANNEL=chrome pnpm test:e2e | Tres ejecuciones seguidas correctas, 3 pruebas cada una                                  |
| Auth local en pausa                     | 503 en 5,1 s con la sesión conservada. Reintentar recupera la página al volver Auth      |
| Cabecera x-parkos-access del cliente    | Sin cookies redirige a /login. Con sesión se ignora. El token no apareció en respuestas  |

La suite DB usa rollback incondicional, también para TRUNCATE. API y E2E restauran y verifican el trigger en la misma transacción de limpieza. Reservar db:reset para una base desechable.

Fallo intermitente de E2E en CI. Mecanismo demostrado: si uno solo de los 9 scripts de /app queda sin respuesta, waitForURL no termina (PR 7) y el formulario sigue deshabilitado con «element is not enabled» (PR 8). Si el script falla, ocurre solo lo segundo. Las altas ya no dependen de esos scripts. El E2E los bloquea a propósito y con la versión anterior reproduce el mismo error.

No está demostrado qué detuvo el script en CI. En macOS, Node 24 y Chrome 159 no falló en 20 ejecuciones del E2E con CPU limitada ni en más de 2500 cargas con CPU, API, trazas e intercepción variables. Quedan por descartar Node 26, Linux y el Chromium de Playwright, que no se probaron. La traza del artefacto playwright-failure indica la petición pendiente. Acceso, registro, menú y cierre de sesión aún necesitan JavaScript y podrían verse afectados por la misma condición.

El proxy limita a cinco segundos la verificación completa y sus fetch. Una sesión ausente o inválida lleva a /login. Una indisponibilidad devuelve 503 sin borrar cookies. Playwright espera el inicio de la navegación a /app hasta 15 segundos y comunica la ruta final sin parámetros. No hay reintentos automáticos añadidos. En CI la traza mostrará la cronología de acciones, respuestas y redirecciones del navegador y la captura mostrará la pantalla final. Las llamadas internas de Auth requieren diagnóstico del servidor.

## Pendientes

Verificar Actions con Node 26 y Chromium de Playwright. Revisar en la traza del PR 8 qué petición quedó pendiente.

Solo CI conserva trazas y capturas ante fallos. Pueden contener tokens y contraseñas temporales. Restringir acceso y evitar redistribuirlas. Retención de siete días con actions/upload-artifact v4, SHA ea165f8d65b6e75b540449e92b4886f43607fa02 verificado mediante [API pública de GitHub](https://api.github.com/repos/actions/upload-artifact/commits/v4). Quedan fuera la purga programada, outbox, límites de frecuencia y UI de auditoría.
