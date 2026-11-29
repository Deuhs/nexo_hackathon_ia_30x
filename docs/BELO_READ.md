# Consultar belo sin habilitar pagos

La aplicación conserva el presupuesto y las aprobaciones en el simulador. El panel **Cuenta de belo** muestra datos separados y no puede emitir cotizaciones, pagos ni conversiones. Sin configuración, no se contacta al proveedor.

## Configuración local autorizada

1. Inicie Supabase local. Para una integración externa, use únicamente una conexión y una cuenta que se hayan autorizado para las consultas requeridas. La conexión de un chat no se reutiliza automáticamente en la aplicación.
2. Configure las variables privadas de la función, fuera del repositorio. Sirva `belo-read` con `npx supabase functions serve belo-read --env-file <ruta-privada>`. No agregue secretos a variables `VITE_*`.
3. Configure solo `VITE_BELO_READ=true` en el frontend local, reinicie Vite y abra **Fondos → Cuenta de belo**.

| Variable de la función | Uso |
| --- | --- |
| `NEXO_BELO_ENABLE_READ` | Dejar sin definir por defecto. Solo `true` habilita el transporte. |
| `NEXO_BELO_READ_COMPANY_ID` | Una única empresa local vinculada a la cuenta autorizada. |
| `NEXO_BELO_READ_ORIGIN` | Origen exacto del frontend local; no admite comodines. |
| `NEXO_BELO_MCP_URL` | URL HTTPS de la conexión autorizada, sin credenciales ni parámetros en la URL. |
| `NEXO_BELO_MCP_TOKEN` | Credencial privada de lectura; nunca en el navegador, GitHub o Trello. |

## Qué valida

- Los miembros solo pueden consultar los saldos de su propia empresa; los datos de depósito y la validación de destinos requieren rol de administrador.
- Los saldos conservan los importes decimales y el código del proveedor, incluido `COLt`. La precisión de la cuenta no representa los decimales del contrato en cadena.
- En **Proyectos → Colaboradores → Validar destino**, el administrador puede comprobar Base, Arbitrum One o BeloTag para la moneda del colaborador. La función compara el formato, los límites y la comisión con el saldo leído. La dirección se borra del formulario al enviar, no se guarda ni se transmite a belo. No certifica titularidad ni autoriza un pago.
- Un error de lectura muestra **No disponible**. No se usan saldos ficticios como sustituto.
- El precio público de referencia para COLt/ARS se consulta sin credenciales y nunca se usa para confirmar un pago. El rendimiento se ilustra con el saldo consultado y la tasa anual informada (cálculo simple sobre 365 días, redondeado hacia abajo); no se suma al saldo libre.

Las pruebas del repositorio usan respuestas artificiales con la estructura del MCP. Una consulta previa del MCP no valida la autenticación de la aplicación contra belo, ni demuestra la existencia de un entorno aislado para pagos.
