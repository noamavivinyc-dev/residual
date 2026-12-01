# Sideways / Discovery Studio

**Find the opportunity you didn't ask for. Then find out whether anyone wants it.**

Sideways is a local creative-market research agent. It selects research branches by their potential to change a decision, carries forward promising tangents, checks competing products and prior art, converts a candidate opportunity into an A/B experiment, hands a draft to Flashpoint, and turns returned aggregate counts into a constrained next decision. The offline mode is deliberately a transparent curated demonstration; live mode is the general-purpose agent.

## Start in under a minute

Requires Python 3.10 or later. Extract the archive, open the `sideways_v2` folder, and in Terminal run:

```sh
python3 server.py
```

Open **http://127.0.0.1:8765**. On macOS `START.command` is an optional launcher; if Gatekeeper blocks it, use Terminal instead. No API keys or pip installs required for the bundled case. If port 8765 is busy, run `PORT=8876 python3 server.py` and visit that port.

1. Click **Discover** with the default question and six reads. Both research strategies run on the same curated corpus.
2. Expand suspended paths and evidence citations. The agent surfaces the fact that digital product passports already exist: the testable differentiator is a portable, fit-specific seller record.
3. Choose **Design a test** on the garment fit record. Compare the control and treatment; adjust the baseline and minimum meaningful lift before collecting data.
4. Export the experiment or create an unpublished Flashpoint draft with authorized credentials. For an offline rehearsal, use the clearly labeled simulated counts and click **Update decision**. The app refuses to conclude real demand from synthetic or simulated results.
5. Import aggregate counts manually after a real study; provide a source or survey ID and collection details. Counts are not independently authenticated. Export the complete research JSON.

## Real live research

Set your own credentials in a local shell (never commit or paste secrets into public logs):

```sh
export ANTHROPIC_API_KEY='YOUR_KEY'
export ANTHROPIC_MODEL='YOUR_ENABLED_MODEL_ID'
export TAVILY_API_KEY='YOUR_KEY'
python3 server.py
```

Choose **Live research**, write a new brief, and run. A live run uses one model proposal call and one search call per step, then a synthesis and evidence audit. It maintains a ranked frontier of suspended leads, with expected information gain, novelty, decision impact, challenge, parent evidence IDs, and redundancy. The direct-only baseline gets the original brief and previous queries but not evolving evidence during planning. Both get the same evidence synthesis and audit instructions. Both have identical search and model-call caps; actual input/output token usage differs and is reported. External calls can cost money; choose the budget deliberately. Live API calls were not executed in the build environment. Search excerpts are not full source texts; a model audit is not independent verification. No claim of general superior performance is made.

## Flashpoint integration

Official reference: https://docs.flashpoint.ai/api-reference and https://docs.flashpoint.ai/mcp-capabilities. The documented MCP tool `tool_survey` accepts a natural-language `brief`; survey randomization and quality checks are supported. The provider may request confirmation for publishing, recruiting, distribution or payment; Sideways never sends any follow-up confirmation. The app creates only an unpublished draft and retains the provider response for inspection. Calling the provider may use account credits.

**Option A — existing authenticated MCP client (recommended for event day):** connect according to https://docs.flashpoint.ai/ and copy the app's generated brief into your client. The app exports the documented `tools/call` envelope. Review the returned survey and ensure randomization, outcome coding, and audience match the preregistration.

**Option B — direct adapter (optional):** requires an authorized OAuth access token from your Flashpoint account and the official Python MCP SDK. An arbitrary API key may not be an OAuth token. Obtain authorized access through the provider's supported authentication flow, not by scraping browser sessions. This package does not automate OAuth enrollment or refresh.

```sh
python3 -m pip install -r requirements-live.txt
export FLASHPOINT_ACCESS_TOKEN='YOUR_AUTHORIZED_OAUTH_ACCESS_TOKEN'
python3 server.py
```

The **Create Flashpoint draft** button becomes available when the token and SDK are configured. Explicitly approve the draft call (which may consume credits). The server initializes an MCP session, invokes `tool_survey`, and returns the receipt. Alternatively export the plan and run:

```sh
python3 flashpoint.py sideways-experiment.json --approve-draft
```

The optional direct adapter is implemented against the documented streamable HTTP endpoint and SDK API but was not exercised with a real token or installed SDK here. Use the existing authenticated client as a fallback. Neither a receipt nor a generated survey establishes real market demand. Never report synthetic responses as observed human behavior.

## Evaluation and reproducibility

```sh
python3 benchmark.py
python3 -m unittest discover -s tests -v
```

The replay reads six sources per strategy. Adaptive explores three conceptual domains versus one for direct-only, while both find two sources of counterevidence. Adaptive discovers the authored fit-record hypothesis; baseline does not at that budget. `benchmark.json` includes a 1–10 budget sweep, selected paths, evidence, hypotheses and a clearly labeled invented outcome. This is a curated case, with authored links and idea rules, not a general benchmark. `TEST_RESULTS.txt` records actual unit and HTTP tests, JavaScript syntax validation, and limitations. Browser navigation was blocked by the environment's administrator policy. The optional external providers were not tested against production.

The A/B sample size uses the normal approximation for detecting the specified lift versus zero at two-sided alpha .05 and 80% power. A Newcombe-Wilson interval estimates the difference in independent binomial proportions. The default plan uses a 20% baseline and 10 percentage point minimum lift, with 294 participants per arm. The decision rule requires sample size, positive lower interval bound and estimated lift at least the prespecified threshold to advance. It does not establish causal purchase conversion, and an independent review of study design and provenance remains necessary.

## Architecture and limitations

- `engine.py`: bounded research scheduler, curiosity frontier, URL normalization, evidence IDs and live model audit. Replay graph edges and hypotheses are authored.
- `validation.py`: A/B plan, deterministic ID, sample calculation, result provenance and uncertainty-aware decision.
- `flashpoint.py`: fixed draft-only MCP adapter, explicit approval gate. No recruiting, publishing, payment or confirmation actions are implemented.
- `server.py`: localhost HTTP backend, in-memory experiment registry, JSON size and origin checks. Research history and plans are not persistent after process restart unless exported. No public authentication, quotas or multi-user data segregation: do not expose this server to the public Internet unchanged.
- `static/index.html`: no frontend dependencies; responsive research, evidence, creative and validation interface.
- `corpus.json`: linked curated source summaries including direct prior art, not a claim of independent verification of every source.
- `PITCH.md`, `SUBMISSION.md`: judge demo and submission checklist.

Exact December 1–3 event eligibility, rubric, sponsor rules and submission deadline/timezone were not independently verified. Nothing has been submitted or publicly deployed, and no actual human study has been conducted. Do not treat these files as a guaranteed winning submission or claim features that have not been tested live. If event rules restrict prebuilt code or third-party AI assistance, follow them.
