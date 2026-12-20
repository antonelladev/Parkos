# Parkos en local

Usa Node 26 y pnpm 12.30.1 desde la carpeta principal del proyecto.

1. La primera vez, ejecuta `pnpm install --frozen-lockfile`.
2. Abre Docker Desktop. Si la base está apagada, ejecuta `pnpm db:start` y espera a que termine. Si ya está encendida, continúa.
3. Ejecuta `pnpm dev`. Comprueba los puertos, consulta el CLI local, verifica Auth, compila el API y los paquetes compartidos y arranca ambos servidores. Si un puerto está ocupado, cierra el servidor anterior con Ctrl+C en su terminal.
4. Abre [Parkos](http://localhost:3000). Mantén esa terminal abierta. Ctrl+C detiene web y API. La base sigue encendida.

El catálogo está en [/design](http://localhost:3000/design). La web escucha en 127.0.0.1 y el [API](API.md) en 127.0.0.1:3001. Para depurar por separado, tras `pnpm build` usa `node apps/web/local.mjs api` y `node apps/web/local.mjs web` en terminales con el CLI local en PATH mediante `pnpm exec node`. El modo web sirve la compilación.

## Configuración

El arranque usa los valores locales de .env.example para el API. La web valida al usarlas las variables de apps/web/.env.example. NEXT_PUBLIC_SUPABASE_URL apunta a http://127.0.0.1:54321 y NEXT_PUBLIC_SUPABASE_ANON_KEY se obtiene en memoria de supabase status. No copies claves al repositorio ni uses claves de servicio. Next lee ambas en el servidor durante la petición y entrega solo la configuración pública al cliente de Auth. PARKOS_API_URL apunta a http://127.0.0.1:3001 y queda en el servidor.

## Recorrido

Crea una cuenta con correo y contraseña. En local se entra sin confirmar el correo. Crea tu organización y revisa el identificador sugerido. Con una organización entras directamente. Con varias, elige una y cambia desde su nombre en el menú. Propietarios y administradores pueden crear instalaciones. La zona inicial es America/La_Paz y la moneda BOB. En móvil abre Menú para acceder a Mi cuenta y cerrar sesión.

## Pruebas del operador

Con la base encendida, ejecuta `pnpm test:e2e` con Chromium de Playwright instalado o `PARKOS_E2E_CHANNEL=chrome pnpm test:e2e` con Chrome instalado. Playwright arranca los servidores que falten y fuera de CI reutiliza los existentes. Para comprobar la compilación deja ambos puertos libres. Las trazas están desactivadas.

El recorrido usa dos cuentas temporales, comprueba aislamiento, permisos, navegación, axe y ancho a 390 y 1440 px y limpia los datos en una transacción. PARKOS_TEST_DATABASE_URL admite solo PostgreSQL local como postgres sin parámetros (puerto predeterminado 54322). Auth limita los registros por minuto. Si alcanza el límite, espera antes de repetir. Las capturas de acceso, organizaciones e instalaciones son manuales.

El registro indica un mínimo de seis caracteres. La barra muestra el rol en español y ofrece un selector solo con varias organizaciones. A 390 px, Menú abre la navegación y Escape devuelve el foco al botón. El alta anuncia el éxito y la tarjeta conserva el identificador de zona junto a la ciudad y el desfase GMT actual.

El E2E comprueba el cierre con Escape y reutiliza la sesión de operador para intentar el alta por API. Espera HTTP 403. El último recorrido del operador falló en axe por falta de título en /login. Falta repetirlo tras la corrección.

## Operación

Plazas permite crear series por zona y cambiar disponibilidad. Tarifas acepta punto o coma decimal y convierte a centavos con BigInt. Los cambios rigen para nuevas entradas. Consola permite asignar una plaza compatible, buscar por prefijo y confirmar la salida. Muestra horas locales, estimaciones al consultar y el total al cerrar. Las vistas permiten elegir instalación y usan la API desde el servidor.

## Caja

Desde Caja se abre el turno propio y se cuenta a ciegas al cerrar. El resultado muestra esperado, contado y sobrante, faltante o cuadre. Dueño y administrador ven los cierres en hora local. Consola permite cobrar salidas pendientes en efectivo con vista previa del vuelto o mediante QR simulado. Actualizar consulta el estado del servidor. Un QR pendiente debe confirmarse o cancelarse antes de cerrar.

## Mapa en vivo y Panel

En Instalaciones se puede marcar la instalación como DEMO únicamente al crearla. En Plazas, Acomodar permite seleccionar con clic, Enter o espacio, mover con flechas, girar y confirmar el borrado en línea. Los cambios se guardan inmediatamente.

Mapa en vivo (mapa) actualiza el SVG y la lista cada dos segundos con la pestaña visible. En DEMO los gestores pueden simular entradas con tarifa, salidas, fallas y reparaciones. El modo automático elige una acción cada tres segundos y termina al salir. Las sesiones de prueba llevan SIM.

Panel (panel) actualiza cada diez segundos para propietario, administrador y auditor. Muestra ocupación, ingresos del día local, sesiones e incidencias. El importe de sesiones simuladas aparece aparte. El auditor ve la incidencia de cierre sin enlace a la caja restringida.
