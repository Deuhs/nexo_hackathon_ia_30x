# Producto y reglas del MVP

**Objetivo:** permitir que el administrador de una empresa pague a sus colaboradores sin comprometer el dinero necesario para cubrir los vencimientos protegidos. El colaborador es el destinatario del pago; el flujo del MVP está diseñado para el administrador.

## Alcance

- **Empresa y fondos:** conectar la cuenta empresarial de belo, elegir una moneda base para presentar el presupuesto, consultar saldos por moneda y mostrar los datos de depósito que informe el proveedor. La moneda base no convierte los fondos ni autoriza usar el saldo de una moneda para cubrir otra.
- **Colaboradores:** registrar nombre, país, moneda de cobro y destino de pago. Solo se puede ejecutar por una ruta habilitada para ese destino y moneda.
- **Proyectos y nóminas:** agrupar pagos por proyecto o período. Cada pago tiene colaborador, concepto, importe, moneda y fecha de vencimiento. Un anticipo y un saldo final son dos pagos del mismo proyecto y se aprueban por separado.
- **Agente de IA:** interpretar instrucciones como «prepara los pagos de hoy y deja cubiertos los del viernes». Identifica los pagos a revisar y explica el cálculo de Nexo, incluidos los faltantes. No aprueba, convierte ni envía dinero.
- **Rendimiento estimado:** mostrar cuánto podrían generar los fondos hasta una fecha de pago, junto con el monto sobre el que se estima, la tasa usada y el plazo. Si falta una tasa verificable, no se muestra una estimación. El rendimiento no es garantizado ni se suma al saldo disponible.

## Presupuesto y reservas

| Término | Significado |
|---|---|
| **Saldo en cuenta** | Importe que informa belo para una moneda. Si el proveedor distingue fondos no utilizables, se excluyen del saldo disponible para pagar. |
| **Saldo comprometido** | Importe de los pagos pendientes que Nexo protege hasta la fecha de corte, en la moneda de débito correspondiente. |
| **Saldo libre** | Saldo disponible menos saldo comprometido, calculado por moneda. Si el resultado es negativo, su magnitud es el faltante. |

El administrador elige la **fecha de corte**, inclusive, en la zona horaria de la empresa. La reserva incluye los vencidos impagos. Los pagos que vencen después siguen visibles, pero no descuentan saldo libre dentro de esa ventana. La reserva es una regla de Nexo, no un movimiento de dinero en belo.

Para evaluar una propuesta, Nexo resta el **débito total** del pago al saldo disponible de su moneda de origen. Luego descuenta los **otros** compromisos protegidos en esa moneda: el pago propuesto no se cuenta dos veces. Si no alcanza para el débito o el saldo libre quedaría negativo, el pago permanece pendiente y Nexo explica el faltante. Si hace falta una conversión, no se presume una tasa ni se usa rendimiento estimado para cubrir el importe.

## Aprobación, ejecución e historial

1. **Revisar.** La propuesta muestra quién cobra, cuánto se debita, cuánto recibe, en qué monedas, qué tasa y comisión aplican si corresponde, y los saldos posteriores en cuenta y libre.
2. **Decidir.** Solo el administrador puede aprobar cada operación. Aplazar o rechazar una propuesta no cancela el compromiso ni lo retira de la reserva por sí solo.
3. **Validar y ejecutar.** Nexo vuelve a comprobar el saldo, las reservas y la vigencia de la cotización antes de enviar la operación a belo. Si las condiciones aprobadas cambiaron, muestra la nueva propuesta para otra aprobación. Una aprobación no genera un segundo pago al confirmarse de nuevo.
4. **Registrar y conciliar.** El historial muestra el estado, el aprobador, la fecha y la referencia de belo cuando se conoce. Si no se sabe si belo procesó la operación, Nexo la mantiene en conciliación: no la reenvía automáticamente ni permite otro envío para el mismo compromiso hasta aclarar el resultado. Solo la marca como realizada con confirmación del proveedor.

Los pagos en moneda local se habilitarán cuando se verifique una ruta compatible con la moneda, el país y el destino. La conexión, las rutas, las cotizaciones y las garantías contra duplicados de belo siguen pendientes de verificación.

## Pantallas

| Pantalla | Qué verá o hará el administrador |
|---|---|
| **Inicio** | Ver el saldo en cuenta, el saldo comprometido, el saldo libre y los próximos pagos. |
| **Crear proyecto o nómina** | Agrupar compromisos y definir presupuesto, colaboradores, conceptos, importes, monedas y fechas. |
| **Detalle del proyecto** | Consultar por colaborador los pagos acordados, pendientes y realizados, incluidos anticipos y saldos finales. |
| **Aprobaciones** | Leer la explicación del agente, revisar destinatario, importes, conversión y saldo posterior, y aprobar, aplazar o rechazar. |
| **Fondos e historial** | Consultar datos de depósito, rendimiento estimado, movimientos, referencias y comprobantes disponibles. |

## Casos de aceptación

En ambos casos, el viernes es la fecha de corte, hay **1.000 USDC disponibles** y **400 USDC comprometidos para el viernes**. Se evalúa un pago directo en USDC, sin comisión en este ejemplo.

| Pago propuesto para hoy | Resultado esperado |
|---|---|
| **300 USDC** | Después del pago quedan **700 USDC en cuenta y 300 USDC libres**: 700 menos los 400 reservados. Al aprobar, se ejecuta un solo pago y se guarda la referencia. Confirmar dos veces no genera otro pago. |
| **650 USDC** | Después del débito quedarían 350 USDC para cubrir los 400 del viernes. El agente explica que **faltan 50 USDC**. El pago queda pendiente y no se ejecuta. |

[Volver al inicio](../README.md) · [Reglas de ingeniería](ENGINEERING.md)
