# Nexo payment assistant
Branch: `codex/nexo-payment-assistant` · Baseline: `bdf84a8` · Delivery: ask-on-risk, local only.
Runners: Vitest, Playwright, local webhook stub, build. Forecast: 1,000–1,500 authored lines, plus the workflow export.

## Specs

- S1: «quiero que se abra desde una burbujita en la parte lateral derecha de la página» — in the existing web workspace, with keyboard and mobile support.
- S2: «uno no tiene que darle frases exactas, sino uno va a hablar con la IA y la IA te va a responder de acuerdo a lo que uno quiere y de acuerdo a los pagos» — one normalized webhook decision per turn; financial facts and writes stay in Nexo.
- S3: «Solamente quiero que me des el webhook a la llamada. Solamente necesito eso con los datos, o sea, el JSON que va a ir a los datos de N8N.» — same-origin web relay, test fixture, versioned request and response samples.
- S4: «entrégame también el JSON para importar a N8N, es lo que yo quiero» — full workflow, prompt, strict output, setup guide; user owns n8n activation.
- S5: «Todo necesita y todo debe estar funcionando desde la web, por supuesto.» — same app in development and the existing Caddy deployment shape; no separate demo, no transfers, no remote writes.

## Tasks

- [ ] T1 · S2/S3/S5 · inline, first: focused RED (missing relay), GREEN (6 tests) and typecheck. Risk 2/5; runtime verification pending.
- [ ] T2 · S2 · inline: missing preview RED, then 26 payment and browser-ledger tests GREEN. Risk 2/3; independent check pending.
- [ ] T3 · S1/S2/S5 · inline: global assistant panel and manual preparation seam. Depends on T1/T2.
- [ ] T4 · S3/S4 · inline: importable workflow, fixtures, runbook and final integration checks. Depends on T1/T3.

## Log

- L1: “Please implement the plan.” The approved plan includes the bubble, webhook JSON, full importable workflow and web runtime. The supplied webhook is for test mode only; this implementation uses a stub instead of accessing it. Preserve `.atl/` and existing local data. RDD is off (global setting); Engram reports the resolved project is not backed by known context.
- L2: «quiero que todo me lo digas es en español, siempre en español todo.» User-facing output, UI, prompt, and workflow documentation are in Spanish.
- L3: Relay/contract and startup candidate `07516e2`. Payment preview puts the existing terms calculation behind a new read-only member-scoped RPC. The existing proposal/approval API still uses the active cutoff; the new API can also inspect a later cutoff without applying it.
