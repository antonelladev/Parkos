<div align="center">

# Parkos

**Cada plaza, a la vista.**

Encuentra dónde estacionar, alquila tu garaje o administra tu parqueo, todo en un solo lugar.

[![CI](https://github.com/antonelladev/parkos/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/antonelladev/parkos/actions/workflows/ci.yml)
[![APK](https://github.com/antonelladev/parkos/actions/workflows/apk.yml/badge.svg?branch=main)](https://github.com/antonelladev/parkos/actions/workflows/apk.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs)
![Expo](https://img.shields.io/badge/Expo-58-000020?logo=expo)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-3ecf8e?logo=supabase&logoColor=white)

[**Ver el sitio**](https://parkos.antonella.cloud) · [**Descargar la app para Android**](https://github.com/antonelladev/parkos/releases/download/apk/parkos.apk) · [Documentación](#documentación)

<img src="docs/img/portada.webp" alt="Portada de Parkos con un auto azul oscuro en un garaje" width="100%">

</div>

> **Versión de demostración.** Los pagos por QR de la consola usan un proveedor simulado y las plazas de la portada son un ejemplo. Todo lo simulado está rotulado en pantalla, en el API y en la base de datos.

## Contenido

- [Qué es](#qué-es)
- [Capturas](#capturas)
- [Funciones](#funciones)
- [Arquitectura](#arquitectura)
- [Empezar](#empezar)
- [Calidad](#calidad)
- [Seguridad](#seguridad)
- [Publicación](#publicación)
- [Documentación](#documentación)

## Qué es

Parkos conecta a quien busca estacionamiento con quien tiene espacio, y le da al operador de un parqueo las herramientas para trabajar cada día. Funciona sin instalar equipos.

| Para             | Qué resuelve                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------ |
| **Conductores**  | Ver en el mapa los lugares cercanos, comparar precios y reservar desde el celular.         |
| **Particulares** | Publicar un garaje con fotos, horario y precio, aceptar reservas y cobrar con su QR.       |
| **Parqueos**     | Registrar entradas, salidas y caja, y mostrar a los conductores cuántas plazas les quedan. |

## Capturas

### Elige tu lugar

Vista aérea interactiva de la portada: verde está libre, rojo está ocupado. Al tocar una plaza verde, un auto llega y se estaciona.

<img src="docs/img/plazas.webp" alt="Vista aérea de un parqueo con plazas libres y ocupadas" width="100%">

### Consola del operador

|                                             Mapa en vivo                                              |                                        Panel del día                                        |
| :---------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------: |
| <img src="docs/img/mapa.webp" alt="Mapa en vivo con plazas libres, ocupadas y una fuera de servicio"> | <img src="docs/img/panel.webp" alt="Panel con ocupación, ingresos, sesiones e incidencias"> |

<img src="docs/img/consola.webp" alt="Consola para registrar la entrada de un vehículo" width="100%">

_Capturas tomadas con una instalación DEMO y datos ficticios._

## Funciones

**App para Android**

- Mapa con precio y plazas libres. Los parqueos se distinguen de los garajes particulares.
- Filtros por tipo de lugar, precio, distancia, horario y vehículo.
- Reserva con confirmación del dueño y dirección exacta al confirmar.
- Comprobante de pago con el QR del dueño, y registro de entrada y salida.
- Modo dueño para publicar un espacio, atender solicitudes y ver ganancias.

**Consola web**

- Instalaciones, plazas y tarifas por fracción, hora y día.
- Entradas, salidas y cobros en efectivo o QR simulado, sin cobros dobles.
- Apertura y cierre de caja con diferencias a la vista.
- Mapa en vivo, panel del día y simulador de sensores para demostraciones.
- Publicación del parqueo en la app.

**Todavía no existe:** sensores o cámaras reales, lectura automática de placas, barreras, pagos en línea reales y versión para iPhone.

## Arquitectura

Monolito modular en TypeScript de punta a punta ([ADR-0001](docs/adr/0001-monolito-modular.md), [ADR-0002](docs/adr/0002-stack-tecnologico.md)).

```mermaid
flowchart LR
  A[App Android<br/>Expo] -->|/v1| W
  N[Navegador] --> W
  subgraph AWS[AWS Amplify]
    W[Web<br/>Next.js] --> P[API<br/>Fastify]
  end
  P --> D[(PostgreSQL<br/>Supabase)]
  A --> U[Supabase Auth]
  W --> U
```

| Carpeta              | Contenido                                                      |
| -------------------- | -------------------------------------------------------------- |
| `apps/web`           | Portada y consola del operador. Next.js, React y Tailwind CSS. |
| `apps/api`           | API HTTP. Fastify. En producción corre dentro de la web.       |
| `apps/mobile`        | App para Android. Expo, React Native y MapLibre.               |
| `apps/worker`        | Procesa los eventos pendientes (outbox).                       |
| `packages/domain`    | Reglas de negocio puras: tarifas, tiempos y estados.           |
| `packages/contracts` | Contratos compartidos entre el API y sus clientes.             |
| `packages/db`        | Acceso a PostgreSQL y pruebas de las políticas.                |
| `packages/ui`        | Colores, tipografía y verificación de contraste.               |
| `supabase`           | Migraciones y datos iniciales.                                 |

## Empezar

Requisitos: Node.js 26 (`.nvmrc`), pnpm 12.30.1 y Docker Desktop.

```sh
npm install --global corepack@0.37.0 && corepack enable
pnpm install --frozen-lockfile
pnpm db:start
pnpm dev
```

La web abre en `http://localhost:3000` y el API en `http://127.0.0.1:3001`. Con los dos en marcha, `node scripts/demo-day.mjs` recorre un día completo de trabajo en una instalación DEMO nueva.

La app usa módulos nativos, así que no abre en Expo Go: se prueba con la [APK](https://github.com/antonelladev/parkos/releases/download/apk/parkos.apk).

### Base de datos

Con Docker Desktop activo y las dependencias instaladas con `pnpm install --frozen-lockfile`, el operador puede ejecutar desde la raíz los mismos pasos que CI.

```sh
pnpm db:start
pnpm db:reset
pnpm test:integration
pnpm db:stop
```

**El reset elimina los datos locales de Parkos** y aplica migraciones y seed. El arranque conserva PostgreSQL y Auth para disponer de auth.users. La parada se limita a parkos y conserva sus datos.

Vitest usa por defecto `postgresql://postgres:postgres@127.0.0.1:54322/postgres`. Para otra instancia local de prueba, define `PARKOS_TEST_DATABASE_URL` sin parámetros, con localhost, 127.0.0.1 o [::1] y un usuario capaz de crear fixtures en auth.users y cambiar de rol. Esta variable solo afecta a las pruebas. Cada escenario revierte su transacción. Sin base accesible la integración falla. `pnpm test` sigue siendo independiente. Ver [modelo y políticas](docs/DATA_MODEL.md).

## Calidad

La CI corre en cada pull request y en cada cambio de `main`.

| Comando                 | Qué comprueba                                            |
| ----------------------- | -------------------------------------------------------- |
| `pnpm format:check`     | Formato.                                                 |
| `pnpm lint`             | Código y límites entre módulos.                          |
| `pnpm typecheck`        | Tipos en modo estricto.                                  |
| `pnpm test`             | Pruebas unitarias.                                       |
| `pnpm test:integration` | API y base de datos reales. Requiere la base local.      |
| `pnpm test:e2e`         | Recorridos en el navegador.                              |
| `pnpm check:contrast`   | Contraste de los colores.                                |
| `pnpm test:boundaries`  | Que el dominio no pueda importar desde las aplicaciones. |

## Seguridad

- Cada organización queda aislada con políticas de PostgreSQL (RLS forzado) además de los permisos del API.
- Los cobros llevan clave de idempotencia: repetir una petición no cobra dos veces.
- El mapa en vivo no muestra placas.
- Los secretos se guardan en AWS y nunca en el repositorio.

Si encuentras un problema de seguridad, no abras un issue público: escribe en privado a [@antonelladev](https://github.com/antonelladev).

## Publicación

La web y el API se publican en AWS Amplify, en [parkos.antonella.cloud](https://parkos.antonella.cloud). GitHub Actions compila la APK de prueba al cambiar `main`. Pasos y límites en [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Documentación

| Documento                                           | Para qué sirve                |
| --------------------------------------------------- | ----------------------------- |
| [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md)          | Visión, reglas e invariantes. |
| [`docs/STATUS.md`](docs/STATUS.md)                  | Estado actual y decisiones.   |
| [`docs/API.md`](docs/API.md)                        | Referencia del API.           |
| [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md)          | Modelo de datos y políticas.  |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md)    | Sistema de diseño.            |
| [`docs/WEB.md`](docs/WEB.md)                        | Funcionamiento de la web.     |
| [`docs/EVENTS.md`](docs/EVENTS.md)                  | Eventos del dominio.          |
| [`docs/adr/`](docs/adr/)                            | Decisiones de arquitectura.   |
| [`docs/discovery/`](docs/discovery/)                | Investigación y alcance.      |
| [`CLAUDE.md`](CLAUDE.md) · [`AGENTS.md`](AGENTS.md) | Instrucciones para agentes.   |

---

<div align="center">

Hecho en Bolivia por [Antonella Dev](https://github.com/antonelladev). Todos los derechos reservados.

</div>
