# Prompt para iniciar Nexo

Copia el bloque completo en una sesión ubicada en la raíz del repositorio. El prompt autoriza implementar el **MVP local simulado**, no habilitar pagos reales.

```text
Implementa el MVP local de Nexo en este repositorio. Nexo ayuda a una empresa a programar pagos a colaboradores, proteger compromisos hasta una fecha de corte y revisar cuánto dinero quedará libre. La IA puede preparar y explicar una propuesta; solo un administrador puede confirmar un pago. No elabores otro plan de diseño: usa el diseño ya definido y comienza a implementar.

Antes de editar, lee README.md, docs/DESIGN.md, docs/PRODUCT.md y docs/ENGINEERING.md, y revisa el estado de Git. Respeta las instrucciones del repositorio y preserva cualquier trabajo en curso. PRODUCT.md gobierna las reglas de negocio, DESIGN.md la interfaz y ENGINEERING.md las garantías de seguridad y dinero. Si hay una contradicción que cambia el producto, identifícala antes de implementar esa parte.

Stack y alcance:
- React con Vite y TypeScript estricto, shadcn/ui con Base UI, Motion for React y Supabase local para Auth, PostgreSQL y funciones de servidor. Usa npm y conserva su archivo de bloqueo; no agregues otra biblioteca de componentes o animación.
- Una sola app web para PC y móvil. Usa español neutro en la interfaz y documentación, e inglés para identificadores de código. Implementa los tokens, componentes, navegación y transiciones de DESIGN.md, no archivos de imagen ni variantes históricas.
- Trabaja con datos ficticios y un adaptador de pagos simulado, etiquetado como demo. El asistente demo prepara y explica propuestas con datos y reglas locales, sin llamar a un proveedor de IA. No conectes un Supabase remoto ni uses credenciales, API de pago o MCP de belo. No despliegues, no hagas push y no agregues adjuntos personales al repositorio.

Ejecuta en este orden:
1. Crea la base verificable: Vite, TypeScript, shadcn/ui, tema oscuro y claro, navegación responsive y rutas de Inicio, Proyectos, Pagos y Fondos. Implementa Inicio con las tarjetas y atajos acordados, y estados de carga y vacío con datos demo. Deja la app arrancable en local antes de ampliar el alcance.
2. Implementa proyectos, colaboradores, compromisos y presupuesto. Usa Supabase local y políticas por empresa; protege las acciones de administrador en el servidor. El presupuesto usa importes exactos por moneda y un corte inclusivo en la zona horaria de la empresa. El asistente consume resultados deterministas y no decide importes por su cuenta.
3. Implementa la cola y revisión de propuestas, bloqueo, confirmación, ejecución simulada e historial. Muestra destino enmascarado, débito, monto recibido, comisión y saldos separados. Vincula la aprobación a las condiciones revisadas y revalida antes de ejecutar. Evita duplicados del lado servidor; si el resultado es incierto, concilia y no reenvíes. No muestres «Realizado» antes de confirmar.
4. Completa Fondos e historial con depósito informativo sin datos reales, registros y comprobantes simulados. Verifica tema, accesibilidad, navegación y movimiento reducido. Si falta el entorno local de Supabase, conserva el avance ejecutable de interfaz y reporta qué pruebas o comportamientos quedaron sin verificar; no lo sustituyas por un servicio remoto.

Pruebas obligatorias:
- Escribe primero las pruebas deterministas de reservas, aprobación e idempotencia (Vitest). Con 1.000 USDC en cuenta, 300 de débito sin comisión y 400 protegidos hasta el viernes, deben quedar 700 en cuenta y 300 libres. En el mismo escenario con un débito de 650, informa un faltante de 50 USDC y no ejecutes. Verifica doble confirmación, revalidación negativa y respuesta en conciliación sin reenvío.
- Usa Playwright para comprobar el flujo simulado en PC y móvil, el diálogo con teclado, contenido legible sin scroll lateral, acciones no cubiertas por el dock y preferencia de movimiento reducido. Prueba pérdida de conexión, vacío y errores sin convertir un saldo desconocido en cero.
- Expón npm run dev, npm run typecheck, npm test, npm run build y npm run test:e2e. Ejecuta las verificaciones que correspondan al alcance realizado; informa comandos, resultados observados y limitaciones, sin inventar evidencia.

Empieza por el primer hito y continúa con los siguientes cuando pase su verificación, sin pedir aprobación para avances de rutina dentro de este alcance. Al entregar, indica qué fases funcionan en local, cómo iniciarlas y qué falta verificar. No habilites pagos reales.
```
