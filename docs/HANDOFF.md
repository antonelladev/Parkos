# HANDOFF — M-L1 Marketplace API

2026-12-20 · Rama `codex/M-L1-marketplace-api`. Implementado por Codex y verificado en la Mac de la propietaria. Sin PR todavía. El trabajo previo queda debajo.

## Implementado

- Una migración aditiva (`20261224000000_marketplace.sql`), tablas Drizzle, permisos para organizaciones existentes y nuevas, políticas por conductor o gestor, bloqueo por instalación, exclusión de solapes y transiciones.
- Contratos, publicaciones, horarios, búsqueda por ubicación aproximada, cotización con calculateFee y reservas. Sin app, pagos ni dispositivos.
- Pruebas unitarias, matriz HTTP con Auth de Supabase, pruebas de RLS y prueba independiente de actualización con Testcontainers.

## Verificación en la Mac

| Comando                                                        | Resultado                            |
| -------------------------------------------------------------- | ------------------------------------ |
| `pnpm format:check`                                            | Correcto                             |
| `pnpm lint`                                                    | Correcto (8 tareas)                  |
| `pnpm typecheck`                                               | Correcto (11 tareas)                 |
| `pnpm test`                                                    | 57 aprobadas                         |
| `supabase migration up` (base local con datos)                 | Correcto                             |
| `pnpm test:integration`                                        | 12 aprobadas (db 7, worker 4, api 1) |
| `node --test packages/db/integration/marketplace.container.ts` | Correcto, tras corregir la prueba    |

- Filas antes y después de migrar: sin pérdidas. Solo cambian `permissions` (12 a 14), `role_permissions` (70 a 78) y el registro de migraciones (8 a 9). Las tres tablas nuevas empiezan vacías. Las pruebas de integración no dejaron filas.
- La prueba de Testcontainers falló la primera vez con `UNSAFE_TRANSACTION`: aplicaba las migraciones por un pool. Ahora usa una conexión única para migrar. La migración no cambió.
- No se ejecutó `pnpm test:e2e` ni `pnpm build`. La demo alojada no se tocó.

## Para la revisión

- Auditoría y eventos: el paquete pedía ampliar las listas blancas de `app.audit` y `app.emit`. Codex usó un trigger (`app.market_event`) con su propia lista cerrada, porque esas funciones exigen membresía y el conductor no la tiene.
- `expired` se guarda en la siguiente solicitud de reserva de la instalación; no hay tarea periódica. Hasta entonces los listados muestran la solicitud vencida como `requested`.
- El registro de entradas de vehículos no consulta las reservas: una plaza reservada puede ocuparse en el mostrador. Una sesión abierta también impide reservar esa plaza para cualquier fecha futura.
- Los listados de reservas no tienen paginación y el dueño no ve quién solicita.
- Testcontainers no está en las dependencias: esa prueba no corre con `pnpm test:integration` ni en la CI. Para ejecutarla, con red y Docker:

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" @testcontainers/postgresql
NODE_PATH="$deps/node_modules" node --test packages/db/integration/marketplace.container.ts
```

---

# HANDOFF — Propuesta del marketplace de parqueos

2026-12-20. Solo documentación; sin código ni cambios de datos. El traspaso de la revisión de seguridad (PR #14) está en el historial de git.

## Qué se decidió

La propietaria aprobó la propuesta de marketplace y app Android: cualquiera publica un espacio libre y los conductores lo reservan; los parqueos comerciales también participan. Ver `docs/discovery/MARKETPLACE.md` y ADR-0005.

- Mismo monolito; un dueño particular es una organización con una instalación.
- App con Expo (React Native) en `apps/mobile`, compartiendo `contracts` y `domain`.
- MVP sin custodia de fondos: pago al QR del dueño con comprobante.
- Ubicación exacta solo con reserva confirmada.

## Archivos

- `docs/discovery/MARKETPLACE.md` — propuesta completa y plan en lotes M-L0 a M-L6.
- `docs/adr/0005-marketplace-y-app-movil.md` — Aceptada.
- `docs/codex/tasks/M-L1.md` — paquete para Codex: publicaciones, horarios, búsqueda y reservas en el API.

## Verificación

Revisión documental. No se ejecutaron pruebas (no hubo cambios de código).

## Para quien siga

- **Nunca** `db:reset` en la Mac.
- Toda tabla nueva con RLS debe crear su política `api_only`; la prueba de integración falla si falta. Aplica a las tablas del M-L1.
- El conductor es un actor nuevo sin membresía: su acceso en RLS se basa en `driver_id = auth.uid()`, no en roles. Revisarlo con cuidado en la revisión del M-L1.
- La demo gratis (Render y Supabase) sigue esperando los pasos de la propietaria en `docs/DEPLOY.md`; el M-L1 no la toca.
- Costos de sensores y cámaras en la propuesta son estimados, sin cotización real.
