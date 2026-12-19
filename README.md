# Parkos

Plataforma SaaS multiempresa de gestión inteligente de estacionamientos: funciona sin hardware (modalidad Essential) y crece hacia sensores, cámaras y barreras.

> **Estado: Fase 1 — fundamentos.** Existe el esqueleto técnico (web, API y paquetes compartidos) con pruebas y CI; todavía no hay funcionalidades de producto. El estado real de cada parte está en `docs/STATUS.md`.

## Documentos

- [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) — visión, reglas e invariantes (fuente principal).
- [`docs/STATUS.md`](docs/STATUS.md) — estado vivo · [`docs/HANDOFF.md`](docs/HANDOFF.md) — último traspaso.
- [`docs/discovery/DISCOVERY.md`](docs/discovery/DISCOVERY.md) — investigación, riesgos, MVP, arquitectura, costos, decisiones.
- [`docs/adr/`](docs/adr/) — decisiones de arquitectura.
- [`docs/codex/`](docs/codex/) — plantilla y plan de tareas para Codex.
- [`CLAUDE.md`](CLAUDE.md) · [`AGENTS.md`](AGENTS.md) — instrucciones para agentes.

## Desarrollo

Usa Node.js 26.15.1 LTS (`.nvmrc`) y pnpm 12.30.1. La CI lee Node desde `.nvmrc` y Corepack selecciona pnpm según `packageManager`. [Node dejó de incluir Corepack desde la versión 25](https://github.com/nodejs/corepack#default-installs). Por eso el runner ejecuta `npm install --global corepack@0.37.0` y `corepack enable` antes de consultar y restaurar la caché del store de pnpm.

La CI se ejecuta en cada PR y en cada push a `main`. Para reproducirla con pnpm disponible, ejecuta desde la raíz en este orden.

```sh
pnpm install --frozen-lockfile
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:boundaries
```

- `pnpm lint` comprueba el código y los límites entre módulos.
- `pnpm typecheck` verifica los tipos en modo estricto.
- `pnpm test` ejecuta las pruebas de la API y de dominio.
- `pnpm build` compila las aplicaciones y los paquetes.

Para comprobar el rechazo de una importación desde la API en dominio, ejecuta `pnpm test:boundaries` con el árbol sin errores de lint. El script crea y elimina un archivo temporal y espera que ESLint lo rechace.

## Base de datos

Con Docker Desktop activo y las dependencias instaladas con `pnpm install --frozen-lockfile`, el operador puede ejecutar desde la raíz los mismos pasos que CI.

```sh
pnpm db:start
pnpm db:reset
pnpm test:integration
pnpm db:stop
```

**El reset elimina los datos locales de Parkos** y aplica migraciones y seed. El arranque conserva PostgreSQL y Auth para disponer de auth.users. La parada se limita a parkos y conserva sus datos.

Vitest usa por defecto `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Para otra instancia local de prueba, define `PARKOS_TEST_DATABASE_URL` sin parámetros, con localhost, 127.0.0.1 o [::1] y un usuario capaz de crear fixtures en auth.users y cambiar de rol. Esta variable solo afecta a las pruebas. Cada escenario revierte su transacción. Sin base accesible la integración falla. `pnpm test` sigue siendo independiente. Ver [modelo y políticas](docs/DATA_MODEL.md).
