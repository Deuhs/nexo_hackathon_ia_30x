# Reglas de ingeniería de Nexo

**Principio:** las decisiones que afectan al dinero se validan en el servidor. La interfaz y el agente no son fuentes de verdad ni pueden ejecutar pagos por su cuenta.

## Stack y responsabilidades

| Capa | Tecnología y responsabilidad |
|---|---|
| **Interfaz** | React con TypeScript estricto, componentes de shadcn/ui y Motion para React (Framer Motion). Muestra importes, estados y motivos de bloqueo; las animaciones respetan la preferencia de movimiento reducido. |
| **Lógica de pagos** | Cálculos y validaciones deterministas del lado servidor. Supabase Auth identifica a los usuarios y PostgreSQL conserva empresas, colaboradores, compromisos, aprobaciones e historial. |
| **Integración** | Un adaptador del lado servidor consulta saldos, datos de depósito, cotizaciones y estados, y envía operaciones aprobadas. belo es la fuente de verdad de los saldos y resultados de transferencias. El simulador de pruebas no utiliza fondos ni credenciales reales. |
| **Agente de IA** | Interpreta instrucciones y explica los resultados calculados por Nexo. No recibe credenciales ni permiso para aprobar, convertir o transferir fondos. |

## Dinero, permisos y ejecución

- **Importes exactos.** Conservar el importe y su moneda juntos; usar unidades mínimas enteras o decimales exactos, no coma flotante para cálculos monetarios. No sumar monedas diferentes sin una conversión explícita. Calcular con la zona horaria de la empresa para decidir qué vencimientos entran en el corte.
- **Aislamiento por empresa.** Usar políticas de seguridad a nivel de fila (RLS) en las tablas expuestas. Cada lectura y acción se limita a la empresa del usuario; el servidor verifica el rol de administrador al aprobar. El navegador no puede escribir estados de ejecución ni referencias del proveedor. Las claves privilegiadas y de belo se guardan del lado servidor, fuera del repositorio y de los registros.
- **Aprobación vinculada a la propuesta.** Registrar quién aprobó, cuándo y las condiciones exactas que vio: destino, importes, monedas, comisión, cotización si aplica y fecha de corte. Antes del envío, revalidar saldo, reservas, ruta y cotización. Si cambian las condiciones autorizadas, requerir otra aprobación.
- **Una sola ejecución por aprobación.** Registrar de forma atómica una operación con identificador estable y único por aprobación. Coordinar aprobaciones concurrentes que usan el mismo saldo para no comprometerlo dos veces. Una confirmación repetida devuelve el estado de la operación existente. Si belo admite claves de idempotencia para la ruta, usar un identificador estable también al enviar la solicitud.
- **Conciliación ante incertidumbre.** Si una solicitud queda sin resultado verificable, conservar el estado en conciliación, sin reenvío automático ni otro envío para ese compromiso. No liberar el importe en Nexo mientras siga en duda ni descontarlo de nuevo si el saldo del proveedor ya lo refleja. Si conversión y transferencia son pasos separados, confirmar cada uno por separado: una conversión completada no equivale a un pago realizado.

## Verificación antes de habilitar pagos

| Prueba futura | Resultado requerido |
|---|---|
| **Presupuesto** | Cubrir los dos [casos de aceptación](PRODUCT.md#casos-de-aceptación), el corte inclusivo con pagos vencidos y posteriores, y el cálculo independiente por moneda. |
| **Aprobación** | Un usuario sin permiso o de otra empresa no puede aprobar; si cambian el saldo, la cotización o la cobertura de reservas, no se ejecuta una propuesta que dejó de ser válida. |
| **Ejecución y conciliación** | La doble confirmación no duplica el débito; dos operaciones simultáneas no consumen los mismos fondos; una respuesta incierta no dispara un reenvío. El historial conserva el aprobador, la fecha, el estado y la referencia cuando está disponible. |
| **Proveedor** | En un entorno de prueba autorizado, verificar acceso, saldos y depósitos, rutas por país y moneda, cotizaciones y vencimiento, referencias de operación, consulta de estado y garantías contra duplicados. No habilitar una ruta real sin verificar cómo identificar y conciliar sus operaciones. |

### Referencias

- [Seguridad a nivel de fila en Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security).
- [Capacidades anunciadas de belo para empresas](https://www.belo.app/apis). El anuncio no confirma el comportamiento de una ruta ni las garantías de una cuenta concreta. El MCP de belo se reserva para la verificación futura; esta entrega no lo utiliza.

[Volver al inicio](../README.md) · [Producto y reglas del MVP](PRODUCT.md)
