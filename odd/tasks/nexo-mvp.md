# Nexo local MVP

Branch: `codex/nexo-mvp`. Delivery: local work-unit commits only (exception-ok when a coherent unit exceeds the advisory size); no push, PR or deploy. Runners: npm, Vitest and Playwright.

## Specs

- S1: **Base navegable** — «Vite, React, TypeScript estricto, shadcn/ui con Base UI y Motion; conservar el lockfile de npm.» Verify the four routes, both themes, Home, loading and empty states.
- S2: **Proyectos y presupuesto** — «Supabase local: Auth y aislamiento por empresa.» Project, people and commitments; exact per-currency inclusive cutoff and deterministic assistant explanation.
- S3: **Aprobaciones simuladas** — «solo un administrador puede aprobar; el servidor revalida las condiciones y evita duplicados.» Preserve reviewed terms and reserve balances when the result is uncertain; do not resend.
- S4: **Fondos y entrega** — «depósito informativo sin direcciones reales, movimientos y comprobantes demo». Verify PC, mobile, keyboard, dock, no side scroll, reduced motion, empty, errors and offline.
- S5: «300 USDC dejan 700 en cuenta y 300 libres»; «650 USDC dejan un faltante de 50 y no se ejecutan». Add deterministic Vitest checks before financial implementation. Cover double confirmation, negative revalidation and no resend while reconciling.
- S6: «4 listas y 12 tarjetas» in the supplied Trello board, only after write authorization for this connection. No duplicate objects, invented dates, or unevidenced completion.
- S7: «Si Supabase local no arranca, mantener la demo navegable y dejar abiertas las tarjetas que dependan de la base. No usar el MCP de belo, pagos reales, servicios remotos, push ni despliegue.»
- S8: «cambia el proyecto, no voy hacer nada en easypanel». Keep Nixpacks; fix the Node and optional native package installation in the repository, without editing the service.
- S9: «Missing script: "start"». The repository must support the container running `npm start` without any Easypanel settings change.
- S10: «ya esta docker, entonces realizalo ahora mismo». Verify the agreed simulated flow against an isolated local Supabase instance, complete the documented assistant instruction, and implement the verified terminal outcome for simulated reconciliation.

## Tasks

- [x] T1 · S1 · inline · `19a5d5b`: Vite, responsive navigation, light/dark theme and Home. Typecheck, 2 Vitest and 4 Playwright cases passed; build succeeded.
- [x] T2 · S2, S5 · inline · `19a5d5b`, `ecdc84e`: local Docker Auth and PostgREST verified the membership roles, tenant isolation and persistence of projects, collaborators and commitments in a second session. Risk 2 (authorization).
- [x] T3 · S3, S5 · inline · `19a5d5b`, `ecdc84e`: embedded SQL and concurrent local Supabase Auth sessions verified revalidation, idempotency, spend protection across distinct commitments and reconciliation without resending. Risk 4 (concurrent confirmations).
- [x] T4 · S4, S7 · inline · `19a5d5b`, `ecdc84e`: funds, history, local documentation, and 14 Playwright PC/mobile checks including intercepted confirmation and offline.
- [x] T5 · S6 · inline: [Trello board](https://trello.com/b/KBhLE9dv/nexo-hackathon-ia-30x) populated and read back: four sprint lists, three cards each, all 12 complete after adding verified local evidence to the seven previously open cards.
- [ ] T6 · S8–S9 · inline: pin the Nixpacks image and compatible Node runtime, install optional packages from the lockfile, and serve the static build through `npm start`. Risk 5 (build environment). Linux container verification pending.
- [x] T7 · S2–S5, S10 · inline · `98a4080`: deterministic assistant and terminal simulated reconciliation verified against a disposable Supabase instance and through the browser. Risk 2/4 (permissions and concurrent balance updates).

## Log

- L1 (original request):

```text
PLEASE IMPLEMENT THIS PLAN:
# Nexo: cuatro sprints en Trello

Revisé el [tablero de Nexo](https://trello.com/b/KBhLE9dv/nexo-hackathon-ia-30x): está abierto y no tiene listas. **Todavía no creé tarjetas ni modifiqué la app.**

## Sprints y tarjetas

| Lista | Tarjetas y criterio de cierre |
|---|---|
| **Sprint 1 · Base navegable** | **Base local:** Vite, React, TypeScript estricto, shadcn/ui con Base UI y Motion; conservar el lockfile de npm. **Navegación y temas:** las cuatro rutas funcionan en PC y móvil, con tema claro y oscuro. **Inicio demo:** tarjetas y atajos del diseño, con estados de carga y vacío. |
| **Sprint 2 · Proyectos y presupuesto** | **Supabase local:** Auth y aislamiento por empresa. **Proyectos y colaboradores:** registrar compromisos sin mover dinero. **Reservas y asistente demo:** calcular importes exactos por moneda y aplicar el corte inclusivo; el asistente explica el cálculo, no fija importes. |
| **Sprint 3 · Aprobaciones simuladas** | **Cola y revisión:** mostrar destino enmascarado, débito, monto recibido, comisión y saldos separados. **Confirmación:** solo un administrador puede aprobar; el servidor revalida las condiciones y evita duplicados. **Conciliación:** un resultado incierto no se reenvía ni se muestra como realizado. |
| **Sprint 4 · Fondos y entrega** | **Fondos e historial:** depósito informativo sin direcciones reales, movimientos y comprobantes demo. **Playwright:** verificar PC, móvil, teclado, dock, scroll, movimiento reducido, vacío, error y desconexión. **Entrega local:** documentar el arranque y reportar resultados de `dev`, `typecheck`, `test`, `build` y `test:e2e`. |

## Cómo seguir el avance

- En modo ejecución y con autorización de escritura en Trello, crear **4 listas y 12 tarjetas** en ese tablero, sin duplicados ni fechas inventadas. Cada tarjeta tendrá un entregable, su criterio de cierre y la evidencia observada antes de marcarla como completada.
- Empezar por el Sprint 1. Antes de implementar reglas de dinero, escribir las pruebas Vitest: **300 USDC dejan 700 en cuenta y 300 libres**; **650 USDC dejan un faltante de 50 y no se ejecutan**. Cubrir doble confirmación, revalidación negativa y conciliación sin reenvío.
- Si Supabase local no arranca, mantener la demo navegable y dejar abiertas las tarjetas que dependan de la base. No usar el MCP de belo, pagos reales, servicios remotos, push ni despliegue.

## Key Learnings:

1. El tablero está vacío; se puede organizar por sprint sin mover trabajo existente.
2. Engram no pudo guardar el seguimiento del proyecto.
```

- L2: The initial tree contains product/design/engineering documents, modified README and untracked private/design assets. Preserve them. Trello was inspected with read-only authorization. Engram mirror is pending; the current project is not backed by registered context.
- L3: Sprint 1 passed on desktop and mobile emulation using Windows Edge. Local Docker daemon unavailable; add an embedded PostgreSQL test harness strictly for Vitest to exercise the same SQL used by Supabase. Native review executable was blocked by application control.
- L4: SQL-first RED was observed (7 failures on missing companies). GREEN: all 7 finance tests, including unchanged financial state on rejected operations. The independent verifier confirmed the probes and the company-lock order, but not concurrent real DB sessions.
- L5: Final browser verification: 14 passed on PC and mobile emulation. Both simulated administrator confirmation checks intercept loopback API responses; neither touches a local or remote account. The local CLI was configured but Docker did not respond.
- L6: Independent visual correction verified 48px touch targets and found the assistant action reachable above the dock at the captured scroll position. Playwright measured width from 320 to 1440px. Local work-unit commits recorded without staging the existing README or design work.
- L7: Trello write completed and read back. All 12 cards contain an outcome, acceptance criteria and observed evidence. No due dates were assigned. Cards that require live Supabase were left open.
- L8: Easypanel’s build first used Node 18.20.5, then 22.11.0; the second log lacked Rolldown’s Linux native package even though it was in the lockfile. The repository now declares the Nixpacks plan explicitly. No panel or deployment settings were changed.
- L9: Observed three failing configuration tests before the fix, then three passing. Full Vitest suite (12) and the Windows build passed. An offline npm ci dry run targeting Linux x64 GNU included the locked Rolldown binding (1.3.4). Docker was unavailable; the generated Linux container has not been executed.
- L10: The container ran `npm start` and reported that the script was missing. The same failure reproduced locally. Nixpacks and npm now share the Caddy production entrypoint.
- L11: The 12 Vitest checks and build passed. Running `npm start` with checksum-verified Caddy 2.11.7 on Windows returned HTTP 200 for the built homepage and script asset, and 404 for the project manifest. Easypanel/Linux startup was not exercised.
- L12: «ya esta docker, entonces realizalo ahora mismo». Docker responds. Another local project uses default ports; verify Nexo in a disposable stack with a distinct project ID and ports without touching the other project.
- L13: Real Auth exposed a reserved SQL variable name: `nexo_overview` returned `postgres` instead of the company membership role. Reproduced the failure in Vitest and verified the new migration returns `admin` or `member`. A fresh disposable reset and `npm run test:supabase` reported 6 passes (five scenarios and their parent test). Typecheck, all 19 Vitest checks, and build passed. The 16 Edge Playwright checks passed after starting their own loopback Vite without interrupting an existing session. Separate browser smoke against the real local Supabase verified sign-in, assistant, approval, a persisted failed reconciliation on PC, plus a persisted demo receipt on emulated mobile.
- L14: Local Supabase security advisors reported no warnings/errors. Independent financial review passed all 14 focused cases in an isolated copy; the parent spot check passed all 11 payment cases. Windows application control still blocks `gentle-ai` native review. Closed the seven remaining Trello cards and read back 12/12 complete, with exactly one new evidence comment per updated card. Removed the disposable test stack without restarting other projects. No push, deploy, remote Supabase or real payments. Engram mirror pending because its project context is not registered.
