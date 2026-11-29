# Nexo operational MVP in a test environment

Branch: `codex/nexo-mvp`. Delivery: local work-unit commits; no push or deployment. Forecast: 400+ authored lines across app, SQL and tests; each coherent unit stands alone. Runners: Vitest, local Supabase and Playwright.

## Specs

- S1: «Crear un adaptador del lado servidor con dos fuentes separadas: simulador local y conexión de pruebas verificada. Mostrar saldos por moneda y datos de depósito, guardar la moneda base como preferencia y validar destinos por país, moneda y ruta. La moneda base no convierte fondos. Sin conexión verificada, avanzar con datos ficticios y **dejar abierta** la validación con belo.»
- S2: «Mostrar importe y moneda de débito, importe y moneda de cobro, tasa, comisión y vencimiento. No permitir confirmar una cotización vencida o modificada. El asistente interpreta pedidos y explica el cálculo del servidor; no aprueba ni envía dinero. Mostrar rendimiento por monto, tasa y plazo, separado del saldo libre; sin tasa verificable, mostrar «Sin estimación».»
- S3: «Probar una ruta confirmada con un único débito, solo en un entorno verificado sin fondos reales. Revalidar saldo, reservas y cotización antes del envío. Si el resultado es incierto, conservar la reserva, consultar el estado de la misma operación y no reenviar. Registrar aprobador, fecha y referencia; mostrar «Realizado» solo después de la confirmación de belo.»
- S4: «Si falla la conexión, mostrar saldo no disponible; nunca confundirlo con cero ni sustituirlo por un saldo ficticio.»
- S5: «probar que 300 USDC dejan 700 en cuenta y 300 libres; que 650 se bloquean por un faltante de 50; y que una cotización vencida, una doble confirmación o una respuesta incierta no generan un envío indebido. Verificar el recorrido en PC y móvil.»
- S6: «distinguir pruebas simuladas de pruebas con belo. Las tarjetas que dependan de un entorno externo siguen abiertas hasta tener evidencia de ese entorno. No desplegar ni habilitar pagos reales.»

## Tasks

- [x] T1 · S1/S4/S5 · inline · `c61f5b5`: Local server funding adapter and persisted base currency; no external provider fallback. Risk 2 (company permissions). Four expected RED failures → 16 payment checks green; integration and browser checks passed.
- [ ] T2 · S2/S5 · delegated, blocked · The configured writer model is unavailable. Local expired-proposal SQL protection has a regression test; quote presentation, assistant expansion and yield calculation are still open. Do not invent a rate or payment path.
- [ ] T3 · S1–S3 · blocked externally · Account environment, real deposit/destination validation, quotes, payout and reconciliation require independently verified, authorized testing with no real funds.
- [ ] T4 · S5/S6 · inline · Initial local verification and Trello evidence posted; later app and authorized external behaviors remain unverified. Close only validated cards.

## Log

- L1 (user request): “PLEASE IMPLEMENT THIS PLAN: # Nexo: ejecutar los sprints 5 a 7 en entorno de pruebas”. Its implementation rows and acceptance rules are preserved verbatim in S1–S6. The first-step direction is «Si la conexión actual sigue sin poder verificarse como cuenta de pruebas, avanzar con el adaptador local y la moneda base sin tocar esa cuenta.»
- L2: At baseline `229fef8`, the existing payment simulator and reservations are in PostgreSQL. Preserve pre-existing changes to `.env.example`, `README.md`, `docs/LOCAL.md`, `supabase/config.jsonc` and `docs/design/`. The current account tool declares real-money capability and no independent proof of a test-only account is available. Do not query the account or bind any external operation to it. CodeGraph initialization is blocked by Windows application control; use bounded direct reading. Engram did not recognize the project context.
- L3: 24 Vitest checks, TypeScript and build passed. Browser suite passed 16, plus both new funding checks (PC and emulated mobile, loopback responses intercepted). Six local integration results with real Supabase Auth/PostgREST passed on an isolated Docker instance; security advisors reported no warnings or errors. No modifications to either existing local Supabase project. An independent verifier confirmed the grant/authorization seam and test assertions by static inspection. Supabase security and role evidence is local only.
- L4: For an existing local Nexo stack, run `npx supabase migration up` from this repository without `--remote`, then reload the app and use Fondos → Moneda base. The migration adds a nullable company preference and leaves balances, reservations and operations intact.
- L5: Trello readback shows one additional completion (Configurar moneda base de la empresa) and nine operational cards still open. Four cards received verified, non-duplicate evidence notes. The assigned Sprint 6 writer model was unavailable; no substitute wrote on its behalf. Windows application control blocked native review; the independent risk-2 verification and parent's spot check passed. No belo account reads, real transfers, remote Supabase, push or deployment.
