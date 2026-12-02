# Residual — runbook

> **Proprietary.** Copyright (c) 2026 Noam Avivi. All rights reserved. Hackathon organizers and judges may view and run this solely to evaluate it; any other use needs a written license. See [LICENSE](LICENSE).

**Ask people only what AI can't predict.** The agent forecasts how a population will answer, seals the forecasts (SHA-256, saved in `sealed/`), spends its wallet on real people only where it expects to be wrong, learns, asks again, and publishes only what AI couldn't have predicted.

## Run it

```sh
cd ~/Developer/Sideways
PORT=8877 .venv/bin/python server.py
```

Open http://127.0.0.1:8877. (An older copy of the app may still be running on 8765.)

| Page | What it is |
| --- | --- |
| `/` | Start a main study or a room study; list of studies |
| `/s/<id>` | The study: forecasts, seal, fieldwork, residual map, ledger, learning, edition |
| `/eagle/<id>` | "The Residual" — concept newspaper section for The Berkshire Eagle (not affiliated) |
| `/room/<id>` | Full-screen closing-ceremony reveal (→ / space to advance, R to refresh answers) |

## The real study

Study `77b395a8ae31` is designed, forecast and **sealed** (28 questions, 10 to buy, 6 held out, 2 controls). Nothing has been asked of anyone yet. `rehearsal01` is a copy filled with simulated answers to test the loop; it is labeled everywhere.

Wave 1, in the study page (each step asks for approval; Flashpoint charges per call from the wallet):

1. **Build the survey** → **Check it** (Flashpoint QA).
2. **Get a Prolific quote** (choose the number of people). Nothing is charged for the sample.
3. **Accept the quote** → returns a payment request with an exact amount.
4. **Pay from the wallet** — only the exact quoted amount, approved on screen. Raise `FLASHPOINT_MAX_USDC` in `.env` first if the total would exceed it (hard maximum 250).
5. **Read the answers** (repeat until enough are in).

Then **Learn from wave 1** (re-forecasts the held-out questions and seals them), plan and field wave 2 the same way, then **Write the edition**.

If any Flashpoint step misbehaves, export responses from app.flashpoint.ai as CSV and use **Import real responses** (column names = question labels, e.g. `R03`, `R03_EST`).

## The room (Thursday)

Create the room study Thursday morning (`/` → Room study). It seals its prediction of the room hours ahead. Build → Check → Publish the link; show the link (QR) before your slot; **Read** answers; present `/room/<id>`.

## Methods

See [docs/RESIDUAL-METHODS.md](docs/RESIDUAL-METHODS.md) for the sealed analysis plan, power by sample size, threats to validity and references. Before paying for wave 1, use **Revise wave 1** in Fieldwork: it adds four random audit questions (seeded by the seal hash) and age, gender and education, then seals the analysis plan. The survey must then be rebuilt and checked in Flashpoint.

## What is real and what is not

- Forecasts, seals, news reading, learning and editions are real model output.
- Rehearsal answers are simulated from the AI's own forecast and labeled on every page. With rehearsal data the AI is right by construction, so the residual map correctly shows no misses — a built-in null test.
- The primary result is wave-level: a joint chi-square test across all asked questions and the AI's average error with sampling noise removed. A single question counts as an AI miss only if an exact binomial test survives Benjamini–Hochberg false-discovery control (q = 0.10).
- The edition's numbers and charts come from the data; the model writes number-free headlines from code-written findings, and any headline claiming a miss the test doesn't support is dropped.

## Tests

```sh
.venv/bin/python -m unittest discover -s tests
```
