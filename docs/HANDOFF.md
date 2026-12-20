# HANDOFF — Revisión de seguridad y día completo

2026-12-20. PR #14. El traspaso del lote 3 está en el historial de git. Código escrito por Claude (migración de 11 líneas, prueba y script de recorrido), declarado aquí.

## Revisión de seguridad de main (lotes 1 a 3)

| Hallazgo                                                                                                                                                                                                      | Gravedad                                                     | Estado                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| La API de datos de Supabase (PostgREST) da acceso directo a las tablas con el token del usuario: un operador podía cerrar una sesión a 0, un cajero escribir su propio "esperado" en el cierre, sin auditoría | Alta antes de publicar (en la Mac PostgREST no corre)        | Corregido: política restrictiva `api_only` en las 16 tablas con RLS (solo `parkos_api` o `postgres`) y `[api] enabled = false` |
| Cualquier cajero puede leer un pago de otro cajero por id                                                                                                                                                     | Baja                                                         | Pendiente                                                                                                                      |
| Secreto del proveedor simulado por defecto en desarrollo                                                                                                                                                      | Baja (API solo en 127.0.0.1, ruta desactivada en producción) | Aceptado                                                                                                                       |
| Sin límite de peticiones, tokens válidos tras cerrar sesión, CSP                                                                                                                                              | Media                                                        | Ya listado en STATUS                                                                                                           |

Revisado sin hallazgos: aislamiento por organización e instalación en todas las rutas, permisos por ruta, idempotencia (clave por usuario, hash de método+URL+cuerpo, repetición revalida permiso), cobros dobles (índice único `active_payment` + bloqueo por instalación), lo simulado fuera de caja y de ingresos, webhook con HMAC y eventos únicos, funciones `security definer` con `search_path` fijo.

## Verificación (Mac, Node 24.18; el proyecto fija Node 26)

| Comprobación                                                              | Resultado                                                               |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Copia previa `/tmp/parkos-backup-api-only.dump` + `supabase migration up` | Aplicada; filas iguales antes y después                                 |
| format, lint, typecheck                                                   | Correctos                                                               |
| test                                                                      | 54/54                                                                   |
| test:integration                                                          | 12/12 (nueva: política en todas las tablas y `authenticator` sin filas) |
| `node scripts/demo-day.mjs`                                               | 10/10 etapas                                                            |
| PostgREST local                                                           | 503 (inactivo)                                                          |
| E2E                                                                       | CI del PR                                                               |

## Para quien siga

- **Nunca** `db:reset` en la Mac. Parkos quedó corriendo en segundo plano (registro `/tmp/parkos-dev.log`), en la rama del PR.
- Toda tabla nueva con RLS debe crear su política `api_only`; la prueba de integración falla si falta.
- El recorrido deja una organización DEMO y dos usuarios de prueba (`@example.com`) por corrida.
