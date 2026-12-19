# HANDOFF — cierre de Fase 1 (Claude)

2026-12-19 · Último traspaso de este hilo. Detalle de cada tarea en sus PR y en git.

## Estado

- `main`: P1-01 a P1-04, P1-09, P1-10.
- Abiertos, a fusionar en orden: **#8** P1-05/06 (CI verde) y **#9** P1-07 (incluye este traspaso y `docs/codex/PHASE2_PLAN.md`).
- La propietaria usa Parkos en su Mac (http://localhost:3000) con datos de prueba; no hacer `db:reset` sin avisar.

## Cómo se trabaja

- Claude escribe el paquete en `docs/codex/tasks/`; la sesión Remote Control de la Mac ejecuta `codex exec`, verifica (base real, integración, E2E), hace commit y push; Claude revisa, corrige lo trivial y abre el PR; la propietaria fusiona.
- La Mac no tiene `gh`: los artefactos de CI se bajan desde el navegador. Docker Desktop con ~5 GB de imágenes de Supabase; restos de PostgreSQL 18 en `/Library/PostgreSQL/18` (no tocar).

## Decisiones vigentes

D1 Parkos · D2 TypeScript · D3 "Essential vivo" · D5 repo privado · D7 dirección visual azul aprobada (video en `parkos-media/` de los archivos del proyecto; pedir versión sin emblema antes de publicar). Pendientes: D4 hosting, D8 entrevistas, aprobación del plan de Fase 2.

## Riesgos abiertos

Ver `docs/STATUS.md`. Antes de publicar: límite de peticiones, CSP, contraseñas de `parkos_api`/`parkos_worker` en producción, E2E intermitente en CI (mitigado, causa sin demostrar).

## Traspaso técnico de P1-07 (Codex)

Rama `codex/P1-07-outbox` hacia main. Migración 20261219030000 en una transacción sin reconstrucción histórica. Las altas de organización e instalación emiten junto con la auditoría. El rol parkos_worker recibe su contraseña en setup:local. El worker se arranca aparte con pnpm worker. [Operación y garantías](EVENTS.md) y [modelo](DATA_MODEL.md).

Cada reserva usa FOR NO KEY UPDATE SKIP LOCKED para admitir el KEY SHARE de la FK desde otro pool. Una reserva por vuelta y verificación del id de transacción al marcar éxito o fallo. El recibo y el efecto SQL confirman juntos. audit-mirror solo registra tipo e id y el log puede repetirse. Sin consumidores externos ni simuladores de pago o dispositivos.

## Verificación local

Node 24.18.0 y pnpm 12.30.1. El proyecto pide Node 26.x. TypeScript 7.1.2, postgres 3.4.7, Zod 4.3.6 y Vitest 5.1.2. Comandos ejecutados por el operador en una copia limpia con pnpm install --frozen-lockfile.

| Comando              | Resultado                                      |
| -------------------- | ---------------------------------------------- |
| pnpm format:check    | Formato correcto                               |
| pnpm lint            | 8/8 tareas                                     |
| pnpm typecheck       | 10/10 tareas                                   |
| pnpm test            | 8/8 tareas, 44 pruebas, incluidas 2 del worker |
| pnpm build           | 7/7 tareas                                     |
| pnpm test:boundaries | Código 0, importación prohibida detectada      |
| pnpm check:contrast  | 45 pares por tema                              |

Turbo sin reutilizar resultados. Pruebas unitarias de backoff y filtrado de errores. Las suites de integración incluyen rollback, permisos, idempotencia, dos workers con 200 eventos, SIGKILL tras confirmar un consumidor y fallo inyectado hasta diez intentos. Los workers de prueba filtran por UUID de organización propio. La limpieza API y E2E elimina primero la cola de sus organizaciones y verifica el trigger de auditoría. El worker no lo desactiva.

## Verificación con base real

Ejecutada por el operador en Node 24.18.0 con PostgreSQL, Auth, API y Google Chrome reales.

| Comprobación                            | Resultado                                                                                |
| --------------------------------------- | ---------------------------------------------------------------------------------------- |
| pnpm db:start sobre una base con datos  | Migración 20261219030000 aplicada sin reset. Datos previos iguales                       |
| Migraciones desde cero                  | Las cuatro se aplican en un proyecto local aislado, retirado después                     |
| pnpm test:integration                   | Tres ejecuciones seguidas correctas. 6 pruebas de DB, 4 del worker y 1 de API            |
| PARKOS_E2E_CHANNEL=chrome pnpm test:e2e | Tres ejecuciones seguidas correctas, 3 pruebas cada una                                  |
| Proceso real del worker                 | Entrega, SIGTERM y SIGINT con código 0. Tras perder la conexión sigue vivo y se recupera |
| NODE_ENV=production sin TLS en la base  | No entrega                                                                               |

El operador corrigió en la prueba de SIGKILL la lectura del mensaje del proceso hijo. Al perder la conexión, postgres 3.4.7 puede imprimir TimeoutNegativeWarning en Node 24 sin afectar la recuperación.

## Pendientes

Verificar Actions con Node 26 y Chromium de Playwright. Probar una conexión TLS válida cuando exista un entorno con certificado.

El rol de entrega tiene visibilidad transversal de la cola. Proteger sus credenciales. Un miembro con SQL directo puede repetir emisiones válidas. Sin purga, despliegue ni panel de muertos. Sigue pendiente saber qué detuvo un script de /app en CI (PR 8). El mecanismo y la corrección están en el HANDOFF de P1-05/06, en el historial de git.
