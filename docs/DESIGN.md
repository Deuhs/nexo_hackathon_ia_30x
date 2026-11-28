# Diseño y plan de implementación · Nexo

**Dirección aprobada:** fondo carbón, tarjetas grises con borde fino, acción principal en verde menta y acentos violetas. En móvil se usa una sola columna con navegación inferior; en PC, una barra lateral y espacio para comparar listas y detalles. Nexo prepara propuestas; solo una confirmación explícita de un administrador puede iniciar un pago.

Esta especificación describe cómo construir el MVP sin depender de imágenes. [Producto](PRODUCT.md) define el comportamiento y [Ingeniería](ENGINEERING.md) fija las garantías de seguridad y dinero. Para iniciar el trabajo, usar el [prompt de ejecución](START_PROMPT.md).

## Recorrido y navegación

**Inicio → proyecto o nómina → preparar propuesta → revisar y confirmar → seguir en historial.** Consultar fondos o crear un compromiso no mueve dinero. Si no alcanza para proteger el corte vigente, se explica el faltante y se bloquea la aprobación.

| Destino | Escritorio | Móvil |
|---|---|---|
| Inicio | Resumen y recarga en paralelo; asistente, atajos y vencimientos debajo. | Perfil compacto; saldo, recarga, asistente, atajos y vencimientos en ese orden. |
| Fondos | Saldo y depósito arriba; historial en tabla. | Tarjeta de saldo y filas de movimientos con importe y estado. |
| Proyectos | Lista filtrable; formularios y detalle amplios. | Lista propia; el alta y el detalle se abren como pantallas con regreso. |
| Pagos | La cola y la revisión están juntas; la selección se distingue con texto y color. | Abre la cola de Aprobaciones. Seleccionar una fila abre el detalle y deja disponible el regreso a la misma posición. |
| Preparar pagos | Enlace secundario de la barra lateral y acceso desde el asistente. | Acción circular elevada en el centro de la barra inferior. No es otro destino ni un botón de transferencia. |

Las vistas raíz comparten cabecera con empresa, ayuda y avisos de pagos. La barra inferior móvil tiene **Inicio, Fondos, Preparar, Proyectos, Pagos**. Su centro prepara una propuesta o la abre para revisión; nunca paga. Las vistas de alta, detalle y confirmación no muestran el dock para que las acciones no compitan. No dibujar ni simular la hora, la batería o la barra de gestos de Android en la aplicación: son parte del sistema operativo en la imagen de referencia.

## Qué debe resolver cada vista

| Vista | Información y acciones imprescindibles |
|---|---|
| **Inicio** | Tarjeta **Fondos disponibles**: este rótulo muestra el **saldo libre** calculado, no el saldo en cuenta. Debe verse la moneda, el corte activo y el importe comprometido. Detalle accesible de la fórmula: saldo en cuenta menos compromisos protegidos. El ojo oculta todos los importes de la vista, sin modificar datos. **Recargar** abre los datos de depósito; el asistente propone; los atajos abren Nuevo proyecto, Colaboradores, Aprobaciones y Movimientos. |
| **Proyectos** | Filtro de proyecto o nómina y acceso a colaboradores. Cada fila muestra nombre, período si aplica, moneda e importes realizados y pendientes. Acción **Crear proyecto o nómina**. |
| **Crear proyecto o nómina** | Tipo, nombre, período solo para nómina, colaborador y filas editables de concepto, vencimiento, importe y moneda. Se puede añadir a un colaborador sin perder el borrador. Anticipo y saldo final son compromisos distintos. Resumen por moneda. **Guardar proyecto** o **Guardar nómina** crea compromisos, no pagos. |
| **Detalle del proyecto** | Programado, realizado y pendiente por moneda; lista con colaborador, concepto, fecha, importe y estado. **Agregar pago** abre el formulario. Al seleccionar un realizado se puede consultar su referencia; al seleccionar un pendiente con propuesta se abre la revisión. |
| **Cola de Aprobaciones** | Propuestas con destinatario, concepto, vencimiento, importe y estado. No aprobar desde la lista. En PC puede convivir con el panel de revisión; en móvil tiene pantalla propia. |
| **Revisar pago** | Destinatario, destino enmascarado, débito, importe recibido, comisión, conversión y vencimiento de cotización si aplican. El bloque **Después de este pago** distingue saldo en cuenta, importe protegido y saldo libre. **Aprobar pago** abre confirmación; **Aplazar** o **Rechazar propuesta** no elimina el compromiso. |
| **Confirmación** | Repite destinatario, destino, importe a debitar y saldo libre posterior; el foco inicial cae en **Cancelar**. **Confirmar pago** es el único control que inicia la ejecución. Mientras se revalida, no admitir una segunda confirmación. Si cambian condiciones, requerir otra revisión. |
| **Fondos e historial** | Saldo por moneda y conexión con belo. **Recargar** muestra moneda, red o ruta y datos verificados, con copia. El historial muestra fecha, importe, estado y acceso a aprobador, referencia y comprobante. El rendimiento tiene su bloque independiente: si no existe tasa verificable, **Sin estimación**. |

Los paneles auxiliares de **colaborador**, **datos de depósito** y **detalle de movimiento** se abren al costado en PC y a ancho completo en móvil. Cerrar un panel auxiliar no borra el borrador del formulario principal. Si faltan destinos, rutas o cotizaciones verificadas, el motivo aparece al lado de la acción y la transferencia no se ofrece.

## Dinero y estados que no deben confundirse

- La fecha de corte es **inclusiva** en la zona horaria de la empresa; incluye los vencidos impagos. Las fechas relativas, como «Hoy» o «Viernes», deben corresponder a una fecha calendario visible en el detalle. Un pago posterior se lista como fuera del corte.
- **Apto:** con 1.000 USDC en cuenta y un pago de 300 hoy, quedan **700 USDC en cuenta**; **400 USDC** protegidos para el viernes; **300 USDC libres**. La muestra es sin comisión y sin conversión.
- **Bloqueado:** con un débito propuesto de 650 USDC, el saldo real sigue siendo **1.000 USDC**, el proyectado sería **350 USDC**, y **faltan 50 USDC** para cubrir los 400 del viernes. Mostrar el aviso antes del botón deshabilitado y ofrecer **Ver fondos** o **Aplazar**; no abrir confirmación.
- **Procesando** significa enviado pero no confirmado. **En conciliación** significa que el resultado es incierto: no mostrar un segundo envío ni liberar la reserva basándose en una suposición. **Realizado** requiere confirmación de belo; **Fallido** comunica una negativa confirmada y el motivo si está disponible.

| Estado de pantalla | Respuesta |
|---|---|
| Cargando | Esqueleto con dimensiones estables; no mostrar 0 ni un saldo previo como si fuera actual. |
| Vacío | Indicar qué falta y una acción concreta: crear proyecto, conectar belo o volver al filtro general. |
| Datos desactualizados o sin conexión | Mostrar la última actualización conocida; permitir volver a consultar. Bloquear la aprobación hasta verificar los datos. |
| Error de formulario | Mensaje asociado al campo y al resumen; devolver el foco al primer campo inválido. Conservar el borrador. |
| Falta de permisos | Mostrar solo lo permitido. No ofrecer confirmar a personas sin permiso; el servidor verifica de nuevo el rol. |
| Solicitud en curso | Mostrar estado en el mismo lugar, mantener el importe visible y evitar dobles acciones. El resultado permanece disponible en Historial. |

## Sistema visual

El tema oscuro es la referencia visual aprobada. El tema claro conserva jerarquía y componentes; la apariencia sigue la preferencia del sistema hasta que el usuario elige otra. Los valores de esta tabla son los tokens que se deben implementar.

| Rol | Oscuro | Claro |
|---|---|---|
| Fondo / tarjeta | #161616 / #242424 | #FFFFFF / #F5F5F5 |
| Texto principal / secundario | #F5F5F5 / #B7B7B7 | #151515 / #535353 |
| Borde decorativo / de control | #373737 / #767676 | #DADADA / #747474 |
| Botón primario / texto del botón | #2DFBB3 / #111A15 | #2DFBB3 / #111A15 |
| Selección / texto seleccionado | #1D3C32 / #2DFBB3 | #D6F9EB / #065941 |
| Acento violeta / superficie violeta | #C7AAFF / #2D1F47 | #6200EA / #F0E7FF |
| Foco | #2DFBB3 | #6200EA |
| Éxito / alerta / error (texto) | #67E7A6 / #FFCB75 / #FF929E | #087343 / #8A4B08 / #B42336 |

- **Tipografía:** Inter 400–700; cifras tabulares. Título 30/40 en PC, 24/32 en móvil; cuerpo 16/24, filas 14/20, ayuda 12/16. Saldo destacado 40/48 en PC y 36/44 en móvil. Mantener la moneda junto al importe; si falta espacio, apilar etiqueta e importe.
- **Geometría:** base de 4 px; separación 8, 12, 16, 24, 32 y 48 px. Tarjeta de 16 px de radio y borde de 1 px; campos de 8 px; botón primario en píldora. Objetivos táctiles de 48 px, foco de 2 px separado del contorno. Evitar cajas anidadas sin función y dejar una acción de mayor énfasis por vista.
- **Escritorio (≥1024 px):** lateral de 200–224 px, área máxima de 1440 px, margen de 32 px y cuadrícula de 12 columnas. Mantener cola y revisión visibles en paralelo. **Intermedio (768–1023 px):** reducir el lateral y apilar cuando el dato no cabe completo.
- **Móvil (<768 px):** una columna, margen de 16 px (390 px de referencia); datos en filas o fichas. Incluir margen para el área segura; el dock o botón fijo no ocultan contenido, salida de errores ni teclado. No deshabilitar el zoom. Mantener navegación y foco aunque la vista se reordene.
- **Iconos:** iconos lineales para navegación; color e ilustraciones pequeñas solo en los atajos y módulos aprobados. Los estados siempre tienen texto; ni éxito ni bloqueo dependen del verde o del ámbar.

### Composición con shadcn/ui

| Patrón | Primitivas previstas | Regla |
|---|---|---|
| Barra lateral y dock | Sidebar, Button, Avatar, Tooltip | La navegación indica la ruta activa; Preparar no es transferencia ni pestaña seleccionable. |
| Importe, filtros y fecha de corte | Card, Select, Popover, Calendar, Badge | Se muestra la moneda y el motivo del total; el selector no pierde contexto ni desplaza el foco. |
| Proyecto, colaborador y pago | Field, Input, Radio Group, Select, Sheet | Etiqueta persistente, error asociado y guardado explícito. |
| Listas, estados y presupuesto | Table, Badge, Skeleton, Empty, Alert | Comparación en PC y fichas en móvil; no truncar importes o estados que afectan decisiones. |
| Decisión y confirmación | Alert, Alert Dialog, Button | Confirmar es explícito, no optimista, y requiere revalidación. |
| Depósito y comprobantes | Sheet, Button, manejo de estado | Copia con retroalimentación inmediata; nunca inventar una dirección o una referencia. |

## Animación y respuesta

| Interacción | Implementación prevista | Ritmo |
|---|---|---|
| Presionar un botón | CSS, sin mover el área táctil ni el anillo de foco. | Escala 0,98; 120 ms. |
| Abrir selector o calendario | Primitiva de shadcn, opacidad y escala leve desde el disparador. | 160 ms al abrir, 110 ms al cerrar. |
| Abrir un panel auxiliar | Motion para opacidad y desplazamiento corto desde el borde: 16 px en PC, 12 px en móvil. | 220 ms al abrir, 160 ms al cerrar. |
| Confirmación de pago | Solo opacidad; el foco inicial, el bloqueo de doble activación y el envío no dependen de la animación. | 180 ms al abrir, 120 ms al cerrar. |
| Copiar un dato | Mensaje inmediato «Copiado», sin alterar el tamaño del control. | Visible durante 2 s. |

Entrada con desaceleración rápida: `cubic-bezier(0.23, 1, 0.32, 1)`. Salida: `cubic-bezier(0.4, 0, 1, 1)`. No animar el saldo, los errores, los estados de pago, la navegación frecuente ni el foco. No simular progreso. Con movimiento reducido, mostrar u ocultar de inmediato, sin perder foco ni información. Una sola capa controla cada transición: no combinar animaciones de shadcn y Motion sobre el mismo elemento.

## Cómo se va a implementar

**Stack:** React, Vite y TypeScript estricto; shadcn/ui con Base UI; Motion for React; Supabase Auth, PostgreSQL y funciones de servidor. Un solo proyecto web para móvil y PC. Separar módulos de Inicio, Proyectos y colaboradores, Aprobaciones, y Fondos e historial; usar una capa compartida para navegación, componentes y tokens. La interfaz consume datos tipados; el servidor calcula dinero, valida permisos y registra operaciones. La simulación y la conexión real deben estar separadas de forma explícita.

1. **Base navegable:** reconstruir el sistema visual, la navegación y el Inicio con datos de demostración y rutas accesibles. No conectar servicios remotos.
2. **Compromisos y presupuesto:** proyectos, colaboradores y cálculo exacto de reservas. Incorporar Supabase local para persistencia y aislamiento por empresa.
3. **Aprobación simulada:** preparación, revisión, bloqueo, confirmación, idempotencia, estado y conciliación. Proteger primero las reglas de dinero con pruebas deterministas.
4. **Fondos e historial:** mostrar instrucciones simuladas y movimientos; verificar los flujos integrados, diseño responsive, teclado, estados de fallo y movimiento reducido.
5. **belo real, después y por separado:** habilitar solo cuando el contrato y el entorno autorizado permitan comprobar rutas, cotizaciones, referencias e idempotencia. No activar pagos reales como parte del MVP simulado.

## Criterios de aceptación

- **Flujo completo:** una persona puede crear un compromiso, prepararlo, revisar el destino y decidir; consultar el resultado sin confundir una propuesta con una operación realizada.
- **Dinero:** los casos de 300 y 650 USDC de [Producto](PRODUCT.md) deben pasar. Doble confirmación devuelve la misma operación. Estado incierto no produce un reenvío.
- **Calidad visual y accesibilidad:** comprobar 1440, 1024, 768, 390 y 320 px, texto ampliado, teclado y movimiento reducido. Sin importe truncado, desplazamiento horizontal del cuerpo o acciones cubiertas por el dock.
- **Estados y datos extremos:** probar carga, lista vacía, nombres y referencias largos, error, cotización vencida y falta de permisos. Los saldos no verificables no se muestran como cero ni habilitan pagos.

[Abrir el prompt para iniciar el proyecto](START_PROMPT.md)
