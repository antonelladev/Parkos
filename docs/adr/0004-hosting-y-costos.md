# ADR-0004 — Hosting de desarrollo y demo

- Estado: **Aceptada** — la propietaria eligió la opción Gratis el 2026-12-20
- Fecha: 2026-12-19

## Propuesta

- Desarrollo local: Docker Compose (Postgres + Supabase CLI local, Mosquitto en Fase 6). Costo $0.
- CI: GitHub Actions.
- Demo pública: web en Cloudflare Pages (o Netlify), API en plataforma con plan gratuito o de bajo costo, Supabase Free (riesgo de pausa por inactividad; Pro $25/mes evita la pausa — ver supabase.com/pricing).
- Dominio: subdominio de antonella.cloud hasta elegir nombre definitivo.

## Pendiente

Elegir host del API tras un spike comparativo (latencia desde Bolivia, cold starts, costo, soporte de SSE).

## Decisión (2026-12-20)

Opciones presentadas: Gratis (US$ 0), API siempre encendido (~US$ 7/mes en Render Starter), Todo estable (~US$ 42/mes con Supabase Pro). Elegida: **Gratis**. Supabase Free (São Paulo) + un servicio Free de Render con web y API juntos (el API no queda expuesto). Detalle y pasos en `docs/DEPLOY.md`. Subir de plan no exige cambios de código.

## Cambio (2026-12-20)

La propietaria pidió publicar como Nectar: **AWS Amplify Gen 3** con el subdominio `parkos.antonella.cloud`. Render queda descartado (no llegó a usarse). El API corre dentro de la web, sin otro servicio que mantener.
