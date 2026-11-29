# Ejecutar Nexo en local

Nexo demuestra compromisos, recargas y pagos simulados. Por defecto no se conecta
a belo, no recibe depósitos reales, no envía dinero y no necesita un proveedor de IA.

Para desarrollo usa Node 22.12 o posterior de la rama 22, o Node 24.

## Abrir el espacio de pruebas

```sh
npm ci
npm run dev
```

Abre la URL local que imprime Vite. Sin variables de Supabase, Nexo usa una base
de pruebas en el navegador. Empieza con 0 USDC y cinco compromisos por 505 USDC.
1. En **Inicio → Recargar**, inicia y acredita 1.000 USDC. Inicio muestra
   1.000 USDC en cuenta y 495 libres después de las reservas.
2. En **Proyectos**, abre **Sitio editorial** o la nómina **Equipo regional**.
   Junto a cada compromiso, elige **Preparar pago**, revisa la moneda de cobro
   y aprueba. Para Bruna, consulta la misma operación en **Fondos → Movimientos**
   hasta que se confirme; no se vuelve a enviar.
3. Si completas los cinco pagos (101 USDC cada uno), quedan 495 USDC en cuenta
   y libres. También puedes registrar colaboradores y compromisos propios.

Los cambios se conservan al recargar la página en ese navegador y origen.
No se sincronizan entre dispositivos y se pierden al borrar los datos del sitio.
Si ya tienes un `.env.local` con Supabase configurado, Nexo abrirá el espacio
con sesión. Para ejecutar temporalmente la versión de navegador sin modificar
ese archivo, define `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`
como cadenas vacías antes de iniciar Vite.

## Construir Nexo con Nixpacks

`nixpacks.json` fija la imagen de construcción, Node 24.22.3 y Caddy.
El build instala desde el lockfile e incluye las dependencias opcionales de
Linux que necesita Vite. En el contenedor, `npm start` inicia Caddy y sirve
`dist/` en `PORT` (3000 si no está definido). Solo `/api/assistant/*` se dirige
al servicio del asistente, que escucha en la propia máquina. Si no se configura,
el resto de Nexo sigue funcionando. No se necesita cambiar de builder
ni activar Supabase para servir el espacio de pruebas en el navegador. Para desarrollar en
local sigue siendo suficiente `npm run dev`, sin Caddy.

## Probar el flujo con Supabase local

1. Inicia Docker y ejecuta `npx supabase start` desde este repositorio.
   Si ya tienes una instancia de Nexo, usa `npx supabase migration up --local`
   para aplicar migraciones pendientes sin reiniciar ni volver a sembrar sus datos.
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

## Recarga y pagos locales persistentes

1. Aplica las migraciones con `npx supabase migration up` (sin `--remote`) si la instancia
   de Nexo ya existía. No restablezcas la base para probarlo: se conservan las propuestas y el saldo anterior.
2. Entra como administrador y abre **Fondos → Recargar**. Inicia la recarga de
   1.000 USDC y confirme la misma referencia. El historial queda en ese panel.
3. En **Proyectos → Colaboradores**, registra una persona y selecciona la moneda
   sugerida por país. Luego cree un proyecto o nómina: al elegir esa persona,
   indica el importe que recibe y el tope de débito en USDC que quieres reservar.
   Ejemplo: **500 BRL** con un tope de **102 USDC**. La cotización ficticia debita
   101 USDC, incluida la comisión de 1 USDC. Un tope de 100 bloquea ese pago.
4. Prepara y confirma desde **Pagos**. **Fondos → Movimientos** muestra cuánto
   salió en USDC y cuánto recibió la persona.

## Conectar un proyecto de Supabase en la nube

1. Crea un proyecto de pruebas en Supabase. Desde la raíz del repositorio, inicia sesión y previsualiza las migraciones con la CLI incluida:

   ```powershell
   $projectRef = 'TU_PROJECT_REF'
   npx supabase login
   npx supabase link $projectRef
   npx supabase db push "--remote=$projectRef" --dry-run
   ```

   Si el destino y las migraciones son los esperados, repite el último comando sin `--dry-run`. No uses `--include-seed`: la semilla local contiene credenciales de demostración conocidas.
2. En **Authentication → Users**, crea o invita a un usuario. En la tabla `public.companies`, crea una empresa de prueba con `name`, `time_zone` y `cutoff`. Vincula el UUID del usuario y el de la empresa en `public.company_members` con `role = admin`. Autenticarse no concede acceso a una empresa por sí solo.
3. Configura `VITE_SUPABASE_URL` con la URL estándar `https://<project-ref>.supabase.co` y `VITE_SUPABASE_PUBLISHABLE_KEY` con la clave pública del mismo proyecto. No uses una clave secreta ni `service_role` en `VITE_*`. Reinicia Vite en desarrollo o vuelve a compilar el frontend en el alojamiento.
4. Entra en una ventana privada, crea un proyecto de prueba y recarga. Comprueba también que un usuario sin membresía no ve la empresa. Mantén desactivada la integración opcional con belo durante esta prueba.

Las migraciones crean tablas, políticas y funciones; no copian los datos locales. Si hay datos que conservar, prepara una copia y prueba su importación antes de cambiar de entorno. El espacio guardado en el navegador necesita una exportación aparte.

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
Supabase local. Si Docker no arranca, usa el espacio editable en el navegador y deja
pendiente esa verificación; no ejecutes `test:supabase` contra una base remota.

Para `test:supabase`, usa una **instancia descartable y recién sembrada**. En su
directorio de trabajo, copia `tests/integration/fixtures.sql` como
`supabase/seed.verify.sql` y carga ambos archivos de semilla con `supabase db reset
--sql-paths seed.sql --sql-paths seed.verify.sql`. No ejecutes este reinicio sobre
una base que quieras conservar. Configura `NEXO_LOCAL_INTEGRATION=disposable`,
`NEXO_LOCAL_API_URL` con la URL de loopback y `NEXO_LOCAL_PUBLISHABLE_KEY` con su
clave pública. La prueba cambia únicamente datos ficticios de esa instancia.
