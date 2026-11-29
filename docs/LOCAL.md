# Ejecutar Nexo en local

Nexo es una demostración de compromisos y pagos simulados. No recibe depósitos, no
envía dinero, no llama a proveedores de IA y no se conecta a belo.

Para desarrollo usa Node 22.12 o posterior de la rama 22, o Node 24.

## Abrir la demo

```sh
npm ci
npm run dev
```

Abre la URL local que imprime Vite. Sin un archivo `.env.local` la aplicación
usa datos ficticios de solo lectura: puedes recorrer las cuatro vistas y
revisar una propuesta de ejemplo sin iniciar sesión.

## Construir la demo con Nixpacks

`nixpacks.json` fija la imagen de construcción, Node 24.22.3 y Caddy.
El build instala desde el lockfile e incluye las dependencias opcionales de
Linux que necesita Vite. En el contenedor, `npm start` inicia Caddy y sirve solo
`dist/` en `PORT` (3000 si no está definido). No se necesita cambiar de builder
ni activar Supabase para publicar la demo de solo lectura. Para desarrollar en
local sigue siendo suficiente `npm run dev`, sin Caddy.

## Probar el flujo con Supabase local

1. Inicia Docker y ejecuta `npx supabase start` desde este repositorio.
2. Nexo usa la API `http://127.0.0.1:55421` y PostgreSQL en el puerto `55422`,
   para convivir con otros proyectos que usan los puertos predeterminados.
   Copia [`.env.example`](../.env.example) como `.env.local` o actualiza la URL
   si ya tienes ese archivo. Usa la clave **pública** (Publishable o anon) que
   muestra `npx supabase status` para Nexo, nunca una clave privilegiada.
3. Reinicia `npm run dev`. Entra con `admin@nexo.example` y
   `Nexo-Demo-2026!`. Son datos ficticios, solo para la instancia local.
4. En **Pagos → Preparar pagos**, prepara el anticipo de Alicia.
   La revisión muestra **700 USDC en cuenta**, **400 USDC protegidos** y
   **300 USDC libres**. Confirma la simulación y consulta el resultado en
   **Fondos → Movimientos**.
5. En **Preparar pagos**, prueba «Prepara los pagos de hoy y deja cubiertos los del viernes».
   El asistente filtra los pendientes y sugiere el corte; un administrador puede
   ampliarlo con una acción explícita. La instrucción no aprueba ni envía pagos.
   «¿Qué pagos vencen mañana?» y «Revisa los pagos del viernes» solo filtran
   vencimientos. En la revisión se indica el vencimiento y se bloquea la aprobación
   de una propuesta vencida; la base vuelve a validarla antes de ejecutar la simulación.
6. Para probar conciliación, elige uno de los dos compromisos **Demo de conciliación**
   en la lista completa. Confirma la simulación, abre su movimiento y pulsa
   **Consultar resultado simulado** después de cinco segundos. Un resultado realizado
   debita una sola vez; un fallo no debita y deja el compromiso pendiente.

Los destinos solo aceptan una terminación ficticia. Confirmar una propuesta no
contacta a un proveedor. La base local valida el rol y el presupuesto y registra
un único resultado. Si queda en conciliación, el importe sigue protegido y
consultar Movimientos no reenvía el pago.

## Verificación

El panel opcional de solo lectura se configura por separado en [Consultar belo](BELO_READ.md).

| Comando | Qué comprueba |
|---|---|
| `npm run typecheck` | Contratos TypeScript. |
| `npm test` | Presupuesto, permisos, confirmación repetida y conciliación con las migraciones en PostgreSQL embebido. No necesita Docker. |
| `npm run test:supabase` | Prueba con Auth y PostgREST locales, dos sesiones simultáneas y datos de verificación descartables. |
| `npm run build` | Compilación de la aplicación. |
| `npx playwright install chromium` y `npm run test:e2e` | Navegación, estados, accesibilidad y confirmación en PC y móvil. La prueba de confirmación intercepta las respuestas locales; no conecta con un servicio. Puede usarse Edge instalado con `PLAYWRIGHT_CHANNEL=msedge`. |

Las pruebas de PostgreSQL embebido simulan el contexto de autenticación.
No sustituyen una prueba de Auth, PostgREST y sesiones concurrentes con
Supabase local. Si Docker no arranca, usa la demo de solo lectura y deja
pendiente esa verificación; no reconfigures el proyecto con un servicio remoto.

Para `test:supabase`, usa una **instancia descartable y recién sembrada**. En su
directorio de trabajo, copia `tests/integration/fixtures.sql` como
`supabase/seed.verify.sql` y carga ambos archivos de semilla con `supabase db reset
--sql-paths seed.sql --sql-paths seed.verify.sql`. No ejecutes este reinicio sobre
una base que quieras conservar. Configura `NEXO_LOCAL_INTEGRATION=disposable`,
`NEXO_LOCAL_API_URL` con la URL de loopback y `NEXO_LOCAL_PUBLISHABLE_KEY` con su
clave pública. La prueba cambia únicamente datos ficticios de esa instancia.
