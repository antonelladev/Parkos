# HANDOFF — P1-04

Rama `codex/P1-04-auth` hacia main. El API verifica JWT, resuelve membresía y permisos con RLS y expone cuatro rutas con contratos Zod. [Rutas y ejemplos curl](API.md). La migración nueva crea parkos_api sin contraseña. El script de desarrollo la asigna solo en PostgreSQL local. Kong y Auth quedan incluidos en db:start.

Fastify 5.12.10, jose 6.2.2, Zod 4.3.6, postgres 3.4.7, Vitest 5.1.2 y Supabase CLI 3.7.0. Solo ES256 y RS256 por JWKS. HTTPS obligatorio en producción. Las salidas conservan las cadenas almacenadas y los 5xx registran nombre y código seguros cuando están disponibles. db:start ejecuta migration up antes de setup:local. La CLI apunta a local por defecto.

## Verificación local

Node 24.18.0 y pnpm 12.30.1. Advertencia de engines por Node 26.x. Los seis comandos terminaron con código 0.

| Comando              | Resultado                                                              |
| -------------------- | ---------------------------------------------------------------------- |
| pnpm format:check    | All matched files use Prettier code style!                             |
| pnpm lint            | 7 successful, 7 total                                                  |
| pnpm typecheck       | 8 successful, 8 total, incluida la compilación de tipos de integración |
| pnpm test            | 4 successful, 4 total. Diez pruebas del API y una de domain            |
| pnpm build           | 6 successful, 6 total                                                  |
| pnpm test:boundaries | ESLint rechazó la importación prohibida como se esperaba               |

Las unitarias usan JWKS en memoria y no requieren Supabase.

## Verificación con base real

Ejecutada por el operador tras las correcciones, en Docker Desktop 29.9.3 con Node 24.18.0.

| Comprobación                       | Resultado                                                                  |
| ---------------------------------- | -------------------------------------------------------------------------- |
| pnpm db:start con volumen de P1-03 | Código 0. Aplica la migración nueva y conserva los datos                   |
| pnpm db:start con volumen nuevo    | Código 0                                                                   |
| pnpm db:reset                      | Código 0, dos veces                                                        |
| pnpm test:integration              | 5 de 5 pruebas, en ejecuciones consecutivas                                |
| curl contra node dist/server.js    | 401, 404, 403, 201, 409 y 400 esperados. 60 peticiones mezcladas sin fugas |
| Firma del Auth local               | ES256. JWKS con una clave EC P-256 y kid                                   |
| Rol parkos_api                     | Sin superusuario, BYPASSRLS, CREATEDB, CREATEROLE ni INHERIT               |

## Pendientes

Falta la ejecución de Actions, que valida Node 26.15.1. La contraseña de desarrollo es pública y la base local publica su puerto en todas las interfaces. Usar solo datos de prueba.

Anterior: P1-09 (tokens y componentes) fusionada en el PR #5; su traspaso está en el historial de git.
