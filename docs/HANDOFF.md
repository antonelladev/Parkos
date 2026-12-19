# HANDOFF — P1-10

Rama `codex/P1-10-shell` hacia main. Portada, registro, acceso, cierre de sesión, selección y alta de organizaciones, listado y alta de instalaciones. [Arranque y recorrido local](WEB.md). La navegación pendiente lleva «Próximamente». Sin datos ni proveedores simulados.

Next 16.5.3, @supabase/ssr 0.10.3, @supabase/supabase-js 2.105.3 y Zod 4.3.6. El proxy refresca cookies sin caché. El servidor verifica claims antes de leer la sesión y envía el token al API con límite de ocho segundos. Los contratos y componentes existentes se reutilizan sin cambios. La configuración pública se lee en ejecución.

## Verificación local

Node 24.18.0 y pnpm 12.30.1. El proyecto pide Node 26.x. Los siete comandos terminaron con código 0.

| Comando              | Resultado                                                          |
| -------------------- | ------------------------------------------------------------------ |
| pnpm format:check    | All matched files use Prettier code style!                         |
| pnpm lint            | 7 successful, 7 total                                              |
| pnpm typecheck       | 9 successful, 9 total, incluidos los tipos de E2E                  |
| pnpm test            | 7 successful, 7 total. Vitest 5.1.2, 32 pruebas, 12 de redirección |
| pnpm build           | 6 successful, 6 total sin configurar variables de la web           |
| pnpm test:boundaries | ESLint rechazó la importación prohibida como se esperaba           |
| pnpm check:contrast  | 45 pares por tema, oscuro y claro                                  |

## Verificación con base real

Ejecutada por el operador con PostgreSQL, Auth, API y Google Chrome reales, en Node 24.18.0.

| Comprobación                             | Resultado                                                                |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| PARKOS_E2E_CHANNEL=chrome pnpm test:e2e  | Tres ejecuciones seguidas correctas, sin restos en la base               |
| axe a 390 y 1440 px                      | Sin violaciones en /login, /app y /app/[orgId]/instalaciones             |
| Acceso a la organización de otro usuario | No encontrado, sin mostrar su nombre                                     |
| Operador                                 | Ve la lista, no ve el formulario y el API responde 403 si fuerza el alta |
| /login?next=//evil.example               | Permanece en el sitio                                                    |
| pnpm dev y SIGTERM                       | Arranca API y web en 127.0.0.1. Cierra con código 0 y libera los puertos |

La primera ejecución detectó la falta de títulos de página, ya corregida. El operador ajustó después el E2E (lectura del token antes de la navegación y búsqueda de la zona horaria) y el tamaño del logo de la portada.

## Pendientes

Verificar Actions con Node 26 y Chromium de Playwright. Auth local limita registros por minuto. Las cookies de sesión son legibles por JavaScript, como define @supabase/ssr. Una página inexistente muestra «No encontrado» con estado HTTP 200 cuando la carga ya empezó a enviarse, y conserva el título de la sección. El servidor de desarrollo no sirve para producción.

Anterior: P1-04 (API y autenticación). Su traspaso está en el historial de git.
