# ADR-0001 — Monolito modular con límites de dominio

- Estado: **Propuesta** (pendiente de aprobación)
- Fecha: 2026-12-19

## Contexto

Un solo equipo (propietaria + agentes), sin tráfico real aún, dominio con muchas invariantes transaccionales entre sesiones, pagos y ocupación.

## Decisión

Un único servicio de API desplegable, organizado en módulos (`identity`, `facilities`, `sessions`, `occupancy`, `reservations`, `tariffs`, `payments`, `cash`, `devices`, `audit`, `analytics`). Cada módulo expone una interfaz pública; prohibido acceder a tablas de otro módulo salvo vía esa interfaz (regla de lint de dependencias). Eventos de dominio por **outbox transaccional** procesado por un worker.

## Consecuencias

### Ventajas

- Transacciones ACID entre módulos, despliegue simple, bajo costo.
- Extraíble a servicios si una carga lo justifica (p. ej. ingesta IoT).

### Desventajas

- Requiere disciplina de límites; se verifica con reglas de lint de límites en CI.

## Alternativas descartadas

Microservicios/Kubernetes: complejidad operativa sin necesidad demostrable.
