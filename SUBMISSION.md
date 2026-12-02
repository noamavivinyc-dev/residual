# Sideways / The Missing Edition

## Short description

An autonomous editorial studio that asks before it publishes. Starting from a newspaper’s audience objective, it researches overlooked needs, proposes competing products, runs a Flashpoint study, chooses a follow-up from the disagreement, asks again and produces a revised concept edition with the response records behind each section.

## The application

The Berkshire Eagle challenge concerns subscriber growth among people it may not currently reach. The Missing Edition explores a concrete precursor: what recurring editorial service could earn those readers’ attention? Its creative output is a newspaper-shaped product prototype. It preserves a minority need as a standing section.

## Complete implementation

- Standalone app using Flashpoint’s MCP, wallet authentication and capped x402 authorizations.
- Bounded live research, source-linked concepts and persistent mission checkpoints.
- Two actual unpublished surveys, an eight-person synthetic panel reused across both and 16 stored responses.
- Answer-driven follow-ups ranked with a disclosed heuristic; yes/no actions saved before wave two.
- A strict-majority rule that returns inconclusive for 4 yes / 3 no / 1 unsure.
- A revised concept edition, minority coverage, per-section evidence inspection, raw export and portable HTML.
- A clearly labeled offline recorded replay, plus the original research studio at `/studio`.

## Executed result

Five fictional readers chose the weekend guide, two chose civic explainers and one chose the newcomer guide. The edition combines the leading concept with practical resources and an accountability corner. The follow-up left access-versus-relevance unresolved. No human validation, subscriber growth, causal effect or Berkshire Eagle affiliation is claimed.

See `docs/MISSING-EDITION.md` for actual IDs, receipts, recovery notes, cost and limits. `PITCH.md` contains the three-minute presentation.

## Run and delivery

Run `python3 server.py`, then open `http://127.0.0.1:8765`. A clean checkout opens the recorded mission without credentials or packages. Optional live dependencies are pinned in `requirements-live-lock.txt`.

Prepared locally; not publicly deployed or submitted. The supplied kickoff explicitly permits synthetic respondents and describes a Berkshire Eagle prize. Full eligibility rules, judging weights, prebuilt-code policy and the exact cutoff have not been verified. Earlier studio code was reused and extended. UI/font provenance is documented in `docs/UI-PROVENANCE.md`.
