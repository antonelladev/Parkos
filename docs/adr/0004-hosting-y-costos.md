# ADR-0004 — Hosting de desarrollo y demo

- Estado: **Propuesta** — requiere decisión D4 (no se crea nada sin aprobación)
- Fecha: 2026-12-19

## Propuesta

- Desarrollo local: Docker Compose (Postgres + Supabase CLI local, Mosquitto en Fase 6). Costo $0.
- CI: GitHub Actions.
- Demo pública: web en Cloudflare Pages (o Netlify), API en plataforma con plan gratuito o de bajo costo, Supabase Free (riesgo de pausa por inactividad; Pro $25/mes evita la pausa — ver supabase.com/pricing).
- Dominio: subdominio de antonella.cloud hasta elegir nombre definitivo.

## Pendiente

Elegir host del API tras un spike comparativo (latencia desde Bolivia, cold starts, costo, soporte de SSE).
