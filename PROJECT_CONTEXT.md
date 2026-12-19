# PARKOS — Project Context

> Documento persistente de contexto para Claude, Codex y colaboradores. Versión 0.1 — 19 de diciembre de 2026. Estado: propuesta, no implementación verificada.

## 1. Visión y objetivo

PARKOS (nombre provisional) evoluciona CampusPark, un proyecto académico de estacionamientos universitarios, hacia un SaaS comercial multiempresa para gestionar estacionamientos de universidades, centros comerciales, hospitales, hoteles, oficinas, condominios, aeropuertos y operadores privados. Debe funcionar sin hardware especializado y permitir automatización progresiva. Mercado inicial a evaluar: Bolivia; arquitectura adaptable a otros países.

La propietaria busca un producto vendible y un proyecto insignia de portafolio que demuestre ingeniería, diseño, seguridad, integración, IoT y capacidad de llevar software a producción. Su referencia anterior es https://nectar.antonella.cloud; PARKOS debe superarla en calidad y tener identidad propia. No modificar Nectar ni otros proyectos existentes.

## 2. Reglas de colaboración entre agentes

- La propietaria aprueba alcance, identidad, gastos y decisiones importantes.
- Claude: CTO, investigación, arquitectura, producto, UI/UX, planificación, revisión independiente, seguridad y QA.
- Codex: responsable principal de implementación, migraciones, pruebas, correcciones, refactorización y documentación del código. Evitar consumir Claude escribiendo código que Codex pueda realizar.
- ChatGPT: apoyo de producto, análisis crítico, diseño de requisitos y revisión independiente cuando la propietaria lo solicite.
- Verificar Codex Dispatch, autenticación, permisos y capacidad de ejecutar tareas antes de depender de él. Si falla, usar issues y PRs de GitHub con traspasos manuales. No asumir que los conectores se comparten entre agentes.
- Cada tarea para Codex incluye objetivo, contexto, archivos, restricciones, criterios de aceptación, pruebas y entregables. Usar ramas separadas; evitar ediciones concurrentes de los mismos archivos. Claude revisa diffs y resultados, ejecuta pruebas y solicita correcciones.
- No contratar servicios, generar gastos, publicar datos reales ni efectuar cambios irreversibles sin autorización.

## 3. Herramientas disponibles declaradas por la propietaria

Claude Pro, ChatGPT Plus, Codex Dispatch, GitHub, AWS MCP, AWS Amplify, Cloudflare, Context7, Supabase, Netlify, Firecrawl, Claude in Chrome, Control Chrome, Playwright, Perplexity Computer, Pixelwright, R3, Gmail, Microsoft 365, Canva, Data, Design, feature-dev, frontend-design, Productivity, Small Business, Unity, deep-research, google-workspace, import-memory y skill personalizada Sitio comercio inmersivo. Verificar disponibilidad y permisos reales; utilizar únicamente herramientas justificadas. Las suscripciones no incluyen necesariamente APIs ni infraestructura.

## 4. Producto y usuarios

- Landing comercial premium con propuesta de valor, modalidades, demo y contacto.
- Administración multiempresa: organizaciones, sedes, estacionamientos, pisos, sectores, espacios, empleados, clientes, configuración, informes y auditoría.
- Consola de operadores: entrada/salida rápida, placa, QR, incidencias, asignaciones y excepciones.
- Caja: apertura, cobros, arqueo, cierre, diferencias, reembolsos autorizados.
- PWA del conductor: invitado o cuenta, vehículos, disponibilidad, reservas, ticket QR, sesión activa, costo estimado, pago, comprobantes, historial, favoritos, asistencia y notificaciones.
- Superadministración SaaS: organizaciones, planes, suscripciones, límites, soporte y salud del servicio.
- Roles: propietario, administrador, gerente, operador, cajero, seguridad, mantenimiento, auditor, conductor y superadministrador. Mínimo privilegio y aislamiento entre empresas.

## 5. Modalidades comerciales

| Modalidad  | Capacidades                                                                            |
| ---------- | -------------------------------------------------------------------------------------- |
| Essential  | Registro manual, QR, capacidad, confirmación manual, tarifas, cobros, reportes         |
| Smart      | Sensores de ocupación, mapa en tiempo real, alertas y monitoreo de dispositivos        |
| Enterprise | Cámaras ANPR, controladores locales, barreras, múltiples instalaciones e integraciones |

Planes y precios pendientes de investigación. Considerar suscripción por instalación, instalación de hardware, soporte y mantenimiento. No exigir sensores para usar Essential.

## 6. Modelo operativo e invariantes

Separar explícitamente sesión vehicular, reserva, asignación, ocupación física, identidad del vehículo, estado operativo del espacio, pago y autorización de acceso. Definir máquinas de estados y transiciones válidas para cada dominio.

Flujo: reserva opcional → identificación → entrada confirmada → asignación opcional → ocupación observada → cálculo de tarifa → pago confirmado o excepción autorizada → autorización de salida → paso de salida confirmado → cierre de sesión y conciliación del espacio.

Reglas críticas:

- Una asignación NO prueba que un vehículo estacionó allí. Un sensor detecta presencia, no identidad. Una cámara de entrada identifica un vehículo, no su ubicación exacta.
- Registrar fuente, hora, confianza y vigencia de cada observación. Mostrar estado desconocido ante telemetría obsoleta. No declarar un espacio libre solo porque se pagó o cerró una sesión.
- Confirmar ubicación mediante evidencia apropiada (cámara por espacio/zona con cobertura suficiente, operador o combinación de observaciones). Si no existe, mostrar ubicación asignada/no verificada. En modalidad por capacidad, no prometer ubicación individual.
- La salida requiere evidencia de paso, no solo orden de apertura. Una plaza puede seguir ocupada por otro vehículo; conciliar por separado.
- Usar transacciones, restricciones únicas y bloqueo apropiado para impedir asignaciones o sesiones activas duplicadas. Las reservas deben expirar y liberar capacidad de forma segura.
- Considerar dimensiones, accesibilidad, vehículos eléctricos, mantenimiento, reservas, preferencias y proximidad. Medir mejoras antes de incorporar algoritmos complejos.
- No bloquear una evacuación por deuda o fallo de software. Excepciones manuales autorizadas, justificadas y auditadas.

## 7. Tarifas y pagos

Motor configurable: minuto, hora, fracción, día, tarifa plana, noche, eventos, tipo de vehículo, períodos gratuitos, topes, descuentos, cupones, validaciones comerciales, convenios, membresías y abonos. Distinguir gracia inicial de gracia posterior al pago. Versionar reglas aplicadas; usar cantidades monetarias exactas, moneda y zona horaria por instalación. Definir redondeo, cruces de medianoche y cambios tarifarios.

Adaptadores de pago para QR interoperable, tarjetas mediante checkout autorizado, efectivo y transferencias verificadas. Investigar Libélula, PagosNet y alternativas bolivianas; Stripe/Mercado Pago solo donde sean compatibles. Ningún proveedor está confirmado.

Implementar intención de pago, estados independientes, webhooks autenticados, idempotencia, conciliación, reintentos, expiración, reembolsos, contracargos, pagos parciales si se justifican, cierre de caja y comprobantes. Verificar importe, moneda y referencia antes de acreditar. Nunca confiar en redirecciones del navegador ni almacenar datos sensibles de tarjetas. Separar comprobante comercial de factura fiscal; validar normativa y proveedor. Sandbox oficial o simulador claramente rotulado hasta obtener credenciales y afiliación.

## 8. Editor visual y experiencia de producto

Editor 2D de planos: pisos, sectores, plazas, carriles, entradas, salidas, dimensiones, rotación, drag-and-drop, selección múltiple, zoom, deshacer/rehacer, accesibilidad, dispositivos asociados, borrador/versionado/publicación. No eliminar o modificar espacios de forma incompatible con sesiones/reservas activas. Mapa operativo en tiempo real con estados diferenciados, leyenda, filtros, detalles y antigüedad de datos. 3D opcional si aporta valor.

Dirección visual pendiente de aprobación: SaaS premium, identidad original, referencias de calidad Linear/Stripe/Vercel, tipografía cuidada, design tokens, componentes coherentes, responsive, microinteracciones útiles, accesibilidad WCAG 2.2 AA como objetivo, movimiento reducido. Evitar dashboards genéricos, gradientes excesivos y controles decorativos. Diseñar estados de carga, error, vacío, desconexión, éxito y permisos. Landing expresiva; consola operativa rápida; PWA simple. Presentar prototipos antes de implementar todas las pantallas.

## 9. IoT y resiliencia

Adaptadores para ESP32, MQTT, sensores ultrasónicos u otros, ANPR, lectores QR, barreras, LEDs y gateway local. Identidad y credenciales por dispositivo, heartbeats, telemetría, eventos versionados, identificadores únicos, deduplicación, ordenamiento, reintentos, diagnóstico y mantenimiento. Separar comando enviado, confirmado y acción física observada.

Gateway offline: persistencia local, permisos y políticas limitadas, cola durable, reconciliación al reconectar, resolución de conflictos y protección ante repetición de eventos. Definir qué operaciones se permiten sin conexión; no confirmar pagos electrónicos no verificables. Considerar cortes eléctricos y recuperación. Barreras reales requieren controlador certificado/apropiado, mecanismos antiaplastamiento y procedimientos de emergencia; nunca depender solo de una web.

Simulador reproducible de entradas, salidas, ocupación, eventos duplicados, fallos y desconexiones; etiquetar datos/dispositivos simulados. Maqueta ESP32 con sensores y servomotor opcional, separada de hardware comercial. ANPR: confianza, revisión humana, errores y retención limitada de imágenes.

## 10. Analítica

Ocupación observada vs estimada, capacidad, horas pico, permanencia, rotación, ingresos, ingresos por espacio, reservas, cancelaciones, incidencias, métodos de pago, caja y salud de dispositivos. Filtros por sede/período, exportaciones y comparación. Definir fórmula, fuente y denominador de cada métrica. Predicción de demanda y anomalías solo con datos suficientes y evaluación medible. No inventar resultados.

## 11. Arquitectura inicial (propuesta, no decisión cerrada)

Monolito modular antes de microservicios. Next.js/React/TypeScript, Tailwind, componentes propios, FastAPI/Python, PostgreSQL/Supabase, Supabase Auth, SVG/Konva/Canvas para planos, Redis/workers cuando se justifique, MQTT/Mosquitto, Docker, GitHub Actions, Cloudflare/AWS según costos y requisitos. Playwright, Pytest, Vitest, OpenAPI. Expo/React Native como fase posterior opcional.

Dominios: identidad/organizaciones, instalaciones, acceso/sesiones, ocupación/asignación, reservas, tarifas, pagos/caja, dispositivos/eventos, notificaciones, analítica y auditoría. Diseñar contratos API y eventos, migraciones, índices, integridad referencial, transacciones y estrategia de publicación de eventos fiable. Evaluar outbox y reconciliación. No introducir tecnologías por apariencia.

## 12. Seguridad y privacidad

Threat model, autenticación, autorización en backend, aislamiento multi-tenant y RLS cuando corresponda, pruebas negativas de acceso cruzado, mínimo privilegio, validación de entradas, rate limiting, protección de sesiones y QR, secretos fuera del repositorio, TLS, credenciales de dispositivos, auditoría de acciones sensibles, retención de placas/imágenes, backups y restauración probada. No usar datos personales reales en demo pública. Revisar normativa de videovigilancia, pagos y facturación antes de producción. No declarar certificaciones no verificadas.

## 13. Matriz inicial de riesgos y pruebas

| Riesgo                                 | Mitigación / prueba requerida                        |
| -------------------------------------- | ---------------------------------------------------- |
| Dos conductores reciben la misma plaza | Restricciones y transacciones; prueba concurrente    |
| Vehículo en plaza incorrecta           | Estado no verificado, alerta y conciliación          |
| Sensor averiado o desconectado         | Heartbeat, caducidad y estado desconocido            |
| Entrada detrás de otro vehículo        | Detección de paso, incidente y revisión              |
| Placa incorrecta o ticket perdido      | Confianza, verificación alternativa y auditoría      |
| Reserva no utilizada                   | Expiración y política de no-show                     |
| Webhook duplicado o fuera de orden     | Idempotencia, transición válida y conciliación       |
| Pago confirmado pero salida tardía     | Gracia posterior al pago y recálculo                 |
| Fraude interno/descuadre de caja       | Roles, doble autorización cuando proceda y auditoría |
| Caída de internet/electricidad         | Gateway, recuperación, pruebas de reconexión         |
| Acceso cruzado entre empresas          | Autorización y pruebas de aislamiento                |
| Barrera falla o vehículo atrapado      | Procedimiento seguro de emergencia                   |
| Cambios de plano con sesiones activas  | Validación y publicación versionada                  |
| Fallo de despliegue/migración          | Backups, rollback y restauración probada             |

Ampliar con probabilidad, impacto, responsable, mitigación y prueba vinculada durante descubrimiento.

## 14. Roadmap y criterios de entrega

0. Descubrimiento: competidores (Parkable, SKIDATA, FLASH, ParkHub, SpotHero, AirGarage), problemas reales, pagos, hardware, costos, riesgos, arquitectura y dirección visual. Fuentes verificables.
1. Fundamentos: repositorio, CI, autenticación, organizaciones, roles, DB y diseño.
2. MVP operativo Essential: instalaciones, capacidad, sesiones, QR, entrada/salida, tarifas, cobro efectivo/sandbox, auditoría y consola operativa. Completar flujo vertical antes de expandir.
3. Mapa y editor 2D, estados y actualización en tiempo real.
4. PWA, reservas, pagos integrados y notificaciones.
5. Caja avanzada, conciliación, reportes, suscripciones SaaS.
6. Simulador IoT, MQTT, dispositivos, gateway y maqueta opcional.
7. ANPR, optimización y predicción justificadas.
8. Auditoría final, rendimiento, accesibilidad, despliegue, documentación y caso de estudio.

Reordenar dependencias tras investigación. Cada fase termina con versión funcional, pruebas, revisión independiente y documentación. Pruebas unitarias, integración, E2E, concurrencia, permisos, pagos, eventos duplicados/desordenados, offline, hardware simulado, responsive, accesibilidad, regresión visual, carga y recuperación. No aceptar botones falsos ni datos ficticios sin etiqueta.

## 15. Contexto persistente y traspasos

Mantener este archivo como resumen estable; no convertirlo en un log interminable. Crear en el repositorio:

- `AGENTS.md`: instrucciones operativas para Codex y otros agentes.
- `CLAUDE.md`: instrucciones de coordinación para Claude y referencia a este archivo.
- `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/SECURITY.md`, `docs/TEST_PLAN.md`, `docs/DESIGN_SYSTEM.md`, `docs/ROADMAP.md`, `docs/adr/`.
- `docs/STATUS.md`: fase actual, tareas completadas, pendientes, bloqueos, rama/commit, pruebas ejecutadas y siguiente tarea concreta.
- `docs/HANDOFF.md`: último traspaso entre agentes, cambios, evidencia, comandos y decisiones pendientes.

Al iniciar sesión: leer este archivo, STATUS, HANDOFF y solo documentación relevante; inspeccionar git status y cambios recientes antes de editar. No releer toda la conversación ni todo el repositorio sin necesidad. Al cerrar una tarea: actualizar STATUS/HANDOFF, registrar decisiones duraderas en ADR y enlazar PR/commit y resultados reales de pruebas. No incluir secretos. Si documentación y código difieren, investigar y reconciliar; no inventar estado.

## 16. Estado actual y decisiones pendientes

- Implementación, repositorio, despliegue y pruebas: no verificados; no afirmar que existen.
- Nombre PARKOS, stack, diseño, roadmap y modalidades: propuestas pendientes de validación.
- Integración Claude–Codex: declarada como posible por la propietaria, pendiente de prueba.
- Proveedores de pago, facturación, hardware, costos y normativa: pendientes de investigación.
- Próxima tarea: descubrimiento y auditoría crítica de requisitos; presentar MVP, arquitectura, riesgos, costos, dirección visual y decisiones que requieren aprobación. No iniciar implementación masiva antes de aprobar el plan.

## 17. Definición de éxito

Demo pública segura con datos identificados, flujo completo desde entrada hasta salida, pago sandbox verificable, mapa actualizado, excepciones y recuperación, repositorio profesional, documentación reproducible, CI/CD, pruebas, manual de operación y caso de estudio. Distinguir implementado, probado, simulado, pendiente y dependiente de terceros. La propietaria debe poder explicar y defender las decisiones técnicas en una entrevista. La preparación comercial real requiere piloto, validación de hardware, seguridad, pagos y requisitos legales.
