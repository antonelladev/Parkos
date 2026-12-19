# Fase 0 — Descubrimiento y auditoría crítica

_Versión 0.1 · 2026-12-19 · Autor: Claude (CTO/arquitecto) · Estado: **para revisión de la propietaria**_

Leyenda de evidencia: **[V]** verificado con fuente enlazada · **[P]** conocimiento general/público no re-verificado en esta sesión · **[S]** suposición o hipótesis a validar.

---

## 0. Resumen ejecutivo (leer esto primero)

1. **El alcance escrito es de un producto de 2–3 años, no de un MVP.** Si se intenta todo a la vez, el resultado será amplio y frágil. Propongo un MVP vertical ("Essential + mapa vivo + simulador") que se demuestra de punta a punta, y dejar ANPR, barreras reales, gateway físico, suscripciones SaaS y app nativa para después.
2. **El nombre "PARKOS" tiene conflicto**: Parkos es una marca activa de reservas de estacionamiento en aeropuertos en varios países (parkos.com, parkos.co.uk, parkos.com.au) [V](<[eu.parkos.com/about-us](https://eu.parkos.com/about-us.html)>). Para un producto del mismo sector es un riesgo de marca y de SEO. Recomiendo renombrar antes de diseñar identidad.
3. **Stack: recomiendo un solo lenguaje (TypeScript) en lugar de Next.js + FastAPI.** Dos backends (FastAPI + Supabase/Next) duplican validación, tipos, autenticación y CI, y encarecen cada tarea de Codex y cada revisión de Claude. Python se reserva para ANPR/analítica (Fase 7), como worker aislado. Es una decisión tuya (ver §11).
4. **Faltaba un requisito crítico: operación offline sin hardware.** En Bolivia los cortes de internet son un riesgo real [S]. La modalidad Essential no tiene gateway; la consola del operador debe registrar entradas/salidas y cobros en efectivo sin conexión y conciliarlos después. Es el diferenciador técnico más defendible en una entrevista.
5. **Pagos en Bolivia: QR interoperable es el método principal**, no la tarjeta. El BCB lanzó OpenBCB (gratuito: generación de QR, verificación en tiempo real, notificaciones) [V] ([Mobile Time](https://www.mobiletime.com.br/noticias/21/10/2025/bc-bolivia-openbcb-pagamentos-qr-code/)). Ningún proveedor está contratado; el MVP usa un **proveedor simulado rotulado** detrás de una interfaz de adaptador.
6. **Codex Dispatch no funciona todavía** desde esta sesión (MCP no conectado). Hay ruta alternativa (issues + PRs). Requiere tu permiso mañana.

---

## 1. Verificación de herramientas

| Herramienta                   | Estado real                                                                                                                                  | Uso previsto                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Codex Dispatch                | Skill instalada; **servidor MCP de Codex no conectado** (ni cloud ni MCP local de la Mac). `~/.codex` existe en la Mac. **No funcional aún** | Implementación principal tras activarlo   |
| GitHub (gh)                   | Autenticado como `antonelladev`; lectura/escritura en repos existentes; **no puede crear repos** desde esta sesión                           | Fuente de verdad, issues, PRs             |
| Firecrawl / WebSearch         | Funcionan                                                                                                                                    | Investigación                             |
| Context7                      | Disponible                                                                                                                                   | Documentación de librerías al implementar |
| Supabase MCP                  | Disponible (no usado: crear proyecto requiere tu aprobación)                                                                                 | Postgres + Auth                           |
| Playwright (Mac)              | MCP local anunciado en la Mac                                                                                                                | E2E reales cuando haya app                |
| Cloudflare, AWS, Netlify      | Disponibles; no usados                                                                                                                       | Despliegue según ADR-0004                 |
| Canva, Pixelwright, R3, Unity | Disponibles; **no justificados** para el núcleo                                                                                              | Posible material de presentación          |
| Perplexity, Gmail, M365       | No necesarios en Fase 0                                                                                                                      | —                                         |

---

## 2. Análisis competitivo

| Producto                          | Segmento                                                           | Fortalezas                                                                                                                                 | Debilidades/oportunidad                                  | Modelo                                                   |
| --------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- | -------------------------------------------------------- |
| **SKIDATA**                       | PARCS enterprise (aeropuertos, centros comerciales)                | Hardware propio robusto, ecosistema (SKIDATA Connect), EV y pagos [V](<[skidata.com](https://www.skidata.com/solutions/mobility-parking)>) | Caro, implantación larga, UX de software anticuada [P]   | Hardware + licencias + mantenimiento [P]                 |
| **FlashParking (FlashPARCS)**     | PARCS cloud EE. UU.                                                | Control de acceso y revenue cloud, kioscos [V](<[Capterra](https://www.capterra.com/p/142722/Flash-Valet/)>)                               | Atado a su hardware y al mercado de EE. UU. [P]          | Hardware + SaaS [P]                                      |
| **AirGarage**                     | Operador "full-stack" de lotes                                     | Precio dinámico, LPR sin barreras, enforcement [V](<[airgarage.com](https://www.airgarage.com/)>)                                          | Es operador, no software para terceros                   | Reparto de ingresos (~70/30 según fuente secundaria) [P] |
| **Parkable**                      | Estacionamiento corporativo/compartido                             | Reservas de plazas de empleados, app simple [V](<[Capterra](https://capterra.com/p/199616/Parkable-for-Business/)>)                        | No resuelve cobro público ni caja                        | Suscripción por plaza [P]                                |
| **ParkHub**                       | Eventos/estadios                                                   | Cobro rápido en eventos, analítica de ingresos [P]                                                                                         | Nicho de eventos                                         | SaaS + transacción [P]                                   |
| **SpotHero**                      | Marketplace de reservas para conductores                           | Demanda/distribución [P]                                                                                                                   | No gestiona la operación                                 | Comisión por reserva [P]                                 |
| **Soluciones locales en Bolivia** | Tickets en papel, software de caja genérico, sistemas a medida [S] | Bajo costo                                                                                                                                 | Sin mapa, sin QR, sin conciliación, sin multiempresa [S] | Licencia única [S]                                       |

**Oportunidad defendible:** software-first que funciona sin hardware (Essential), con pagos QR locales, operación offline y crecimiento progresivo a sensores/ANPR. Ninguno de los grandes apunta a operadores medianos latinoamericanos con QR interoperable [S — validar con entrevistas].

**Acción recomendada (gratis, alto valor):** 5 entrevistas a operadores reales (centro comercial, clínica, universidad, edificio de oficinas, estacionamiento privado) en La Paz/Santa Cruz/Cochabamba antes de fijar precios.

---

## 3. Pagos, facturación y normativa (Bolivia)

| Tema                  | Hallazgo                                                                                                                                                                                                                                                                           | Implicancia                                                                                                                                                                       |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| QR interoperable      | Uso masivo y en crecimiento; ASFI y BCB lo destacan [V](<[ASFI](https://asfi.gob.bo/sites/default/files/2025-07/El%20uso%20del%20QR%20ha%20dinamizado%20el%20sistema%20de%20pagos%20en%20Bolivia.pdf)>)                                                                            | Método principal de la PWA y de la caja                                                                                                                                           |
| OpenBCB               | Herramienta gratuita del BCB: genera QR, consulta estado en tiempo real, notifica [V] ([Mobile Time](https://www.mobiletime.com.br/noticias/21/10/2025/bc-bolivia-openbcb-pagamentos-qr-code/))                                                                                    | Candidato principal a investigar (requisitos de acceso para privados: **por verificar**)                                                                                          |
| dLocal                | Bolivia: tarjetas, transferencia, QR, Multipago, Wabi, QR recurrente (Domicíliate); BOB, mínimo 1 BOB, CI/NIT requerido [V] ([dLocal docs](https://docs.dlocal.com/docs/bolivia))                                                                                                  | Opción internacional; contrato enterprise [S]                                                                                                                                     |
| EBANX                 | Ofrece PagosNet como método en Bolivia [V] ([EBANX docs](https://docs.ebanx.com/docs/payments/guides/accept-payments/api/bolivia/pagosnet))                                                                                                                                        | Alternativa a integración directa con PagosNet                                                                                                                                    |
| Libélula              | Pasarela boliviana; tap-to-phone con Visa/Cybersource [V] ([Visa Bolivia](https://www.visa.com.bo/acerca-de-visa/sala-de-noticias/notas-de-prensa/visa-protege-1400-transacciones-comercio-electronico-con-solucion-cybersource.html)). Documentación pública de API no encontrada | Requiere contacto comercial                                                                                                                                                       |
| Stripe / Mercado Pago | Bolivia no figura en la lista de países de Stripe [P](<[stripe.com/global](https://stripe.com/global)>)                                                                                                                                                                            | Solo para suscripción SaaS si la entidad facturadora está en otro país                                                                                                            |
| Facturación fiscal    | SIN usa el Sistema de Facturación Virtual (electrónica en línea, computarizada en línea, portal web); CUFD/CUF; calendarios por grupos de contribuyentes [V](<[EDICOM](https://edicomgroup.com/es/blog/como-es-la-factura-electronica-en-bolivia)>)                                | El **tenant** es el contribuyente. PARKOS emite comprobante comercial y se integra con un proveedor de facturación autorizado (adaptador) — no emitir facturas fiscales en el MVP |
| Datos personales      | No se encontró ley nacional integral vigente; hay normativa municipal (Coroico 2023) y anteproyectos; la Acción de Protección de Privacidad constitucional sí existe [V](<[eju.tv](https://eju.tv/?p=3495486)>), [P]                                                               | Diseñar a estándar GDPR: minimización, retención de placas/imágenes, consentimiento, acceso restringido. Revalidar antes de producción                                            |

**Regla de diseño:** `PaymentProvider` (crear intención, consultar estado, verificar webhook, reembolsar) con implementaciones `SimulatedProvider` (MVP, rotulado), `OpenBCBProvider`, `DLocalProvider`… Cada pago tiene estado propio, independiente de la sesión.

---

## 4. Auditoría crítica de la propuesta

### 4.1 Problemas de alcance y orden

| #   | Problema                                                                                                             | Propuesta                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | 22 entregables finales + 8 fases ≈ producto de años. Riesgo de "todo al 60 %"                                        | MVP vertical (§6) con fecha y criterios de salida                                                                                          |
| A2  | El simulador IoT está en Fase 6, pero la demo pública, el mapa vivo y las pruebas de concurrencia lo necesitan antes | Simulador básico en la Fase 3 (junto al mapa)                                                                                              |
| A3  | Suscripciones SaaS (Fase 5) antes de tener un cliente real                                                           | Postergar cobro SaaS; planes como configuración de límites                                                                                 |
| A4  | Editor 2D completo (capas, carriles, dispositivos, versionado) es un proyecto en sí                                  | Editor v1: pisos, sectores, plazas (rect + rotación), entradas/salidas, tipos especiales, borrador/publicar. Carriles y dispositivos en v2 |
| A5  | 10 roles predefinidos desde el inicio                                                                                | Permisos granulares + 5 roles semilla (owner, admin, operator, cashier, auditor); el resto se crea como plantilla después                  |
| A6  | Reservas en el MVP sin entender cómo garantizar capacidad en modo "por capacidad"                                    | Reservas en Fase 4 con modelo de "cupo" por zona, no por plaza, salvo que la plaza esté verificada                                         |
| A7  | App nativa Expo mencionada                                                                                           | Fuera de alcance hasta tener PWA validada                                                                                                  |

### 4.2 Requisitos faltantes encontrados

1. **Operación offline de la consola** (Essential sin gateway): cola local cifrada, numeración de tickets offline sin colisiones (prefijo por dispositivo + contador), conciliación al reconectar, límites (no confirma pagos electrónicos offline).
2. **Turnos del personal** ligados a caja: la apertura/cierre de caja pertenece a un turno y a un dispositivo.
3. **Tickets QR firmados** (HMAC/Ed25519 con id de instalación) para validarlos offline y evitar falsificación; rotación de claves.
4. **Validaciones comerciales** (tienda valida el ticket): requiere un rol "comercio aliado" externo con permisos mínimos.
5. **Abonados/mensuales**: placas autorizadas, lista blanca y "anti-passback" (no entrar dos veces sin salir).
6. **Fin de día operativo** distinto de medianoche (cierre contable a las 03:00, por ejemplo).
7. **Moneda y redondeo boliviano**: precios en BOB con centavos, pero el efectivo real redondea a 0,10/0,50 — regla de redondeo de efectivo configurable y registrada.
8. **Datos demo aislados**: organización "Demo" con bandera `is_demo`, reseteo programado, nada real.
9. **Exportación de datos del tenant** y baja de organización (portabilidad, retención).
10. **Observabilidad**: logs estructurados con `organization_id` y `request_id`, sin PII.
11. **Feature flags por modalidad** (Essential/Smart/Enterprise) sin bifurcar código.
12. **Accesibilidad operativa**: la consola debe operarse con teclado y lector de códigos (que emula teclado) sin ratón.

### 4.3 Decisiones de dominio que propongo (para ADR-0003)

- **Ticket ≠ sesión**: el ticket es una credencial; la sesión es el hecho. Un ticket perdido se reemplaza sin cerrar la sesión (con tarifa de pérdida configurable y auditada).
- **Ocupación por observaciones**: tabla append-only `occupancy_observations(source, confidence, observed_at, expires_at)`; el estado del espacio es una **proyección** calculada, con `unknown` cuando expira la evidencia.
- **Asignación** con restricción de exclusión en Postgres (`EXCLUDE USING gist (space_id WITH =, period WITH &&)`) para imposibilidad física de doble asignación, no solo lógica de aplicación.
- **Tarifas versionadas e inmutables**: la sesión guarda `tariff_version_id`; el cálculo es una función pura con pruebas por propiedades (property-based) y tabla de casos dorados.
- **Dinero**: `bigint` en centavos + `currency char(3)`.
- **Outbox transaccional** para eventos de dominio (notificaciones, realtime, webhooks salientes).
- **Idempotencia**: `Idempotency-Key` en todos los POST mutables desde clientes y dispositivos; tabla de claves con hash de payload.

---

## 5. Matriz de riesgos (ampliada)

Escala: Impacto (I) y Probabilidad (P) de 1 a 5. Prioridad = I×P.

| #   | Riesgo                                           | I   | P   | Pri | Mitigación                                                                             | Prueba asociada                                     |
| --- | ------------------------------------------------ | --- | --- | --- | -------------------------------------------------------------------------------------- | --------------------------------------------------- |
| R1  | Acceso cruzado entre organizaciones              | 5   | 3   | 15  | Tenant en cada consulta + RLS + pruebas negativas generadas por endpoint               | Suite `tenant-isolation` en CI                      |
| R2  | Doble asignación de plaza                        | 4   | 4   | 16  | Restricción EXCLUDE + transacción                                                      | Prueba concurrente 50 solicitudes simultáneas       |
| R3  | Pago duplicado/webhook repetido o fuera de orden | 5   | 4   | 20  | Idempotencia, máquina de estados, verificación de firma, conciliación                  | Replay de webhooks desordenados                     |
| R4  | Sesión marcada pagada por redirección            | 5   | 2   | 10  | Solo webhook/consulta servidor                                                         | Prueba que redirección sin webhook ≠ pagado         |
| R5  | Caída de internet en caseta                      | 4   | 4   | 16  | Consola offline, tickets firmados, cola durable                                        | E2E con red desconectada y reconexión               |
| R6  | Fraude interno (anulaciones, descuentos, caja)   | 4   | 3   | 12  | Permisos, doble autorización para anular/reembolsar, auditoría inmutable, arqueo ciego | Pruebas de permisos + auditoría                     |
| R7  | Manipulación de tarifas retroactiva              | 4   | 2   | 8   | Versiones inmutables, publicación con fecha efectiva                                   | Recalcular sesión antigua tras cambio → mismo monto |
| R8  | Ticket QR falsificado/reutilizado                | 4   | 3   | 12  | Firma, un solo uso de salida, anti-passback                                            | Pruebas de ticket alterado/repetido                 |
| R9  | Sensor obsoleto muestra "libre"                  | 3   | 4   | 12  | Expiración de evidencia → `unknown`                                                    | Simulador con desconexión                           |
| R10 | Cambios del plano con sesiones activas           | 3   | 3   | 9   | Publicación versionada; bloqueo de borrado de plazas ocupadas/reservadas               | Prueba de publicación rechazada                     |
| R11 | Placa mal leída / duplicada                      | 3   | 4   | 12  | Normalización, confianza, revisión humana (Fase 7)                                     | Casos con placas similares                          |
| R12 | Evacuación bloqueada por deuda/software          | 5   | 1   | 5   | Apertura manual siempre posible y auditada; hardware con mecanismo propio              | Procedimiento documentado + prueba de rol           |
| R13 | Migración fallida en producción                  | 4   | 2   | 8   | Migraciones expand/contract, backups, restauración probada                             | Simulacro de restauración por fase                  |
| R14 | Conflicto de marca "PARKOS"                      | 3   | 4   | 12  | Renombrar antes de identidad                                                           | Búsqueda de marca SENAPI + dominios                 |
| R15 | Alcance excesivo → nada termina                  | 5   | 4   | 20  | MVP vertical, criterios de salida por fase                                             | Revisión de alcance en cada fase                    |
| R16 | Dependencia de proveedores de pago sin sandbox   | 4   | 4   | 16  | Adaptador + simulador rotulado; contacto comercial temprano                            | Contrato de adaptador con pruebas compartidas       |
| R17 | Free tier pausa la demo pública                  | 2   | 4   | 8   | Ping programado o Pro cuando haya demo pública (gasto a aprobar)                       | Monitor de disponibilidad                           |
| R18 | Datos personales (placas) sin base legal clara   | 4   | 3   | 12  | Minimización, retención configurable, aviso de privacidad                              | Prueba de purga por retención                       |
| R19 | Reloj desfasado en dispositivos offline          | 3   | 3   | 9   | Tiempo de servidor como fuente; registrar desfase                                      | Prueba con reloj adelantado/atrasado                |
| R20 | Coste de tokens/consumo de Claude                | 3   | 4   | 12  | Codex implementa; Claude especifica y revisa; documentos de traspaso cortos            | —                                                   |

---

## 6. Alcance propuesto

### MVP (v0.1 "Essential vivo") — objetivo: demo pública de punta a punta

- Multiempresa: organizaciones, instalaciones, miembros, roles semilla, permisos, invitaciones.
- Instalación con pisos/zonas/plazas (modo por capacidad **y** por plaza).
- Consola del operador: entrada por placa o ticket QR, salida, búsqueda, ticket perdido, excepción autorizada, **modo offline**.
- Motor de tarifas v1: fracción/hora/día, gratuidad inicial, gracia post-pago, tope diario, tarifa por tipo de vehículo, nocturna. Versionado.
- Pagos: efectivo + QR **simulado rotulado**; intención de pago, webhooks firmados simulados, idempotencia.
- Caja v1: turno, apertura, cobros, cierre con arqueo ciego y diferencia.
- Mapa 2D en tiempo real + editor v1 + **simulador** de entradas/salidas/ocupación/fallos.
- Auditoría de acciones sensibles.
- Panel: ocupación actual, ingresos del día, sesiones activas, incidencias (con fórmulas definidas).
- Landing comercial.

### v0.2 — Conductor

PWA instalable, ticket digital, sesión activa, costo estimado, pago QR (simulado o proveedor real si hay credenciales), comprobante, historial, invitado sin cuenta, reservas por cupo.

### v0.3 — Comercial

Validaciones de comercios, abonados/mensuales, reembolsos con doble autorización, conciliación, reportes exportables, adaptador de facturación.

### v0.4 — IoT real

MQTT, registro de dispositivos con credenciales, heartbeats, gateway local, maqueta ESP32.

### v1.0+ — Enterprise

ANPR (worker Python), barreras con controlador certificado, predicción de demanda (solo con datos suficientes), superadministración SaaS con cobro.

**Fuera de alcance explícito hasta nuevo aviso:** app nativa, 3D, microservicios, Kubernetes, IA generativa.

---

## 7. Arquitectura inicial recomendada

> **Decisión tomada (2026-12-19):** la propietaria eligió TypeScript de punta a punta (opción A). Ver ADR-0002, estado Aceptada.

```
            ┌───────────── Cloudflare (DNS, WAF, CDN) ─────────────┐
            │                                                       │
  Landing (Next.js, estático)   App web (Next.js: admin + consola PWA offline + PWA conductor)
                                         │  HTTPS (OpenAPI, JSON)
                                 API modular TypeScript (Fastify/Hono)
                     ┌──────────┬───────────┬────────────┬───────────┐
                     identity  facilities  sessions   tariffs   payments   devices  audit  analytics
                                         │  transacciones + outbox
                                 PostgreSQL (Supabase) + RLS · Supabase Auth
                                         │
                     Worker (outbox → realtime/notificaciones/webhooks) · Simulador IoT
                     (Fase 6: broker MQTT; Fase 7: worker Python ANPR)
```

- **Monorepo** pnpm + Turborepo: `apps/web`, `apps/api`, `apps/simulator`, `packages/domain` (máquinas de estado, motor de tarifas — puro y 100 % probado), `packages/contracts` (zod → OpenAPI y tipos), `packages/ui` (design system), `packages/db` (Drizzle + migraciones SQL).
- **Por qué un API separado del Next.js** aunque sea TypeScript: lo consumirán dispositivos, gateway y PWA; debe versionarse y probarse independientemente.
- **Realtime**: SSE desde el API (simple, controlable, autorizado por tenant) en lugar de depender de Supabase Realtime con RLS. Reevaluar si escala.
- **Offline**: consola como PWA con IndexedDB + cola de comandos con `Idempotency-Key` generada en cliente.
- **Alternativa B (tu propuesta original)**: Next.js + FastAPI + Supabase. Válida y buena para mostrar Python, pero: dos ecosistemas de tipos, validación duplicada, dos pipelines, más tokens por tarea. Ver ADR-0002.

---

## 8. Modelo comercial (hipótesis a validar)

- **Suscripción por instalación y modalidad**, en BOB, con límites por plazas/dispositivos: Essential (bajo, sin hardware), Smart (+ por sensor/zona), Enterprise (cotización).
- **Ingresos adicionales**: implementación/configuración, capacitación, soporte con SLA, hardware vía socios integradores (no fabricar).
- **Opcional**: comisión pequeña por pago digital procesado (requiere acuerdos con pasarela).
- **No publicar precios** hasta tener entrevistas; la landing usa "Solicitar demo".
- Cifras concretas: **no las invento**. Las fijamos tras 5 entrevistas y un análisis de costo por tenant.

---

## 9. Costos y dependencias externas (fase de desarrollo)

| Recurso                                           | Plan                            | Costo                                                          | Nota                                                                                |
| ------------------------------------------------- | ------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| GitHub privado + Actions                          | Free                            | $0 [P]                                                         | Minutos limitados en repos privados                                                 |
| Supabase                                          | Free (2 proyectos)              | $0 [V](<[supabase.com/pricing](https://supabase.com/pricing)>) | Los proyectos Free pueden pausarse por inactividad; Pro **$25/mes** no se pausa [V] |
| Hosting web (Cloudflare Pages / Netlify / Vercel) | Free                            | $0 [P]                                                         | Elegir uno en ADR-0004                                                              |
| API (Fly.io / Render / Cloudflare Workers / AWS)  | Free/bajo                       | $0–7/mes [S]                                                   | A decidir; nada se crea sin aprobación                                              |
| Dominio                                           | Subdominio de `antonella.cloud` | $0                                                             | Dominio propio tras elegir nombre                                                   |
| Broker MQTT                                       | Mosquitto local en Docker       | $0                                                             | Gestionado solo en v0.4                                                             |
| Pasarelas de pago                                 | —                               | Comisiones por transacción, contratos                          | Requiere entidad legal/NIT del tenant [S]                                           |
| Hardware maqueta ESP32                            | —                               | ~$30–60 [S]                                                    | Opcional                                                                            |

**Total previsto hasta demo pública: $0**, con un posible $25/mes si la demo debe estar siempre encendida (decisión tuya).

---

## 10. Dirección visual (propuesta para prototipo)

**Concepto: "Señalética de precisión".** Inspirado en la señalización vial y de aeropuertos, no en dashboards genéricos.

- **Tipografía**: una sans geométrica-técnica para UI y una mono tabular para placas, montos y tiempos (cifras tabulares obligatorias en consola y caja). Candidatas a evaluar: Inter Tight/Geist + JetBrains Mono o Geist Mono (todas con licencia abierta) [P].
- **Color**: base neutra cálida (asfalto/concreto), un acento único de alta visibilidad (ámbar señalético) y semánticos estrictos para estados de plaza: libre, ocupada, reservada, desconocida (patrón rayado, no solo color — accesible para daltónicos), mantenimiento.
- **Forma**: rejilla de plano como motivo de marca (líneas de demarcación), esquinas medias, sin glassmorphism ni gradientes decorativos.
- **Movimiento**: transiciones de estado de plazas (≤200 ms) con propósito; respeta `prefers-reduced-motion`.
- **Tres tonos de producto**: landing expresiva (plano isométrico animado del producto real), consola densa y rápida (modo oscuro por defecto para casetas), PWA del conductor luminosa y de un solo pulgar.
- **Entregable siguiente**: 3 pantallas prototipo (landing hero, consola de entrada/salida, mapa en vivo) como artefacto navegable para tu aprobación, antes de que Codex implemente pantallas.

---

## 11. Criterios de aceptación del MVP (resumen)

1. Un operador registra entrada, el conductor sale y paga; la sesión se cierra con monto correcto según la versión de tarifa — E2E Playwright.
2. Con la red desconectada, la consola registra 20 entradas/salidas y cobros en efectivo; al reconectar se concilian sin duplicados.
3. 50 asignaciones simultáneas a la misma plaza → exactamente 1 éxito.
4. Ningún endpoint devuelve datos de otra organización (suite generada; 0 fallos).
5. Webhooks duplicados y desordenados no duplican pagos ni retroceden estados.
6. El cierre de caja muestra diferencias entre efectivo declarado y esperado, auditado.
7. Lighthouse/axe: 0 violaciones críticas de accesibilidad en las pantallas principales.
8. Todo dato/pago/dispositivo simulado aparece rotulado en UI y API.

Detalle por historia en `docs/PRD.md` (pendiente de aprobación del alcance).

---

## 12. Decisiones que requieren tu aprobación

| #   | Decisión             | Mi recomendación                                                                                                                            |
| --- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Nombre del producto  | ✅ **Decidido: Parkos** (la propietaria acepta el riesgo de marca con parkos.com; revisar SENAPI y dominio antes del lanzamiento comercial) |
| D2  | Stack                | ✅ **Decidido:** TypeScript de punta a punta (Next.js + API Fastify/Hono + Postgres/Supabase); Python solo para ANPR futuro                 |
| D3  | Alcance del MVP      | ✅ **Decidido:** el de §6 ("Essential vivo" con mapa, editor v1, simulador y offline)                                                       |
| D4  | Hosting de la demo   | Cloudflare (web) + API en plataforma gratuita; Supabase Free con monitor; $25/mes solo si quieres demo siempre activa                       |
| D5  | Repositorio          | ✅ **Creado:** `antonelladev/parkos`; hacerlo público al tener la demo                                                                      |
| D6  | Codex                | Activar Codex en tu Mac (Remote Control) o usar Codex cloud con issues de GitHub                                                            |
| D7  | Dirección visual     | Aprobar el concepto "Señalética de precisión" para prototipar 3 pantallas                                                                   |
| D8  | Validación comercial | ¿Puedes conseguir 3–5 entrevistas con operadores?                                                                                           |

---

## Fuentes consultadas

- [Parkos — About us](https://eu.parkos.com/about-us.html) · [parkos.com](https://parkos.com)
- [Mobile Time — BCB lanza OpenBCB](https://www.mobiletime.com.br/noticias/21/10/2025/bc-bolivia-openbcb-pagamentos-qr-code/)
- [ASFI — El uso del QR ha dinamizado el sistema de pagos](https://asfi.gob.bo/sites/default/files/2025-07/El%20uso%20del%20QR%20ha%20dinamizado%20el%20sistema%20de%20pagos%20en%20Bolivia.pdf)
- [dLocal — Bolivia](https://docs.dlocal.com/docs/bolivia) · [EBANX — PagosNet](https://docs.ebanx.com/docs/payments/guides/accept-payments/api/bolivia/pagosnet)
- [Visa Bolivia — Libélula tap to phone](https://www.visa.com.bo/acerca-de-visa/sala-de-noticias/notas-de-prensa/visa-protege-1400-transacciones-comercio-electronico-con-solucion-cybersource.html)
- [EDICOM — Factura electrónica en Bolivia](https://edicomgroup.com/es/blog/como-es-la-factura-electronica-en-bolivia)
- [eju.tv — Primera ley municipal de datos (Coroico)](https://eju.tv/?p=3495486)
- [Supabase — Pricing](https://supabase.com/pricing) · [Stripe — Global](https://stripe.com/global)
- [SKIDATA — Mobility & Parking](https://www.skidata.com/solutions/mobility-parking) · [AirGarage](https://www.airgarage.com/) · [Capterra — FlashPARCS](https://www.capterra.com/p/142722/Flash-Valet/) · [Capterra — Parkable](https://capterra.com/p/199616/Parkable-for-Business/)
