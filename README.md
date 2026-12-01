# Sideways / Discovery Studio

**Find the opportunity you didn't ask for. Then find out whether anyone wants it.**

Sideways explores adjacent industries, challenges novelty claims and turns promising hypotheses into preregistered A/B experiments for Flashpoint. It keeps a visible curiosity trail, evidence ledger and results loop. The bundled case is an authored demonstration; arbitrary briefs use the optional live research engine.

![Sideways desktop workspace](docs/images/desktop.jpg)

## Run on your Mac

Open this folder in Cursor. Double-click `START.command`, or run:

```sh
cd ~/Developer/Sideways
.venv/bin/python server.py
```

Open **http://127.0.0.1:8765**. Python 3.10+ is required. Plain `python3 server.py` runs the complete offline app with no packages, keys or model. If the port is occupied, choose another: `PORT=8876 python3 server.py`.

## The complete demo

1. Click **Discover** with the bundled fashion question, six source reads and the direct-only comparison enabled.
2. Follow the curiosity trail from fashion through measurement standards and aviation asset records. Expand a suspended branch. Click an evidence ID to inspect its source.
3. Find **The garment fit record**. Read the prior-art challenge: digital product passports already exist. Select **Design a test**.
4. Inspect matched creative variants, the primary outcome and the preregistered target of 294 participants per arm at the default baseline/lift. Adjust the assumptions and recalculate.
5. Copy the Flashpoint brief to an authenticated MCP client, or export the plan and MCP request. Direct creation is available only after connection setup. No draft is sent automatically.
6. Under **Close the loop**, use the clearly labeled rehearsal counts or import a results JSON file. Download the template for its format. Update the decision; simulation never yields a real demand conclusion.
7. Export the complete research JSON or **Export decision brief** for a source-linked Markdown memo with experiment, provenance and uncertainty. Prepare the next live research brief when ready. Reopen the discovery from the sidebar after reloading or restarting the server.

Research, experiment plans, provenance, decisions and provider receipts are stored locally in `data/workspace.sqlite3`. Credentials are held in `.env` or the launch shell and are never sent to the browser, stored in that database, or included in exports. Back up `data/` for your work history. Exports provide portable individual records.

## Interface

The app adapts the owner's Ezra AI shell, sidebar, locally served Geist fonts, composer and responsive patterns at the owner's request. It adds dedicated Discovery, Evidence and Experiment views, keyboard navigation, reduced-motion support, connection diagnostics, a phone navigation drawer, saved history and JSON import/export. Original Ezra files were not changed. See `docs/UI-PROVENANCE.md` and the included font license.

## Enable live research at the event

No model is required before your event key is available. Copy `.env.example` to `.env` if needed, then edit **your local `.env`**:

```dotenv
ANTHROPIC_API_KEY=YOUR_EVENT_KEY
ANTHROPIC_MODEL=YOUR_ENABLED_MODEL_ID
TAVILY_API_KEY=YOUR_SEARCH_KEY
FLASHPOINT_ACCESS_TOKEN=
```

Open **Connections → Check connections**. Configuration reloads without restarting. Checks authenticate Anthropic using its model listing and Flashpoint using MCP tool discovery; they generate no model output or surveys. Tavily is exercised by the first live research search. A configured status alone is not verification.

Choose **Live research**, enter an unfamiliar brief and start with four searches. With comparison on, both strategies run: a six-search budget permits 12 searches and 16 model calls total. Actual input/output tokens and duration appear in the comparison. Research runs in a background job with phase updates, survives a page reload, and saves the result when complete. Running jobs cannot survive a server restart; completed discoveries can. A failed baseline does not discard completed adaptive research.

## Flashpoint

Official references: [API](https://docs.flashpoint.ai/api-reference), [connection setup](https://docs.flashpoint.ai/connect-mcp), [authentication](https://docs.flashpoint.ai/authentication).

The simplest event workflow uses **Copy Flashpoint brief** with an existing authenticated MCP client. The exported JSON is a `tools/call` envelope for `tool_survey` with a natural-language `brief`.

For the optional direct adapter:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-live-lock.txt
```

Set an authorized **MCP OAuth access token** in `FLASHPOINT_ACCESS_TOKEN`. Use the provider's supported connection flow; a web app token or arbitrary API key is not interchangeable. The package does not automate OAuth enrollment or renewal. Check Connections, review the exact plan, and explicitly create its unpublished draft. The server initializes an MCP session and makes one `tool_survey` call; it never follows a confirmation prompt. Inspect the saved provider response for survey ID, status, randomization and question quality. A receipt is not proof of completed study execution. Repeated requests within the saved discovery return its saved receipt instead of creating another survey.

The direct adapter was checked against installed MCP SDK 1.30.0 and tested with a mocked session; authenticated survey creation remains pending credentials. No publishing, recruiting, payments or actual human study has occurred.

## Verify

```sh
.venv/bin/python -m unittest discover -s tests -v
.venv/bin/python benchmark.py
node --check static/app.js
node --test tests/test_brief.cjs
.venv/bin/python scripts/verify_readiness.py --probe
```

The optional `--probe` makes unauthenticated requests to public provider endpoints to check reachability/authentication boundaries. It does not verify account access, run a model or create a study. `docs/INTEGRATION-READINESS.json` contains the observed result. See `docs/VERIFICATION.md` for browser coverage and exact tested scope.

## Architecture

- `engine.py`: original bounded research scheduler, live reasoning/search, curiosity frontier, deduplication, citation validation and model evidence audit.
- `validation.py`: original deterministic preregistration, sample calculation, Newcombe-Wilson interval and provenance-constrained decision.
- `flashpoint.py`: original single-call, explicitly approved draft adapter.
- `server.py`: localhost API, bounded background jobs, saved workspace and plan/decision handling.
- `storage.py`: transactional SQLite records. `settings.py`: allowlisted local `.env` parsing. `integrations.py`: configuration and non-generative auth checks.
- `static/`: no-build browser application with local assets.
- `PITCH.md`, `SUBMISSION.md`: demo script and submission package notes.

## Evidence and release limits

The six-read replay explores three conceptual domains versus one for the direct-only strategy and two counterevidence sources each. The fit-record discovery and source graph are authored. This is a reproducible case demonstration, not an independent generalization benchmark. Live search uses excerpts; its model audit is not independent full-text verification.

The outcome is survey concept opt-in, not actual purchase conversion. Imported human counts are manually reported and need external data/design review. Synthetic and simulated results remain rehearsals. The default normal-approximation sample target tests the specified lift against zero at two-sided alpha .05 and 80% power; it does not demonstrate that the true lift exceeds the minimum worthwhile effect.

This local server has no public authentication, multiuser isolation or deployment quotas. Keep it on localhost. No public deployment or submission has been made. The organizer materials establish December 1–3 and three-minute pitches on December 3, 5–6 p.m. Eastern. Full judging rules, eligibility and the exact submission cutoff still need confirmation; see `docs/EVENT-BRIEF.md`.
