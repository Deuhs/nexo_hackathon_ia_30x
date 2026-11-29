# Nexo

Nexo ayuda a empresas a organizar pagos a freelancers por proyecto o período y a saber cuánto pueden pagar hoy sin dejar descubiertos sus próximos compromisos. El administrador define a quién pagar, cuánto, en qué moneda y cuándo.

**En el MVP, el asistente propone y explica, Nexo calcula y valida y un administrador autoriza pagos simulados. La app no mueve dinero real.**

## Ver el MVP

1. Ejecute `npm ci` y `npm run dev`. Sin configuración de Supabase, abra la URL que imprime Vite: no necesita iniciar sesión, usar Docker ni configurar claves.
2. En **Inicio** o **Fondos**, elija **Recargar**, ingrese el importe en USDC y acredite la recarga pendiente. El saldo de ambas pantallas se actualiza en la misma cuenta de prueba.
3. En **Proyectos**, abra **Sitio editorial** o **Equipo regional** y elija **Preparar pago**. Revise el débito en USDC y el cobro en COP, BRL, MXN, CLP o ARS. Al aprobar, el comprobante se consulta desde **Fondos → Movimientos**.
4. Para usar otros datos, abra **Proyectos → Colaboradores** o **Crear proyecto o nómina**. El espacio guarda los cambios en este navegador y origen; no los comparte entre dispositivos.

Para usar las mismas pantallas con autenticación, roles y almacenamiento en servidor, configure [Supabase local](docs/LOCAL.md) o [Supabase en la nube](docs/LOCAL.md#conectar-un-proyecto-de-supabase-en-la-nube). La [lectura opcional de belo](docs/BELO_READ.md) no acredita recargas ni ejecuta pagos.

La burbuja **Asistente de pagos** admite consultas en lenguaje natural con el [workflow de n8n](integrations/n8n/README.md). Sin n8n, la preparación manual sigue disponible.

## Flujo objetivo con el proveedor

1. La empresa conecta su cuenta de belo, consulta su saldo y obtiene los datos para depositar fondos.
2. El administrador registra a los colaboradores, programa sus pagos y elige hasta qué fecha proteger los compromisos pendientes.
3. Nexo prepara una propuesta con los importes, las reservas y el saldo que quedaría libre. Si falta dinero para cubrir los compromisos protegidos, el pago queda pendiente.
4. El administrador revisa y aprueba, aplaza o rechaza cada operación. Si se aprueba y supera la validación final, Nexo solicita su ejecución a belo y registra el resultado.

## Por dónde empezar

- [Producto y reglas del MVP](docs/PRODUCT.md): qué se construirá, qué verá el administrador y cómo verificar el caso de pagos en USDC.
- [Diseño y maquetas](docs/DESIGN.md): recorrido, pantallas, sistema visual y estados antes de implementar la aplicación.
- [Ingeniería](docs/ENGINEERING.md): estructura de la aplicación, reglas de implementación y verificaciones pendientes de la integración.

**Estado:** el MVP local funciona con datos ficticios. Las cotizaciones, los pagos y la conciliación con belo siguen pendientes de verificación en una cuenta de pruebas autorizada.
