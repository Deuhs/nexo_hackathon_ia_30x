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
- En **Proyectos → Colaboradores → Validar destino**, **Comprobar destino** compara el formato, los límites y la comisión con el saldo leído. La dirección se borra del formulario al enviar, no se guarda ni se transmite a belo. No certifica titularidad ni autoriza un pago.
- Un error de lectura muestra **No disponible**. No se usan saldos ficticios como sustituto.
- El precio público de referencia para COLt/ARS se consulta sin credenciales y nunca se usa para confirmar un pago. El rendimiento se ilustra con el saldo consultado y la tasa anual informada (cálculo simple sobre 365 días, redondeado hacia abajo); no se suma al saldo libre.

Las pruebas del repositorio usan respuestas artificiales con la estructura del MCP. Una consulta previa del MCP no valida la autenticación de la aplicación contra belo, ni demuestra la existencia de un entorno aislado para pagos.

## Monedas y límites de la demo

- Las recargas persistentes y los pagos locales son simulados. Las cinco monedas de cobro (COP, BRL, MXN, CLP y ARS) no equivalen a sus tokens de Twin. La empresa recarga y debita USDC, nunca una moneda de destino.
- El [endpoint público de precios de belo](https://api.belo.app/public/price) no devuelve iconos en su esquema verificado. Nexo usa el SVG de USDC del [kit oficial de Circle](https://www.circle.com/pressroom) y etiquetas de código para los tokens sin un recurso autorizado. Las marcas son propiedad de sus respectivos titulares.
- Pix BRL y retiro ARS son candidatos de prueba por el contrato del MCP, no rutas habilitadas en la app. Antes de enlazar cualquiera, se exige una cuenta de pruebas verificable, un débito totalmente en USDC y aprobación de las condiciones exactas. Debe confirmarse el estado de la misma operación, sin reenviar. COP, MXN y CLP solo tienen cobertura simulada.

## Registro ficticio de destinos

El registro es optativo y separado del historial de pagos. No consulta a belo: usa límites, redes y saldos de prueba, incluso si **Comprobar destino** está conectado a un proveedor. El país admitido para esta prueba local es Colombia (`CO`) y las monedas son USDC y COLt. Estos límites no describen la cobertura real de belo.

1. Aplique la migración en una instancia local descartable. Use datos ficticios exclusivamente.
2. En la configuración privada de **belo-read**, establezca `NEXO_BELO_ENABLE_TEST_DESTINATIONS=true`, el origen y el ID de la empresa local a probar, y `NEXO_BELO_TEST_DESTINATION_KEY` como una clave aleatoria de 32 bytes codificada en base64. No se necesitan una URL ni un token del MCP para guardar o consultar el registro de prueba.
3. Con `VITE_BELO_READ=true` y `VITE_BELO_TEST_DESTINATIONS=true`, reinicie Vite. Entre como administrador y use **Validar destino → Guardar destino de prueba**. **Consultar registro de prueba** muestra solo la red, la moneda y la máscara.

La función cifra la dirección antes de guardarla. Ni el historial ni el simulador leen este registro. El flujo no confirma titularidad, no cambia los destinos de los pagos y no envía operaciones a belo.
