# Sideways submission package

## Project description

Sideways is a curiosity-driven market research studio. It follows promising tangents across industries, searches for counterevidence, and turns surviving hypotheses into preregistered experiments for Flashpoint. A visible evidence trail connects each idea to its sources. Matched creative variants, sample targets, a draft-only MCP handoff and provenance-aware result analysis close the research loop. A clean local workspace preserves discoveries, plans and decisions between sessions.

## What is implemented and tested

- Adaptive and direct-only research engines with bounded calls, citations and an evidence audit.
- A reproducible curated fashion case, clearly labeled as authored.
- Ezra-derived responsive interface with separate research, evidence and experiment views.
- Local saved history, background jobs, partial-failure recovery and JSON import/export.
- Deterministic preregistration and uncertainty-aware analysis, with simulation/synthetic safeguards.
- Flashpoint `tool_survey` draft brief export and optional authenticated MCP adapter.

See `docs/VERIFICATION.md` for executed tests. Authenticated live research and survey creation await event credentials. No real respondent data has been collected.

## Demo sequence

Discover → inspect aviation/standards connection → inspect fashion prior art → design the garment fit record test → export Flashpoint brief → analyze simulated counts → show a clearly labeled next investigation → reopen saved discovery.

Use the three-minute script in `PITCH.md`. If the provider connection is available, demonstrate the real survey receipt and its randomized instrument; otherwise identify the handoff as an exported draft request.

## Event-day completion

1. The supplied organizer materials establish December 1–3, a 48-hour hybrid event and three-minute pitches on December 3, 5–6 p.m. Eastern. Confirm prebuilt-code rules, team size, judging weights, submission format and exact cutoff; see `docs/EVENT-BRIEF.md`.
2. Add event credentials to `.env`. Check connections, execute an unfamiliar live brief, inspect every material source and retain the exported run with usage/latency.
3. Create an unpublished Flashpoint draft. Inspect the actual survey/conversation identifiers, status, randomization and outcome coding. Publishing or recruiting requires a separate deliberate action in the provider account.
4. Record the demo, provide the required public repository or URL only if the rules demand it, and submit through the organizer's form. The local app has not been publicly deployed or submitted.

## Reproducible delivery

The source ZIP excludes credentials, local research data, logs, caches, the virtual environment and Git internals. A new machine can run the full offline app with Python alone; optional MCP dependencies are pinned in `requirements-live-lock.txt`. The original research, validation and Flashpoint modules are preserved.
