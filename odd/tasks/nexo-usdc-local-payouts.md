# Nexo: recarga USDC y pagos locales
Branch: `codex/nexo-usdc-local-payouts` (baseline `4af67d1`). Delivery: local work-unit commits; no push/deploy. Runners: Vitest/PGlite, Playwright, disposable local Supabase.
Forecast: about 850–1,100 authored changed lines across the two lanes; delivery strategy `single-pr` only if separately authorized.

## Specs

- S1: «La empresa **recarga y debita únicamente USDC**.» «En **Fondos → Recargar**, simular una recarga de **1.000 USDC**. Mostrarla primero como pendiente y después como confirmada. El saldo solo aumenta al confirmar la acreditación, y una confirmación repetida no lo vuelve a aumentar. La demo no muestra direcciones utilizables.»
- S2: «Preparar un **proyecto** con Alicia (Colombia, COP) y Bruna (Brasil, BRL), y una **nómina** con Diego (México, MXN), Camila (Chile, CLP) y Lucía (Argentina, ARS). Mostrar país, moneda de cobro y destino enmascarado.»
- S3: «Fijar el importe que recibe cada persona en su moneda. Mostrar cuánto se debita en USDC, la comisión incluida, la tasa, el vencimiento y los saldos posteriores.» «Con cinco pagos y otros **400 USDC protegidos**, quedan **495 USDC en cuenta y 95 USDC libres**.»
- S4: «El administrador confirma cada pago por separado, incluso dentro de una nómina.» «La demo muestra un resultado incierto: la reserva se mantiene, no aparece un segundo envío y el historial consulta **la misma referencia** hasta mostrar «Realizado (simulación)».»
- S5: «Usar un catálogo común para Fondos, Colaboradores, Cotización e Historial.» «Distinguir siempre **moneda local** de **stablecoin**». «usar activos oficiales permitidos y servirlos desde Nexo: SVG cuando esté disponible y una etiqueta con el código si falta el icono.»
- S6: «Mantener dos flujos separados: **demo sin credenciales**, con ejemplos reiniciables, y **Supabase local**, con recargas, compromisos, aprobaciones e historial persistentes.» «el servidor reserva un tope de débito en USDC por compromiso y rechaza cotizaciones que superen ese tope, dejen un faltante o hayan cambiado.»
- S7: «Usar el MCP para verificar **direcciones de depósito de USDC, saldos y estados** únicamente con una cuenta de pruebas autorizada.» «Si belo cambia el precio, no informa el débito o usa otra moneda, se bloquea.»
- S8: «Probar en PC y móvil el recorrido desde el menú hasta el comprobante, con los cinco destinatarios, un proyecto y una nómina.» «**300 USDC dejan 700 en cuenta y 300 libres**; **650 USDC se bloquean por un faltante de 50**.» «Registrar en Trello por separado la evidencia simulada y la verificada con belo.»

## Tasks

- [x] T1 · S1/S6 · inline · `db5d47f` local deposit RPC and tests; risk item 4 (duplicate financial credits).
- [x] T2 · S2–S4/S6/S8 · inline after T1 · `845e4e8`: extended existing USDC reservations and exact debit/approval in Supabase; risks items 2/4 (permissions/concurrency).
- [x] T3 · S1–S5/S8 · inline after persisted contract · `75e31e5`: catalog and public interactive walkthrough with fixed non-networked fixtures. Risk: none (isolated simulated state).
- [x] T4 · S1–S6/S8 · inline after T2–T3 · `0ad913c`: authenticated UI wires existing payment/review and new deposits, guide, verification and Trello evidence. Risk: none (the UI uses the permission and monetary boundaries verified in T1/T2).
- [ ] T5 · S7 · blocked externally · the MCP connection has no verified sandbox attestation. No account calls or external operations until an authorized test-only account, USDC-only routes and exact admin approval can be demonstrated.

## Log

- L1 · User's authorized implementation plan (verbatim):

> PLEASE IMPLEMENT THIS PLAN:
> # Nexo: recargar USDC y pagar en cinco monedas locales
>
> La empresa **recarga y debita únicamente USDC**. Cada colaborador cobra el importe acordado en su moneda local: **COP, BRL, MXN, CLP o ARS**. El recorrido completo estará disponible en **Recorrido de prueba**, desde el menú de escritorio y móvil, sin iniciar sesión ni conectar una cuenta.
>
> ## Recorrido para la entrega
>
> 1. **Recargar fondos.** En **Fondos → Recargar**, simular una recarga de **1.000 USDC**. Mostrarla primero como pendiente y después como confirmada. El saldo solo aumenta al confirmar la acreditación, y una confirmación repetida no lo vuelve a aumentar. La demo no muestra direcciones utilizables.
> 2. **Elegir a quién pagar.** Preparar un **proyecto** con Alicia (Colombia, COP) y Bruna (Brasil, BRL), y una **nómina** con Diego (México, MXN), Camila (Chile, CLP) y Lucía (Argentina, ARS). Mostrar país, moneda de cobro y destino enmascarado. En la app conectada, el país sugiere la moneda, pero la ruta habilitada determina si se puede pagar.
> 3. **Revisar la cotización.** Fijar el importe que recibe cada persona en su moneda. Mostrar cuánto se debita en USDC, la comisión incluida, la tasa, el vencimiento y los saldos posteriores. Para la presentación, cada ejemplo debita **101 USDC** —100 convertidos y 1 de comisión ficticia—. Con cinco pagos y otros **400 USDC protegidos**, quedan **495 USDC en cuenta y 95 USDC libres**.
> 4. **Aprobar y seguir el resultado.** El administrador confirma cada pago por separado, incluso dentro de una nómina. La demo muestra un resultado incierto: la reserva se mantiene, no aparece un segundo envío y el historial consulta **la misma referencia** hasta mostrar «Realizado (simulación)».
>
> ## Monedas e iconos
>
> - Usar un catálogo común para Fondos, Colaboradores, Cotización e Historial. Distinguir siempre **moneda local** de **stablecoin**: COP ≠ COLt, BRL ≠ BRAt, MXN ≠ MEXt, CLP ≠ CHLt y ARS ≠ ARGt. Mostrar nombre y código junto al icono. [Catálogo oficial de Twin](https://docs.twin.finance/en/stablecoins/README)
> - Consumir un catálogo oficial de belo si se verifica un endpoint que entregue iconos. **No pude verificar una API pública de SVG de belo ni abrir la guía de Notion**. Para que la entrega no dependa de eso, usar activos oficiales permitidos y servirlos desde Nexo: SVG cuando esté disponible y una etiqueta con el código si falta el icono. Los activos que encontré en el catálogo público de Twin están enlazados como AVIF; no se presentarán como SVG. [Iconos de Twin](https://www.twin.finance/stablecoins) · [Kit de USDC](https://www.circle.com/pressroom)
>
> ## Cómo se integra con belo
>
> - Mantener dos flujos separados: **demo sin credenciales**, con ejemplos reiniciables, y **Supabase local**, con recargas, compromisos, aprobaciones e historial persistentes. En el flujo persistente, el servidor reserva un tope de débito en USDC por compromiso y rechaza cotizaciones que superen ese tope, dejen un faltante o hayan cambiado.
> - Usar el MCP para verificar **direcciones de depósito de USDC, saldos y estados** únicamente con una cuenta de pruebas autorizada. El proveedor confirma las acreditaciones: Nexo no suma el depósito otra vez al saldo informado ni sustituye una lectura fallida por datos demo.
> - El MCP documenta **Pix para BRL** y **retiro a CVU/CBU/alias para ARS**. Son las dos primeras rutas a verificar. Solo se habilita una prueba de envío si la cotización y la confirmación mantienen el **débito exclusivamente en USDC** y el administrador aprueba las condiciones exactas. Si belo cambia el precio, no informa el débito o usa otra moneda, se bloquea. **COP, MXN y CLP quedan como simulados** hasta verificar sus rutas por separado. [Capacidades de belo](https://www.belo.app/apis)
>
> ## Criterios de entrega
>
> - Probar en PC y móvil el recorrido desde el menú hasta el comprobante, con los cinco destinatarios, un proyecto y una nómina. La demo funciona aunque falle la descarga de un icono.
> - Verificar recarga duplicada, comisión incluida, cotización vencida o cambiada, destino sin ruta, permisos y conciliación sin reenvío. Mantener los casos de control: **300 USDC dejan 700 en cuenta y 300 libres**; **650 USDC se bloquean por un faltante de 50**.
> - Registrar en Trello por separado la evidencia simulada y la verificada con belo. **En este turno no cambié el código ni moví fondos.** Engram no pudo guardar estas decisiones.
>
> ## Key Learnings:
> 1. El código de la moneda que cobra el colaborador y el activo que paga la empresa son datos distintos. Una ruta local solo cumple el alcance si belo confirma que todo el débito sale de USDC.

- L2: Engram sees the repository path but rejects the project in project-scoped operations; mirror pending. Use the existing company lock and USDC commitment cap for the persistent flow; no provider writes or assumed sandbox. Keep old 300/650 direct cases and proposal serialization compatible.
- L3: T1 RED (missing RPCs) → 2 focused tests PASS; independent 28-assertion Node/PGlite probe passed. Two real local Supabase sessions confirmed the same pending deposit concurrently and credited exactly 1,000 USDC once; 7 integration results and no security advisor findings. The local commit is `db5d47f`. Confirmed the public belo price endpoint (167 rows at inspection) has no logo/SVG fields; Circle's public brand kit includes a token SVG. Twin's public mark policy does not document an authorization for this project, so use the currency-code fallback for Twin logos until a permitted source is supplied.
- L4: T2 RED (three legacy cases did not model quotes) → 22/22 PGlite. Docker: 8 integration results including real concurrent BRL confirmation and no advisor findings. The independent verifier confirmed exact legacy serialized 300/650 terms, old ready quote upgrade, five debits and final balances, mismatched routes and permission rejection. Its scratch harness stopped before anonymous/expiry/reconciliation assertions; parent covered those in PGlite plus concurrent confirmation in real local PostgreSQL. Local commit `845e4e8`.
- L5: T3 RED (missing simulated state module and missing international journey UI) → 4 focused reducer/catalog tests plus both desktop/mobile walkthrough variants. Headless compiled preview displayed the official USDC SVG and passed 1440/390/320 px overflow checks. Playwright also interrupted the SVG download and completed all five payments and a detailed receipt without external requests. Legacy 300/650 examples remain accessible under Pruebas de presupuesto. Commit `75e31e5`.
- L6: T4 RED (missing authenticated deposit panel) → focused PC/mobile browser tests and real disposable Auth/PostgREST browser smoke. Verified durable deposit, suggested MXN on inline collaborator creation, payroll creation, confirmation, and a receipt with masked destination and separate 101 USDC / 2.000 MXN. Final: 51 Vitest, 30 Playwright, 8 Supabase integration results, TypeScript and build passed. Native receipt review remains disabled/unmanaged per the user's global mode. Removed only the disposable stack and verifier scratch paths. Commit `0ad913c`.
- L7: Appended and read back simulated evidence on five existing Trello cards (funding, quotes, execution, reconciliation and pilot); provider-dependent cards remain open. No push, no merge, no deployment, no private account reads or funds moved. The public price API was inspected without credentials and is not a logo or settlement source.
