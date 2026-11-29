# Nexo payment assistant
Branch: `codex/nexo-payment-assistant` · Baseline: `bdf84a8` · Delivery: ask-on-risk, local only.
Runners: Vitest, Playwright, local webhook stub, build. Forecast: 1,000–1,500 authored lines, plus the workflow export.

## Specs

- S1: «quiero que se abra desde una burbujita en la parte lateral derecha de la página» — in the existing web workspace, with keyboard and mobile support.
- S2: «uno no tiene que darle frases exactas, sino uno va a hablar con la IA y la IA te va a responder de acuerdo a lo que uno quiere y de acuerdo a los pagos» — one normalized webhook decision per turn; financial facts and writes stay in Nexo.
- S3: «Solamente quiero que me des el webhook a la llamada. Solamente necesito eso con los datos, o sea, el JSON que va a ir a los datos de N8N.» — same-origin web relay, test fixture, versioned request and response samples.
- S4: «entrégame también el JSON para importar a N8N, es lo que yo quiero» — full workflow, prompt, strict output, setup guide; user owns n8n activation.
- S5: «Todo necesita y todo debe estar funcionando desde la web, por supuesto.» — same app in development and the existing Caddy deployment shape; no separate demo, no transfers, no remote writes.
- S6: «la diea es poder hablar con el agente de ia» — retain recent conversational turns so «hola», «como etas», «si», «si» do not produce the same menu. Keep payment authorization outside the conversation; deliver an updated n8n export that accepts the existing v1.

## Tasks

- [x] T1 · S2/S3/S5 · inline: `07516e2`; focused RED, GREEN, typecheck, local HTTPS socket and independent authorization passed. Risk: items 2/5 (relay access and startup). Actual hosted startup not run.
- [x] T2 · S2 · inline: `15cdc6d`; missing preview RED, then 26 payment and browser-ledger tests GREEN. Risk: items 2/3 (database grants and shared calculation); independent read-only and tenant probes passed.
- [x] T3 · S1/S2/S5 · inline: `e26e648`; helper missing RED, then 2 unit and 4 focused browser checks GREEN; complete browser suite 22/22. Manual prep, keyboard return and failure state checked.
- [x] T4 · S3/S4 · inline: `444d4fa`; workflow missing RED, then 2 validator/export tests GREEN; generated workflow drift check passed. Live import belongs to user.
- [x] T5 · S6 · inline: `a25e107` plus the dialogue-catalog hardening commit, baseline `9a53bc2`. Bounded session context, v1 compatibility, exact browser replay and updated n8n export verified locally. Risk: items 2/3 (dialogue egress and webhook contract); independent scoped recheck passed. Actual n8n import and deployment remain user-owned.

## Log

- L1: “Please implement the plan.” The approved plan includes the bubble, webhook JSON, full importable workflow and web runtime. The supplied webhook is for test mode only; this implementation uses a stub instead of accessing it. Preserve `.atl/` and existing local data. RDD is off (global setting); Engram reports the resolved project is not backed by known context.
- L2: «quiero que todo me lo digas es en español, siempre en español todo.» User-facing output, UI, prompt, and workflow documentation are in Spanish.
- L3: Relay/contract and startup candidate `07516e2`. Payment preview puts the existing terms calculation behind a new read-only member-scoped RPC. The existing proposal/approval API still uses the active cutoff; the new API can also inspect a later cutoff without applying it.
- L4: Before/after probe from `bdf84a8` matched COP quote, confirmation, deduplication and balances. A real Vite HTTP request called a TLS-protected localhost webhook stub exactly once; cross-origin requests were rejected before forwarding. No contact to the user's instance.
- L5: Full Vitest: 51 passed; full Playwright: 22 passed across desktop and emulated mobile; build passed with existing PGlite/chunk-size warnings. After visual refinements, typecheck, mechanical detector, and four targeted browser checks passed. The live Caddy executable and n8n runtime are not installed here; no deployment or remote import attempted.
- L6: Independent verification found no reproducible blocker: altered/restarted sessions failed before any forward, the generated validator refused invalid model decisions, and other tenants and anon could not read preview; isolated read-only SQL left public tables unchanged. Added the session regression probe. Final Vitest: 52/52, generated export current. Screenshots captured on desktop and emulated mobile; physical device and live hosting are not verified. No push, deploy, Trello change or n8n request.
- L7: User reported «pero mira lo que sucede cuando hablo con el agente es como si no tuviera memoria de conversacion no se por que me aparece asi, la diea es poder hablar con el agente de ia pero mira lo que pasa.» Browser reproduction sent `hola → como etas → si → si`, each with `context.previous: null` and without a transcript, and rendered the same fixed clarification four times. User authorized the correction and updated export: «sii». No push or n8n write authorized for this correction. Preserve unrelated local Supabase edits.
- L8: RED: v1 workflow rejected `context.history` and the browser had no turn-memory helper. GREEN: 10 focused Vitest; 54 tracked Vitest, build/typecheck, generated artifact check, and four Playwright checks in desktop/emulated mobile. Browser replay checks exact phrases, six outgoing messages, a concrete question before the second «si», and no amounts from Nexo's records in the transcript. New n8n accepts old v1; import it first. Live model and user instance were not used. Independent contract/privacy check pending.
- L9: Independent probes rejected the unrestricted model text design: «Tu pago se realizó correctamente.», «Tienes mil dólares disponibles.» and «Paga todo ahora.» bypassed the word filter. RED observed. Replaced text from the model with a `reply_key` catalog validated by intent and need in the workflow and web. The same independent probe then rejected all three in output and history while accepting legitimate keys. Final 55 tracked Vitest, four targeted Playwright, typecheck/build and generated export check passed. Nine v1 input/output comparisons matched `9a53bc2`. The unrelated local Supabase test was excluded; no remote calls or changes.
