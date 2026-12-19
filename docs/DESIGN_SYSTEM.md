# Sistema visual de Parkos

Ejecuta `pnpm --filter @parkos/web dev` y abre [el catálogo interno](http://localhost:3000/design). Los ejemplos son simulados. Prueba Tab, el puntero y la preferencia de movimiento reducido. El contador solo registra pulsaciones locales.

## Tokens

La tabla completa de valores vive en [tokens.ts](../packages/ui/src/tokens.ts). Tras editarla ejecuta `pnpm --filter @parkos/ui gen:theme` y conserva el CSS generado. El tema predeterminado es oscuro. Usa `data-theme="light"` en el contenedor de una oficina luminosa. El mapeo inline resuelve los colores en cada elemento.

- Usa bg y bg-deep como fondo, surface para tarjetas y surface-raised para mensajes. Reserva border para decoración y border-strong para controles.
- Usa text y text-muted para lectura, accent-text para énfasis, primary y primary-hover con paper para la acción principal. El foco usa focus-ring de 2 px.
- Space Grotesk para titulares, Inter para lectura y JetBrains Mono para datos. Escala de texto 12, 14, 16, 20 y 30 px. Espaciado en múltiplos de 4 px, radios de 4, 8, 10 y 16 px, sombra sm y transiciones de 120 o 200 ms. Respeta movimiento reducido.

## Componentes

| Componente      | Uso                                                                                                                                                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button          | Acción principal, secundaria, discreta o peligrosa. Usa loading durante la espera. Mantén 44 px de alto como mínimo.                                                                                                                                                                |
| Field           | Etiqueta siempre visible. Usa help para instrucciones, error para explicar la corrección y mono para placas e importes.                                                                                                                                                             |
| Badge           | Clasificación breve neutral, informativa, positiva, de advertencia o de peligro. Escribe el significado.                                                                                                                                                                            |
| SimulatedBadge  | Marca cada muestra, proveedor o conjunto simulado de forma visible junto al contenido. Usa SIMULADO o DATOS SIMULADOS.                                                                                                                                                              |
| Card            | Agrupa un tema con CardHeader y CardBody. Usa el nivel de encabezado que corresponda a la página.                                                                                                                                                                                   |
| SpaceTile       | Indicador de lectura con código y estado escrito. Libre lleva contorno sin relleno, ocupada azul, reservada ámbar con tinta oscura, desconocida rayas a 45° con etiqueta oscura y mantenimiento borde discontinuo. Conserva la etiqueta accesible y distingue desconocida de libre. |
| Alert           | Información y éxito se anuncian con status. Reserva alert para advertencias y errores.                                                                                                                                                                                              |
| EmptyState      | Explica la ausencia de resultados y ofrece una acción solo si está disponible.                                                                                                                                                                                                      |
| ConnectionBadge | Indica conexión y operaciones pendientes. El punto pulsa si el usuario admite movimiento.                                                                                                                                                                                           |

## Ampliación

Añade el componente en `packages/ui/src/components`, exporta desde index.ts, conserva ref y semántica nativa y usa clases completas detectables por Tailwind. Incluye variantes en ambos temas del catálogo, pruebas de interacción y axe en ui.test.tsx y pares reales en contrast.mjs. Ejecuta `pnpm test`, `pnpm check:contrast` y `pnpm build`. El script exige 4,5 para texto y 3 para contornos. axe en jsdom evalúa semántica y no verifica contraste ni disposición visual.
