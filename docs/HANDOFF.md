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
