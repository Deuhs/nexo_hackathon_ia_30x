# Nexo

Nexo ayuda a empresas a organizar pagos a freelancers por proyecto o período y a saber cuánto pueden pagar hoy sin dejar descubiertos sus próximos compromisos. El administrador define a quién pagar, cuánto, en qué moneda y cuándo.

**En el MVP, el asistente propone y explica, Nexo calcula y valida y un administrador autoriza pagos simulados. La app no mueve dinero real.**

## Ver el MVP

1. Ejecute `npm ci` y `npm run dev`.
2. Abra **Recorrido de prueba** en el menú lateral de escritorio o debajo de la cabecera en móvil. También puede entrar directamente en `/?demo=read-only#/demo`: no pide cuenta, Docker ni claves.
3. En **Pagos internacionales**, vaya a **Fondos → Recargar**, confirme los 1.000 USDC ficticios y vuelva al recorrido. Cotice y confirme cinco pagos individuales en COP, BRL, MXN, CLP y ARS, incluidos un proyecto y una nómina. Consulte el resultado de Bruna y los comprobantes, sin reenviar el pago.
4. En **Pruebas de presupuesto**, pruebe un débito de 300 USDC, el faltante de 50 con un débito de 650 o una cotización vencida. La demo sin sesión se reinicia al recargar la página y no llama a belo ni Supabase.

Para probar el flujo persistente con autenticación, roles y proyectos, use [Supabase local](docs/LOCAL.md). La [lectura opcional de belo y el registro cifrado de prueba](docs/BELO_READ.md) son independientes del recorrido sin conexión.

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
