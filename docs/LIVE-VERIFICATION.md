# New editorial proof

The completed Flashpoint synthetic two-wave mission is documented in `MISSING-EDITION.md` and `examples/editorial-mission.json`. It supersedes the earlier local rehearsal as the primary hackathon demonstration. The older public fashion study and its human-response status below remain separate.

---

# Live integration evidence

Verified 2026-12-01T21:43:24-05:00. Public API documentation and actual account responses were used; credentials are excluded from this record.

## Research

- Anthropic authentication and selected model verified by model listing.
- Anthropic native web search returned provider citations, URLs and excerpts using the supplied event key.
- Actual adaptive run: **4 searches, 10 model calls, 16 cited sources across 16 web domains**; 55,626 input tokens, 11,567 output tokens; 275.86 seconds.
- The adaptive run produced three hypotheses and one counterevidence entry. Its audit explicitly identified analogy-only and weak support; these are hypotheses, not established effects.
- Same-budget direct-only run completed: **4 searches, 10 model calls, 16 excerpts across 12 web domains**; 52,607 input tokens, 11,356 output tokens; 258.87 seconds. The adaptive run explored more source domains in this single case and used more tokens; no blind quality/novelty score or general superiority is established.
- Saved local discovery: `74b56da6d4d74510bf1084dfddc39717`. Portable artifact: `examples/live-research.json`.

## Flashpoint

- Wallet address was derived from the supplied private key and checked against the configured public address.
- Namespaced EIP-191 wallet challenge/token flow succeeded. MCP initialization and `tool_survey` schema discovery succeeded.
- Actual instrument: `a050308a-ea14-4415-bbde-2ca1f5e32963`.
- Actual provider conversation: `01a23497-b9a0-7231-b6e2-86268d748e4f`.
- Provider publication status: **active**. Respondent page opened in Chrome and displayed its eligibility question.
- Public link: [a050308a-ea14-4415-bbde-2ca1f5e32963](https://flashpointopinions.com/a050308a-ea14-4415-bbde-2ca1f5e32963).
- No invitations, sample purchases, respondent recruitment or generated respondent answers were performed.
- Local cumulative authorization ceiling: 3 USDC. Reservations so far: 3 USDC. These are authorization reservations, not independently reconciled chain settlements.

## Instrument defect caught and repaired

The first provider build claimed quota-driven random assignment and dismissed unreachable paths. Its actual stored definitions assigned everyone to B. A second request retrieved the document, walked paths and exposed that error. The provider reports replacing the assignment with a session-stable `RANDOM(2)`, verifying both paths and running QA with zero errors/blockers. The publish-readiness report was clean. A completed server background job also exercised the live response-review path and persisted the zero-response waiting state. Full provider evidence is in `examples/instrument-qa.json`.

This is provider-reported QA and a verified respondent landing page, not an independent observation of completed random assignments. No agent-created answer is presented as human feedback.

## Human evidence and limits

The published study tests the garment-fit-record concept from the authored case. A separate live research run is saved; do not claim that the published concept was autonomously discovered by that run. The live review returned **0 completed responses and 1 in-progress session**. The agent stopped without analysis or follow-up creation. Human results and an actual response-driven second wave remain pending voluntary participants. The software supports that loop, but mocks and imported simulation cannot establish that it has occurred.

The powered design targets 294 respondents per arm. Any small hackathon sample is exploratory. Public deployment of the local app, competition submission and a demo recording have not been completed. The exact submission cutoff/rubric remain unconfirmed.

## Current checks

- 51 Python tests, including localhost request boundaries, background fieldwork persistence, response provenance, current-wave identity, provider parsing and pre-signing payment limits.
- 5 JavaScript decision-brief tests; browser JavaScript syntax checks pass.
- Installed dependencies pass `pip check`.
- Desktop browser: saved live results, actual study IDs, publication status, response link, connection checks and response-review preview verified. Public respondent eligibility page opens.
- A requested viewport override did not change the measured browser viewport; the new phone layout was not independently verified in this run. The earlier build's phone checks are recorded separately.

## Solo rehearsal executed

The owner is working alone. The app generated 12 explicitly fictional local-model answers (six assigned to each concept), analyzed them with synthetic provenance, and prepared follow-up questions about the credibility of measurement verification. It then created a separate real Flashpoint **unpublished** rehearsal draft: `a179cbb9-6d2a-4e22-a3ec-35866a83af0b`, conversation `01a234a9-c1ae-74f2-ae95-27bd35a82437`. The provider reports zero draft QA blockers/errors. Actual survey content is retained in `examples/solo-synthetic-rehearsal.json`.

No synthetic answers were inserted into the live public survey. Its observed human-completion count remains zero. The UI visibly separates the synthetic exercise and unpublished follow-up from actual fieldwork. This demonstrates the rehearsal feedback path, not human validation or a completed human second wave.

The final browser check verified the synthetic label, saved questions, distinct draft ID and unchanged zero human count. The download-event automation timed out, but the actual generated Downloads JSON was found and its draft ID and synthetic provenance matched the saved rehearsal. The portable JSON is also included directly in the package. Final cumulative wallet authorizations: **3 USDC**, reaching the chosen local ceiling. No additional wallet spending is permitted by this configuration.
