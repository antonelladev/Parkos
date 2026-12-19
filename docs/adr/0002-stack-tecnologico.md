# ADR-0002 — Stack tecnológico

- Estado: **Aceptada** — la propietaria eligió la opción A el 2026-12-19
- Fecha: 2026-12-19

## Opciones

|                   | A. TypeScript de punta a punta (recomendada)                  | B. Next.js + FastAPI (propuesta original)  |
| ----------------- | ------------------------------------------------------------- | ------------------------------------------ |
| Frontend          | Next.js (App Router) + Tailwind + componentes propios         | Igual                                      |
| API               | Fastify o Hono + zod → OpenAPI                                | FastAPI + Pydantic → OpenAPI               |
| DB                | PostgreSQL (Supabase) + Drizzle + migraciones SQL versionadas | PostgreSQL (Supabase) + SQLAlchemy/Alembic |
| Auth              | Supabase Auth (JWT) verificado en el API                      | Igual                                      |
| Tipos compartidos | Un paquete `contracts` para web, API, simulador y gateway     | Generación de cliente desde OpenAPI        |
| Pruebas           | Vitest, Playwright, pruebas de DB con Testcontainers          | Pytest + Vitest + Playwright               |
| Python            | Solo worker ANPR/analítica (Fase 7)                           | Todo el backend                            |

## Razonamiento

- A reduce a la mitad la superficie de tooling (un lint, un typecheck, un gestor de paquetes, un pipeline) y permite compartir máquinas de estado y el motor de tarifas entre consola offline (navegador) y API — **requisito real** para el modo offline: la consola debe calcular la tarifa sin conexión con el mismo código que el servidor.
- B demuestra Python, pero el motor de tarifas debería duplicarse en TS para el modo offline, lo que crea riesgo de divergencia en montos.
- Ambas son defendibles en entrevista; A tiene un argumento técnico concreto (código de dominio isomórfico).

## Decisión propuesta

Opción A (aceptada). Versiones exactas se fijan con Context7 al iniciar Fase 1.
