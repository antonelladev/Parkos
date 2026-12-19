# Parkos

Plataforma SaaS multiempresa de gestión inteligente de estacionamientos: funciona sin hardware (modalidad Essential) y crece hacia sensores, cámaras y barreras.

> **Estado: Fase 0 — descubrimiento.** No hay aplicación implementada todavía. Nada en este repositorio debe interpretarse como funcionalidad existente hasta que `docs/STATUS.md` lo indique.

## Documentos
- [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) — visión, reglas e invariantes (fuente principal).
- [`docs/STATUS.md`](docs/STATUS.md) — estado vivo · [`docs/HANDOFF.md`](docs/HANDOFF.md) — último traspaso.
- [`docs/discovery/DISCOVERY.md`](docs/discovery/DISCOVERY.md) — investigación, riesgos, MVP, arquitectura, costos, decisiones.
- [`docs/adr/`](docs/adr/) — decisiones de arquitectura.
- [`docs/codex/`](docs/codex/) — plantilla y plan de tareas para Codex.
- [`CLAUDE.md`](CLAUDE.md) · [`AGENTS.md`](AGENTS.md) — instrucciones para agentes.

## Desarrollo

Usa Node.js 26.15.1 LTS (`.nvmrc`) y pnpm 12.30.1. Desde la raíz ejecuta `pnpm install` y luego los siguientes comandos de Turborepo.

- `pnpm lint` comprueba el código y los límites entre módulos.
- `pnpm typecheck` verifica los tipos en modo estricto.
- `pnpm test` ejecuta las pruebas de la API y de dominio.
- `pnpm build` compila las aplicaciones y los paquetes.

Para comprobar el rechazo de una importación desde la API en dominio, ejecuta `pnpm test:boundaries` con el árbol sin errores de lint. El script crea y elimina un archivo temporal y espera que ESLint lo rechace.
