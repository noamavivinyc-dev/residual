# Current editorial entry

The default homepage is now The Missing Edition. See `MISSING-EDITION.md` for the completed two-wave provider run, actual IDs, evidence, recovery notes and practical limits. The earlier verification below concerns the original research studio at `/studio`.

---

> This file records the earlier offline build. Current live integrations, tests and limitations are documented in [LIVE-VERIFICATION.md](LIVE-VERIFICATION.md).

# Sideways verification — December 1, 2026

## Automated checks

- 33 / 33 Python tests passed using Python 3.13.5 in the project virtual environment. No skips. Exact output: `TEST_RESULTS.txt`.
- JavaScript syntax: `node --check static/app.js` passed on Node 22.23.1.
- Python compilation passed for the server and added storage/settings/integration modules.
- Optional MCP SDK 1.30.0 installed; `pip check` passed. Dependencies captured in `requirements-live-lock.txt`.
- Curated benchmark reproduced: six reads per strategy, three conceptual domains adaptive versus one baseline, two counterevidence sources each. This is an authored example, not an independent performance study.
- `engine.py`, `validation.py` and `flashpoint.py` are unchanged from the supplied ZIP. Original source preserved in the initial Git commit.

Coverage includes original engine/analysis tests, research HTTP workflow, persistent completed sessions and plan lookup after volatile state is cleared, analysis invalidation after plan changes, preserving adaptive results on baseline failure, JSON input/type validation, host/origin restrictions, private-path protection, secret-free configuration, shell/environment precedence, provider request contracts, MCP initialize + exactly one draft call with a mocked SDK session, and experiment/session association.

## Browser workflow

Tested against the actual local server at `http://127.0.0.1:8765` in the desktop in-app browser. Checked 1440×1000 desktop and 390×844 phone layouts and the normal app viewport. Phone document width equals viewport width; no horizontal overflow was observed. Closed phone navigation becomes inaccessible until opened. Temporary viewport overrides were reset.

Executed in browser:

1. Curated six-read discovery with direct-only comparison; saved history appeared.
2. Clickable evidence ID opened the correct source detail; inspected the aviation analogy.
3. Garment fit record → experiment designer; default target 294 per arm, matched variants and full preregistration.
4. Flashpoint brief copy action and downloaded experiment JSON; inspected downloaded plan title and contents on disk.
5. Simulated counts → +16.0 percentage-point estimated lift with a rehearsal-only decision.
6. Imported a synthetic JSON fixture with 400 respondents per arm, 80/144 opt-ins and an explicit QA provenance note. The decision remained rehearsal-only.
7. Imported invalid counts with opt-ins exceeding respondents. UI rejected the import and preserved prior valid counts.
8. Reloaded and reopened history; synthetic provenance, imported counts, source note and saved decision restored.
9. Restarted the actual server process and reopened the saved discovery/experiment successfully.
10. Prepared the next research brief; attempting live research without credentials opened setup instead of calling a model.
11. Phone menu, connection drawer, missing-credential diagnostics, view switching and evidence navigation.
12. Browser console inspection returned no warnings or errors.

Visual captures are in local `artifacts/`. The editor screenshot visibly showed the Sideways project folder in Cursor. Ezra AI's source project was read only.

## Live integration readiness

Current official documentation checked:

- [Anthropic Messages](https://platform.claude.com/docs/en/api/messages)
- [Tavily Search](https://docs.tavily.com/documentation/api-reference/endpoint/search)
- [Flashpoint API](https://docs.flashpoint.ai/api-reference)
- [Flashpoint MCP connection](https://docs.flashpoint.ai/connect-mcp)
- [Flashpoint authentication](https://docs.flashpoint.ai/authentication)

Public unauthenticated probes reached all three providers and received HTTP 401. See `INTEGRATION-READINESS.json`. These establish reachability and authentication boundaries, not authorized account access. The SDK transport signature was inspected locally and the adapter handshake/call path was exercised with a mock, not a real token.

At the user's request, no model is used until event access is available. No generative model calls, successful authenticated searches, real Flashpoint tool calls, survey publishing, recruitment, payments or human data collection occurred. Live end-to-end operation remains pending credentials. Credentials must be entered locally, not into chat.

## Submission scope

A local runnable source package, interface, pitch and submission notes are prepared. No public repository, deployment, video, social post or event submission has been published. The user has since supplied organizer emails and the event flyer: December 1–3, 48 hours, three-minute pitches December 3, 5–6 p.m. Eastern. The detailed rubric and exact submission cutoff remain unverified. See `EVENT-BRIEF.md`.

## Competition preparation update — December 1

Added a portable Markdown decision brief export. Five Node tests pass for provenance labeling, simulation/synthetic demand safeguards, incomplete handoff/results, safe source links, and missing workspace behavior. The Python suite remains 33/33 passing. Browser download was exercised against a saved synthetic run; its downloaded Markdown was inspected for the actual hypothesis, cited source links and rehearsal labeling. Browser console returned no warnings/errors. Updated the pitch to the actual three-minute event format. No model calls or paid actions were made.
