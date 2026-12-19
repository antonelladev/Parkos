# HANDOFF — P1-03

Rama `codex/P1-03-db` hacia main. La migración incorpora seis tablas, privilegios mínimos, RLS forzada, funciones y alta atómica. El seed carga cinco permisos. [Modelo y decisiones](DATA_MODEL.md). El rol admin gestiona a terceros sin modificar su propia membresía ni asignar o alterar owner. Roles y permisos quedan cerrados a escritura directa.

Supabase CLI 3.7.0 genera JSONC. Se ejecutó init en temporal y config convert --to toml, conservando los valores de base y seed y ajustando project_id a parkos. config validate confirmó valid y complete sin errores ni advertencias. No hubo que aprobar scripts. Drizzle ORM 0.45.4, postgres 3.4.7 y Vitest 5.1.2.

## Verificación local

Node 24.18.0 y pnpm 12.30.1. La versión local de Node produce una advertencia por engines. CI usa Node 26.15.1. Instalación offline con lockfile congelado correcta.

Los cinco comandos terminaron con código 0.

| Comando           | Resultado                                                |
| ----------------- | -------------------------------------------------------- |
| pnpm format:check | All matched files use Prettier code style!               |
| pnpm lint         | 7 successful, 7 total                                    |
| pnpm typecheck    | 6 successful, 6 total                                    |
| pnpm test         | 2 successful, 2 total. Una prueba de domain y una de API |
| pnpm build        | 6 successful, 6 total                                    |

## Verificación con base real

Ejecutada por el operador en Docker Desktop 29.9.3 (Node 24.18.0).

| Comando               | Resultado                                                  |
| --------------------- | ---------------------------------------------------------- |
| pnpm db:start         | Código 0. PostgreSQL 17.12.0.009 y Auth v2.199.0 en marcha |
| pnpm db:reset         | Código 0. Migración y seed aplicados desde cero            |
| pnpm test:integration | 3 de 3 pruebas, en dos ejecuciones consecutivas            |
| pnpm test:boundaries  | Código 0. ESLint rechaza la importación prohibida          |

El propietario de las tablas es postgres, con BYPASSRLS. Una comprobación adicional confirmó que authenticated no puede truncar ni cambiar la organización de una instalación, que un admin no altera al owner y que anon y service_role no ejecutan funciones de app. Se añadió supabase/.gitignore para los archivos temporales del CLI.

## Pendientes

Falta la ejecución de Actions, que valida Node 26.15.1. La base local publica el puerto 54322 en todas las interfaces con la contraseña estándar de desarrollo, por lo que no debe contener datos reales. La identidad se simula con claims y roles PostgreSQL. El login corresponde a P1-04.
