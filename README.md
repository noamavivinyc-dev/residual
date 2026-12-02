# Sideways / The Missing Edition

> **Proprietary.** Copyright (c) 2026 Noam Avivi. All rights reserved. Hackathon organizers and judges may view and run this solely to evaluate it; any other use needs a written license. See [LICENSE](LICENSE).

**A newsroom that asks before it publishes.**

Give Sideways an editorial objective. It researches overlooked needs, develops three competing products, creates a Flashpoint study, listens to a synthetic reader panel, chooses a follow-up from the disagreement, asks again and builds a revised concept edition. Every section can show the response records behind it. A dedicated minority section preserves a need the leading concept might otherwise erase.

The completed Berkshire Eagle exploration is included as a clearly labeled **recorded provider run**. Both surveys and all 16 response records came from Flashpoint’s actual synthetic panel service. These are fictional readers, not human validation. The follow-up split 4 yes / 3 no / 1 unsure; the agent retained an inconclusive decision.

## Start here

Double-click `START.command`, or run `python3 server.py`, then open **http://127.0.0.1:8765**. On a clean checkout the recorded mission opens automatically without packages, credentials or teammates. Choose **See the revised edition**, expand **Why this exists**, then **Replay the learning loop**. Replay makes no provider calls. `docs/examples/missing-edition.html` is a standalone edition with embedded CSS and response records.

For a new connected mission, install `requirements-live-lock.txt` in a virtual environment and configure the ignored `.env`. The mission has a 6 USDC authorization ceiling within the cumulative wallet ceiling, eight fictional Berkshire readers, two unpublished surveys and no outreach. Anthropic usage is separate from the wallet ceiling. Calls can take minutes; saved checkpoints allow recovery without repeating completed studies. Unknown in-flight payment outcomes require inspection before retrying.

Read [the three-minute pitch](PITCH.md), [submission description](SUBMISSION.md) and [executed evidence and limitations](docs/MISSING-EDITION.md). The original fashion studio remains at **/studio**. Its features and earlier artifacts follow below; start at `/studio` for that demonstration.

---

# Original discovery studio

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

## Live research and the event wallet

Event credentials are configured locally in `.env` (permissions 0600; excluded from Git and submission ZIPs). Anthropic's native web search uses the same event key, so Tavily is optional. The selected model is `claude-sonnet-4-6`, verified against the account's model list.

```dotenv
ANTHROPIC_API_KEY=your-event-key
ANTHROPIC_MODEL=claude-sonnet-4-6
WALLET_ADDRESS=your-public-address
WALLET_PRIVATE_KEY=your-private-key
FLASHPOINT_MAX_USDC=6
```

Open **Connections → Check connections** for read-only Anthropic model and Flashpoint tool-discovery checks. Choose **Live research** for arbitrary questions. With native search, a budget of four searches permits ten model calls per strategy: four planning calls, four search calls, synthesis and audit. Comparison runs both strategies. Actual tokens, search requests and duration are recorded.

## Real Flashpoint fieldwork

The **Human feedback loop** in Experiment uses the official MCP server at `https://api.flashpoint.ai/mcp` directly. The wallet signs a namespaced challenge to obtain a short-lived JWT. The x402 SDK handles per-call USDC payment on Base. Keys and JWTs stay on the backend. Payments are limited to exact Base USDC, $0.60 per call and the configured cumulative ceiling (12 USDC in the owner’s current development environment, including earlier runs). A file-locked journal reserves authorizations before signing; reservations conservatively include attempts that may not settle.

1. **Create survey draft** sends the saved plan; **Continue unpublished draft** handles a provider plan-review step when needed.
2. **Check instrument** inspects the actual stored assignment, reachable paths and readiness findings. Publication remains disabled until the provider returns `design_verified: true`.
3. **Publish survey** requests a voluntary public response link. Flashpoint may require a second confirmation; the app preserves that conversation. No emails or paid sample are sent.
4. Share the public link with willing, eligible participants. Browser/agent-generated answers must never be passed off as human responses.
5. **Read responses & adapt** requests actual completed response data. With no completed human responses it waits. With human-source responses it asks Flashpoint to identify the evidence gap and create one unpublished follow-up draft. Raw provider receipts remain inspectable; inspect its source/counts and design before proceeding.
6. **Use follow-up draft** advances the current wave while retaining prior waves. The new instrument requires its own QA before publication.

Fieldwork jobs run in the background, survive a browser refresh and save results locally. A server restart interrupts an in-flight job; completed records survive. The app cannot guarantee provider behavior or verify someone's humanity from an API label. A small pilot is exploratory and does not satisfy the preregistered powered sample.

**Executed live:** authenticated research, cited native web searches, wallet authentication/tool discovery, creation and repair of a real draft, and public-link publication. The initial provider build incorrectly assigned every respondent to B; inspection caught the defect and the provider reports repairing it with `RANDOM(2)`. See `docs/LIVE-VERIFICATION.md` for IDs, exact scope and remaining respondent-dependent work.

## Solo entry: rehearse without other participants

In Experiment, **Run solo rehearsal** generates 12 explicitly fictional answers locally using Anthropic (six assigned to each concept), analyzes them with synthetic provenance and uses their concerns to prepare neutral follow-up questions. If Flashpoint is configured, it requests one separate unpublished draft marked `[SYNTHETIC REHEARSAL]`. The actual public survey and its response count are never altered. Re-running a saved rehearsal restores it without new model/provider calls.

This demonstrates the software feedback path when you are working alone. It does not demonstrate human validation, a real respondent panel or measured demand. The source and exports preserve that distinction.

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

- `engine.py`: bounded research scheduler, now with native Anthropic search, live reasoning/search, curiosity frontier, deduplication, citation validation and model evidence audit.
- `validation.py`: original deterministic preregistration, sample calculation, Newcombe-Wilson interval and provenance-constrained decision.
- `flashpoint.py`: MCP connection, draft adapter and wallet-backed calls.
- `server.py`: localhost API, bounded background jobs, saved workspace and plan/decision handling.
- `storage.py`: transactional SQLite records. `settings.py`: allowlisted local `.env` parsing. `integrations.py`: configuration and non-generative auth checks.
- `wallet.py`: wallet JWTs, exact USDC payment policy and durable authorization ceiling.
- `study.py`: saved provider conversations, QA/publication and response-driven follow-up drafts.
- `static/`: no-build browser application with local assets and fieldwork controls.
- `PITCH.md`, `SUBMISSION.md`: demo script and submission package notes.

## Evidence and release limits

The six-read replay explores three conceptual domains versus one for the direct-only strategy and two counterevidence sources each. The fit-record discovery and source graph are authored. This is a reproducible case demonstration, not an independent generalization benchmark. Live search uses excerpts; its model audit is not independent full-text verification.

The outcome is survey concept opt-in, not actual purchase conversion. Imported human counts are manually reported and need external data/design review. Synthetic and simulated results remain rehearsals. The default normal-approximation sample target tests the specified lift against zero at two-sided alpha .05 and 80% power; it does not demonstrate that the true lift exceeds the minimum worthwhile effect.

This local server has no public authentication, multiuser isolation or deployment quotas. Keep it on localhost. The app remains local; a Flashpoint respondent survey has been published. No competition submission has been made. The organizer materials establish December 1–3 and three-minute pitches on December 3, 5–6 p.m. Eastern. Full judging rules, eligibility and the exact submission cutoff still need confirmation; see `docs/EVENT-BRIEF.md`.
