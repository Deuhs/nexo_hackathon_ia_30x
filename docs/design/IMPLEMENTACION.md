# Guía de implementación · Nexo

Construir primero el flujo **simulado** de extremo a extremo. La interfaz no obtiene permiso para mover dinero por parecer terminada: la integración real sigue sujeta a comprobar el contrato de belo y a una autorización separada.

## Arquitectura de interfaz

- **React + TypeScript estricto + Vite:** un solo proyecto web adaptable; no dos aplicaciones. Usar una capa de rutas para organizar Inicio, Fondos, Proyectos y Pagos, con enlaces directos al detalle y regreso que conserva el filtro o la selección.
- **shadcn/ui con Base UI:** usar su estructura de teclado, diálogos, campos y controles accesibles; personalizar colores mediante roles semánticos. Centralizar navegación, tarjetas, filas y etiquetas de estado. [Instalación con Vite](https://ui.shadcn.com/docs/installation/vite) · [Confirmación con Alert Dialog](https://ui.shadcn.com/docs/components/base/alert-dialog).
- **Motion for React:** limitarlo a lo especificado en [Movimiento](MOTION.md). No cargarlo para estados que se resuelven con HTML, CSS o las primitivas.
- **Supabase:** Auth para identidad, PostgreSQL para empresas y compromisos, y operaciones privilegiadas del lado servidor. El navegador no recibe credenciales de belo y no puede escribir estados de liquidación. Mantener el alcance y aislamiento definidos en [Ingeniería](../ENGINEERING.md).
- Separar módulos de **Inicio**, **Proyectos y colaboradores**, **Aprobaciones**, **Fondos e historial** y la **capa compartida de interfaz**. El asistente usa el cálculo verificado de Nexo: no calcula con texto generado ni aprueba pagos.

### Fronteras que la interfaz debe respetar

| Acción | Comportamiento esperado |
|---|---|
| Consultar saldo y presupuesto | Mostrar respuesta con moneda, corte, momento de actualización y desglose. Distinguir estado fresco, pendiente o no verificable. |
| Crear proyecto / preparar propuesta | Guardar compromisos o abrir propuestas. No crear transferencias ni confirmaciones implícitas. |
| Revisar y confirmar una propuesta | Usar la versión de las condiciones que revisó el administrador. Revalidar permisos, moneda, importe, fecha, cotización y cobertura. Al repetir el envío, consultar o devolver la misma operación, no crear otra. |
| Mostrar ejecución | Solo marcar como realizado cuando el proveedor lo confirme. Una respuesta incierta pasa a conciliación y mantiene la reserva; no ofrece reenviar. |

El servidor entrega importes exactos con su moneda; la interfaz recibe valores sin pérdida de precisión y aplica formato de presentación en español. Las fechas de corte se evalúan en la zona horaria de la empresa, no con el reloj local del navegador. No compensar faltantes con otra moneda o rendimiento no verificado.

## Orden de entrega

1. **Base navegable:** tema y componentes compartidos, shell PC/móvil, rutas y datos de demostración; sin servicios externos. Cerrar el parecido visual en Inicio primero.
2. **Compromisos y presupuesto:** crear y revisar proyectos, colaboradores y pagos; implementar la regla de corte y las reservas con pruebas deterministas.
3. **Revisión y ejecución simulada:** propuesta, bloqueo, confirmación, estado, referencia y caso de doble activación. Incluir error, cotización vencida y conciliación.
4. **Fondos e historial:** depósito informativo, listado y comprobante; validar foco, contraste, formatos y movimiento reducido.
5. **belo real (fuera de la simulación):** antes de habilitarlo, verificar credenciales, rutas, cotización, idempotencia y confirmación del proveedor en un entorno autorizado. No activar una ruta real solo por tener una maqueta o un MCP configurado.

## Criterios para aceptar la implementación del diseño

- **Visual:** comparar capturas con las maquetas a 1440 px y 390 px; probar además 1024, 768 y 320 px. No aceptar texto cortado, controles bajo el dock, scroll lateral del cuerpo ni diferencias de moneda entre vistas.
- **Accesibilidad:** contraste AA en controles activos, foco visible, orden lógico, diálogo con retorno de foco y cambios de estado anunciados. A 200% de zoom se mantiene acceso a todas las acciones.
- **Datos extremos:** nombre o referencia larga, importe con decimales, lista vacía, una fila y muchas filas; cargar no convierte «desconocido» en cero.
- **Aprobación válida:** 1.000 USDC iniciales, 300 de débito y 400 del viernes; mostrar 700 en cuenta y 300 libres. Doble confirmación devuelve la misma operación.
- **Aprobación bloqueada:** intento de 650 USDC; mostrar 50 USDC de faltante, sin diálogo ni solicitud de ejecución.
- **Casos de fallo:** cotización vencida, datos sin conexión, permiso insuficiente, revalidación que cambia importes y respuesta sin resultado definitivo. Deben conservarse las acciones seguras y la evidencia en historial.
- **Movimiento:** pruebas de la guía de movimiento y revisión en dispositivos reales cuando exista la aplicación.

Estas son pruebas requeridas para la aplicación futura; las maquetas no permiten afirmar que ya pasan.

[Volver al diseño](../DESIGN.md)
