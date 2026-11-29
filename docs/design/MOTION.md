# Movimiento y microinteracciones · Nexo

El movimiento orienta o confirma que la interfaz recibió una acción. No debe llamar la atención sobre el dinero ni retrasar una decisión. Esta guía especifica la futura implementación; las PNG no demuestran comportamiento.

## Qué se anima

| Caso | Intención | Entrada / salida | Regla |
|---|---|---|---|
| Pulsación de botón principal | Reconocer el contacto | CSS: escala 0,98 durante 120 ms; regreso 120 ms | Solo mientras se presiona con puntero. No mover el área táctil ni el anillo de foco. |
| Menú o selector de fecha | Mostrar su procedencia | Opacidad 0→1 y escala 0,98→1 desde el disparador; 160 / 110 ms | El enfoque y la selección por teclado son inmediatos. |
| Panel de datos de depósito, colaborador o comprobante | Mantener la relación con lo que se abrió | PC: 16 px hacia el borde y opacidad; móvil: opacidad y 12 px desde abajo. 220 / 160 ms. | No agregar gesto obligatorio ni animación del cuerpo de la página. |
| Confirmación de pago | Separar revisión de decisión | Solo opacidad, 180 / 120 ms | No escalar el importe ni mover el botón que recibe el foco. Preservar cierre y retorno de foco. |
| Confirmación de copia | Dar retroalimentación | Cambiar el rótulo a «Copiado» inmediatamente; mostrarlo ~2 s | Mantener ancho y posición. El mensaje se anuncia sin interrumpir la tarea. |

Entrada: desaceleración rápida con `cubic-bezier(0.23, 1, 0.32, 1)`. Salida: curva más breve `cubic-bezier(0.4, 0, 1, 1)`. Las transiciones deben poder interrumpirse o invertirse sin saltos; no esperar a que acabe una animación para aceptar un comando.

## Qué no se anima

Rutas, filtros frecuentes, teclado, saldos, importes, estados críticos y avisos de error cambian de inmediato. No contar hacia arriba las cifras, hacer rebotar el botón de aprobar, celebrar un pago, simular el avance de una transferencia ni mostrar un carrusel automático en Inicio. Los estados de red se anuncian en el lugar del control y permanecen en la revisión o el historial. Usar esqueleto estático de tamaño estable; nunca un porcentaje de avance ficticio.

## Implementación posterior

- **CSS** para presión, hover, foco y cambios de color. Animar únicamente las propiedades necesarias, no todas. Activar hover visual solo para punteros que lo admiten.
- **Motion for React** para entrada y salida de paneles y diálogos cuando se necesite coordinar su presencia. Un solo responsable por transición: no animar el mismo elemento simultáneamente con clases de shadcn y Motion. Mantener en shadcn el comportamiento de foco, teclado y capas.
- Preferir opacidad y transformaciones; no animar altura de tablas, posiciones de todas las filas ni filtros de desenfoque. Evitar animar mientras el usuario se desplaza o ingresa datos.
- **Movimiento reducido:** respetar la preferencia del sistema tanto en CSS como en Motion; sin escalas, desplazamientos, rebotes ni parpadeos. Para el MVP, mostrar y esconder los elementos de inmediato, conservando texto, foco y estado. [Guía de accesibilidad de Motion](https://motion.dev/docs/react-accessibility).

## Verificación al programar

1. Abrir y cerrar rápido un panel repetidamente: no quedan dos capas, controles invisibles ni un foco perdido.
2. Confirmar con ratón, teclado y toque: un solo evento; el estado cambia por respuesta del servidor, nunca por terminar una transición.
3. Activar movimiento reducido: todas las acciones siguen siendo comprensibles y no se desplazan.
4. Revisar Android e iOS físicos y PC con teclado; comprobar área segura, retorno de foco, visibilidad con teclado móvil y que la navegación no se sienta más lenta.

[Volver al diseño](../DESIGN.md)
