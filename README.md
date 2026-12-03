# Legwork

**An AI that goes and asks.** Choose two places on a world map, write a research question, create a real Flashpoint survey, share its QR code, and compare the completed responses by respondents' self-reported connection to each place.

- [Slides](https://residual-research.vercel.app/)
- [Public demo and live class survey](https://residual-research.vercel.app/demo)
- [Presenter script](https://residual-research.vercel.app/script)
- [Live Amherst–Belchertown survey](https://flashpointopinions.com/8b3ff66a-3aa1-4b2f-b127-b961bf92f59a)

## Run locally

Python 3.11+ and Node.js are used for the app and presentation builds.

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements-live-lock.txt
cp .env.example .env
PORT=8877 .venv/bin/python server.py
```

Configure your own Anthropic credentials and authorized Flashpoint wallet in the ignored `.env`. Open http://127.0.0.1:8877/#0. Paid launches and response reads require explicit approval. The wallet and per-study spending ceilings are enforced locally.

## What is real

The live two-place flow builds and publishes one shared questionnaire through Flashpoint MCP. People answer the city-connection question themselves; both/neither are kept outside the two-place comparison. The first Amherst–Belchertown survey is published and accepts voluntary responses. Selecting cities does not recruit residents. No paid human panel was purchased.

The separate **Play demo** flow uses labeled, prepared illustrative counts. Earlier reporting runs use Flashpoint synthetic respondents to demonstrate an answer-driven follow-up and article drafting. Those synthetic answers do not establish human opinion. The live map comparison and the earlier reporter are distinct workflows.

The Vercel site is a public presentation and read-only demo. New launches and paid reads run on the local Python backend, not from the static public site. Credentials, payment journals, and raw human responses stay out of the repository and public build.

## Code

- `atlas.py`: prompt-to-questionnaire, Flashpoint creation/publication, real response retrieval and city grouping.
- `static/assets/maps/`: interactive world map, city search, illustrative demo, and real survey interface.
- `legwork.py`: earlier source-driven reporting, synthetic follow-up, and article workflow.
- `server.py`: localhost HTTP API and durable SQLite workspaces.
- `wallet.py`: wallet authentication, bounded x402 payment authorizations, durable journal.
- `pitch/`: slides, speaker notes, and Vercel build scripts.

## Validation

```sh
.venv/bin/python -m unittest discover -s tests
node --check static/assets/maps/atlas-live.js
```

118 Python tests passed during the live-class build. Tests mock external paid services; the first live class survey was separately created and published on Flashpoint.

## Credits and rights

Built by Noam Avivi for the Flashpoint AI × Amherst hackathon. Code is publicly viewable and remains under the repository's existing proprietary license. Map geometry: Natural Earth, public domain. City data: GeoNames, CC BY 4.0. D3, TopoJSON, and font licenses are bundled alongside their assets.
