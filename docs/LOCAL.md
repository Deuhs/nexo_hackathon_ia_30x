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
2. Copia [`.env.example`](../.env.example) como `.env.local`. Usa la URL de
   loopback y la clave **pública** (Publishable o anon) que muestra
   `npx supabase status`. No uses una clave privilegiada.
3. Reinicia `npm run dev`. Entra con `admin@nexo.example` y
   `Nexo-Demo-2026!`. Son datos ficticios, solo para la instancia local.
4. En **Pagos → Preparar pagos**, prepara el anticipo de Alicia.
   La revisión muestra **700 USDC en cuenta**, **400 USDC protegidos** y
   **300 USDC libres**. Confirma la simulación y consulta el resultado en
   **Fondos → Movimientos**.

Los destinos solo aceptan una terminación ficticia. Confirmar una propuesta no
contacta a un proveedor. La base local valida el rol y el presupuesto y registra
un único resultado. Si queda en conciliación, el importe sigue protegido y
consultar Movimientos no reenvía el pago.

## Verificación

| Comando | Qué comprueba |
|---|---|
| `npm run typecheck` | Contratos TypeScript. |
| `npm test` | Presupuesto, permisos, confirmación repetida y conciliación con las migraciones en PostgreSQL embebido. No necesita Docker. |
| `npm run build` | Compilación de la aplicación. |
| `npx playwright install chromium` y `npm run test:e2e` | Navegación, estados, accesibilidad y confirmación en PC y móvil. La prueba de confirmación intercepta las respuestas locales; no conecta con un servicio. Puede usarse Edge instalado con `PLAYWRIGHT_CHANNEL=msedge`. |

Las pruebas de PostgreSQL embebido simulan el contexto de autenticación.
No sustituyen una prueba de Auth, PostgREST y sesiones concurrentes con
Supabase local. Si Docker no arranca, usa la demo de solo lectura y deja
pendiente esa verificación; no reconfigures el proyecto con un servicio remoto.
