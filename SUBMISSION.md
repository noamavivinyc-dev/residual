# Sideways submission package

## Project description

Sideways is a curiosity-driven market research studio. It follows promising tangents across industries, searches for counterevidence, and turns surviving hypotheses into preregistered experiments for Flashpoint. A visible evidence trail connects each idea to its sources. Matched creative variants, sample targets, wallet-backed MCP fieldwork and provenance-aware result analysis close the research loop. A clean local workspace preserves discoveries, plans and decisions between sessions.

## What is implemented and tested

- Adaptive and direct-only research engines with bounded calls, citations and an evidence audit.
- A reproducible curated fashion case, clearly labeled as authored.
- Ezra-derived responsive interface with separate research, evidence and experiment views.
- Local saved history, background jobs, partial-failure recovery and JSON import/export.
- Deterministic preregistration and uncertainty-aware analysis, with simulation/synthetic safeguards.
- Flashpoint wallet authentication, capped x402 payments, actual survey creation/QA/publication, persistent fieldwork and response-driven follow-up requests.

See `docs/VERIFICATION.md` for executed tests. Authenticated live research, native web search, wallet sign-in, tool discovery and survey creation/repair/publication have been exercised. The solo rehearsal exercises response interpretation and a separate unpublished follow-up using explicitly fictional local answers. Human responses and a real-human second wave remain pending. See `docs/LIVE-VERIFICATION.md`.

## Demo sequence

Open the saved live run → inspect its cited sources, counterevidence and audit → open the separately labeled garment-fit-record study → show the actual QA repair and live response link → read actual responses when available → explain the next unpublished draft and uncertainty. Keep the authored offline case as a labeled fallback.

Use the three-minute script in `PITCH.md`. If the provider connection is available, demonstrate the real survey receipt and its randomized instrument; otherwise identify the handoff as an exported draft request.

## Event-day completion

1. The supplied organizer materials establish December 1–3, a 48-hour hybrid event and three-minute pitches on December 3, 5–6 p.m. Eastern. Confirm prebuilt-code rules, team size, judging weights, submission format and exact cutoff; see `docs/EVENT-BRIEF.md`.
2. Add event credentials to `.env`. Check connections, execute an unfamiliar live brief, inspect every material source and retain the exported run with usage/latency.
3. Create an unpublished Flashpoint draft. Inspect the actual survey/conversation identifiers, status, randomization and outcome coding. Publishing or recruiting requires a separate deliberate action in the provider account.
4. Record the demo, provide the required public repository or URL only if the rules demand it, and submit through the organizer's form. The local app has not been publicly deployed or submitted.

## Reproducible delivery

The source ZIP excludes credentials, local research data, logs, caches, the virtual environment and Git internals. A new machine can run the full offline app with Python alone; optional MCP dependencies are pinned in `requirements-live-lock.txt`. The original scheduling and statistical validation remain in place; search and Flashpoint integration have been extended.
