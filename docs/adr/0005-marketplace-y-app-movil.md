# ADR-0005 — Marketplace de parqueos y app móvil

- Estado: **Aceptada** — la propietaria aprobó la propuesta el 2026-12-20
- Fecha: 2026-12-20

## Contexto

La propietaria quiere una app Android donde cualquiera publique un espacio libre para alquilarlo y los conductores lo encuentren y reserven; los parqueos comerciales también participan. Detalle en `docs/discovery/MARKETPLACE.md`.

## Decisión

1. El marketplace es un **módulo del mismo monolito** (ADR-0001), no un sistema aparte. Un dueño particular es una organización con una instalación; reusa plazas, tarifas, sesiones y auditoría.
2. App móvil con **Expo (React Native) en TypeScript** en `apps/mobile`, compartiendo `packages/contracts` y `packages/domain` (coherente con ADR-0002).
3. En el MVP Parkos **no custodia fondos**: el conductor paga al QR del dueño y sube el comprobante.
4. La ubicación exacta de un espacio particular solo se muestra al conductor con reserva confirmada.
5. La detección física (sensor o cámara con Python vía MQTT) queda para después del piloto.

## Consecuencias

- Aparece un actor nuevo: el **conductor**, usuario autenticado sin membresía en la organización del dueño. Sus permisos se basan en ser dueño de la reserva, no en roles.
- Pagos integrados con comisión requerirán revisar ASFI y facturación SIN (nuevo ADR).
- Publicar en Play Store requiere aprobación de gasto (US$ 25).
