# Plan de trabajo para Codex — Fase 1 (Fundamentos)

_Estado: **aprobado** (D2, D3 y D5 decididos). P1-09 y P1-10 esperan D7 (dirección visual). Paquetes detallados en `docs/codex/tasks/`._

Orden y dependencias. Cada paquete sigue `TASK_TEMPLATE.md`; aquí va la versión resumida, que Claude expande al despachar.

| ID | Tarea | Depende de | Criterios de aceptación clave | Pruebas |
|---|---|---|---|---|
| P1-01 | Monorepo pnpm + Turborepo: `apps/web`, `apps/api`, `packages/{domain,contracts,db,ui,config}`; TS estricto, ESLint, Prettier, reglas de límites entre módulos | — | `pnpm lint typecheck test build` verde en limpio; importar `apps/api` desde `packages/domain` falla el lint | CI smoke |
| P1-02 | CI GitHub Actions: lint, typecheck, unit, build; caché; protección de `main` documentada | P1-01 | PR de prueba ejecuta todo en < 10 min | — |
| P1-03 | DB local: Supabase CLI/Docker Compose, Drizzle, migración inicial `organizations`, `memberships`, `roles`, `permissions`, `facilities`; `organization_id` + RLS en todo | P1-01 | `pnpm db:reset` reproduce el esquema; RLS activo en todas las tablas de negocio (consulta de verificación en CI) | Integración con Testcontainers |
| P1-04 | Auth: verificación de JWT de Supabase en el API, contexto `{userId, orgId, permissions}`, middleware de autorización por permiso | P1-03 | Endpoint sin permiso → 403; sin token → 401; org ajena → 404 | Unit + integración |
| P1-05 | Generador de pruebas de aislamiento multi-tenant: recorre todas las rutas registradas y verifica que usuario de org B no ve ni modifica datos de org A | P1-04 | Agregar una ruta sin cobertura hace fallar CI | Suite `tenant-isolation` |
| P1-06 | Idempotencia y auditoría transversal: middleware `Idempotency-Key`, tabla `audit_log` append-only (sin UPDATE/DELETE por permisos de DB) | P1-03 | Repetir POST con misma clave → misma respuesta, un solo efecto; payload distinto con misma clave → 422 | Integración + concurrencia |
| P1-07 | Outbox transaccional + worker mínimo | P1-03 | Evento escrito en la misma transacción que el cambio. Entrega **al menos una vez**: el worker toma lotes con `SELECT … FOR UPDATE SKIP LOCKED`, marca `processed_at` tras éxito y reintenta con backoff; cada consumidor es idempotente (tabla `processed_events(consumer, event_id)` con clave única). Efecto observable una sola vez aunque el worker muera entre procesar y marcar | Integración con reinicio |
| P1-08 | `packages/domain`: dinero (bigint+moneda), tiempo/zona horaria, máquina de estados genérica tipada | P1-01 | 100 % cobertura de ramas; property-based con fast-check | Unit + propiedades |
| P1-09 | Design tokens + componentes base en `packages/ui` según dirección visual aprobada (D7) | Prototipo aprobado | Contraste AA verificado por script; modo claro/oscuro; reduced-motion | Vitest + axe + Storybook/Ladle |
| P1-10 | Shell de la app web: login, selector de organización, layout admin/consola, estados vacío/error/sin permiso | P1-04, P1-09 | Playwright: login → org → pantalla vacía real; usuario sin permiso ve estado de permisos insuficientes | E2E Playwright |

**Salida de Fase 1:** CI verde, aislamiento multi-tenant probado, auth funcionando, design system base, STATUS/HANDOFF actualizados, revisión de seguridad de Claude registrada.

**Fase 2 (siguiente, para especificar tras Fase 1):** motor de tarifas v1, instalaciones/plazas, sesiones entrada/salida, tickets firmados, caja v1, consola offline.
