# Residual — handoff for the next agent

> **Proprietary.** Copyright (c) 2026 Noam Avivi. All rights reserved. See [../LICENSE](../LICENSE).

Written Wednesday Dec 2, 2026, about 4 pm ET, by the previous agent. Everything below is current as of commit `045a120` on branch `residual`. Read this whole file before acting.

## Paste this into the next agent

> You're continuing my solo entry for the Flashpoint AI × Amherst hackathon. Pitches and live judging are Thursday Dec 3, 5–6 pm ET, in person. The project is **Residual**, in `~/Developer/Sideways` on git branch `residual`. Read `docs/HANDOFF.md` first, then `RESIDUAL.md` and `docs/RESIDUAL-METHODS.md`.
>
> Rules:
> - No Flashpoint spending, publishing, outreach, emails or submissions without my explicit OK for that specific step.
> - `.env` holds the wallet private key: never print it, commit it or send it anywhere.
> - The code is proprietary: it lives only in the private GitHub repo noamavivinyc-dev/residual. Never make it public or push it anywhere else.
> - UI must look neutral and big-company: white, zinc grays, Geist, black buttons. No cream, orange or serif "Claude look".
> - Be direct, and say plainly what's real and what's simulated.

---

## 1. The event

- **What:** Flashpoint AI × Amherst hackathon, Dec 1–3, 2026. Theme: market-research agents for creative applications using Flashpoint's API (MCP).
- **Pitch:** Thursday Dec 3, 5–6 pm ET, in person; location via the event Discord. Three minutes; showing a working product is explicitly allowed. The exact submission cutoff and format were never confirmed: check Discord, or ask Prakhar Agrawal (organizer, logistics).
- **Prizes:** advertised $4,000 total (flyer: $1,750 / $1,250 / $500). There's a special prize for projects that help **The Berkshire Eagle** grow subscribers (research on subscribers vs. non-subscribers).
- **People:**
  - Christian Desrosiers: Flashpoint co-founder (Amherst '10), technical contact, christian@flashpoint.ai.
  - Steve Mugford: Flashpoint co-founder (Amherst '89, former Capital One chief strategy officer).
  - Scott Miles: Flashpoint team.
  - Prakhar Agrawal: organizer.
- **Older event notes:** `~/Documents/ChatGPT/Hackathon/` (`HACKATHON_CONTEXT_PROMPT*.md`).
- **Kickoff recording:** Granola meeting `not_0ffhsw3trwv82i`, Dec 1. What Christian said:
  - Flashpoint is an "API to the real world." AI is a brain in a jar; Flashpoint lets an agent decide on its own that it needs to learn something, create the instrument (a survey), get real people's answers, and use them.
  - He wants systems that start from an objective, research, interpret, and refine in later waves, running continuously. One-shot "make a survey" projects are not the point.
  - His examples:
    - an autonomous newspaper (an Amherst student paper researched by AI through real interviews);
    - a community-preference engine that runs in waves;
    - a civic tool where "the government comes to you" instead of hearing only the loud few;
    - a restaurant agent that combines computer vision with surveys;
    - the Berkshire Eagle subscriber tool.
  - **He said paid panel companies (Prolific, Dynata) are not helpful for the hackathon: slow and costly.** He recommended **first-party panels**: give the MCP email addresses and Flashpoint sends the survey, free and fast. Synthetic respondents also exist. Talking to real people is what he finds most interesting.
  - Use the MCP headlessly, not the web app.
  - x402 micropayments: each MCP action costs money. Wallets started with $15 USDC; email him for more.
  - He *encouraged* public GitHub repos and posting on X. That is **not a requirement**; we deliberately keep the code private.

## 2. What Residual is

**"Ask people only what AI can't predict."**

1. An agent reads current local news and designs questions aimed at AI blind spots.
2. It forecasts every answer three ways: as a forecaster, as a synthetic panel, and with the options reversed.
3. It seals the forecasts with SHA-256 before anyone answers. Files go in `sealed/` and are verified on view.
4. It asks real people through Flashpoint only where its forecasts look weakest (uncertain, or inconsistent across the three versions). It adds controls where it should be right, and random audit questions (seeded by the seal hash) to test its own judgement.
5. It measures the gap with honest statistics, learns lessons, re-forecasts held-out questions, re-seals, and asks again.
6. It publishes only what AI couldn't have predicted, as a concept section for the Berkshire Eagle.
7. The **room study** does the same thing live on the audience at the closing ceremony.

**Pitch thesis:** Christian's platform lets AI decide it needs to learn something. Residual goes one step further: it knows *what it doesn't know*, and spends its own wallet only there.

## 3. Code map (`~/Developer/Sideways`)

| Path | What |
| --- | --- |
| `server.py` | Python stdlib HTTP server. Residual routes are in `residual_get` / `residual_post`; also `wallet_headroom`, `study_card`, `power_for`. Strict CSP: no inline scripts or styles (setting `el.style` from JS is fine). Static files are served with `Cache-Control: no-store`. |
| `residual/pipeline.py` | Study lifecycle: create, design, predict, seal, allocate, waves (`wave_plan`, `seal_plan`, `replan`, `ensure_wave`), rehearse, import, measure, learn, edition, public view. `ROOM_POPULATION`, `DEMOGRAPHICS`, `AUDIT_K = 4`. |
| `residual/stats.py` | Pure statistics (see §6). |
| `residual/fieldwork.py` | Paid Flashpoint steps: draft, qa, quote, confirm, pay, publish, read. Each requires `approve: true` from the UI. `payment_request()` reads only a structured x402 envelope. |
| `wallet.py` | Wallet auth (EIP-191), x402 policy, journal `data/wallet-payments.jsonl`. `approved_payment(usdc, pay_to)` is bound to one thread, the exact amount and the payee, and is single use. The per-call max is $0.60. The cumulative cap is `FLASHPOINT_MAX_USDC` in `.env`. |
| `static/residual.{html,css,js}` | Studio. Home: hero, sealed-forecast card, how-it-works, why, studies, new-study drawer. Study page tabs: Overview, Questions, Fieldwork, Results, Learning, Edition, Notebook. |
| `static/eagle.*` | Concept newspaper page `/eagle/<id>` ("not published or endorsed by the Eagle"). |
| `static/room.*` | Full-screen room reveal `/room/<id>`: ←/→/space to step, R to refresh answers. Shows the betting meter and AI vs. the room. |
| `static/charts.js` | SVG charts: dumbbell, distBar, scatter, stamp (unused), meter, errorPair. |
| `tests/` | `test_residual.py` plus the older suites. **86 tests, all passing.** |
| `RESIDUAL.md` | Runbook. |
| `docs/RESIDUAL-METHODS.md` | Methods, power, threats to validity, cross-field methods, references. |
| `LICENSE` | Proprietary, all rights reserved; organizers and judges may view and run the code to evaluate it until Jan 31, 2027. Geist fonts are under the SIL Open Font License. |
| `/missing-edition` | Older project ("The Missing Edition"). Kept, not the entry. |

**Run it:**
```bash
cd ~/Developer/Sideways && PORT=8877 .venv/bin/python server.py
```
Then open http://127.0.0.1:8877.

**Tests:**
```bash
.venv/bin/python -m unittest discover -s tests
```

**Git:** branch `residual`, pushed to the private repo https://github.com/noamavivinyc-dev/residual (default branch `residual`; `codex/competition-ready` is there too). `.env`, `data/` and `.venv/` are gitignored and never pushed. `.claude/` is untracked on purpose.

**Finding it:** `~/Documents/Work/Residual` is a shortcut to `~/Developer/Sideways`. The real folder stays out of iCloud-synced Documents so the wallet key in `.env` never uploads.

## 4. Studies in `data/workspace.sqlite3`

| ID | What | State |
| --- | --- | --- |
| **`77bb5483915f`** | **Thursday room study.** 6 questions, sealed Dec 2, 3:35 pm ET. Wave 1 planned: 10 screens, about 2.5 min. | Sealed `baseline` and `plan_w1`. **Not yet built in Flashpoint. No answers.** This is the live demo. |
| `77b395a8ae31` | Main study: Massachusetts adults, 28 questions, 10 to buy, 6 held out, 2 controls. | Sealed. Wave 1 survey drafted in Flashpoint (survey `1c28dabc-23d2-4ec1-a72a-b55510ec24ea`) and QA-verified (15 screens, 0 blockers). Prolific quote: 50 Massachusetts adults for $116.62 ($95 panel + $19 ReDem + $2.62 Research Defender); 1,691 eligible. **Not paid, by decision.** It was *not* revised with audits and demographics (the "Revise wave 1" button exists but was never clicked). |
| `rehearsal01` | Copy of the main study filled with **simulated** answers to exercise the whole loop. | Wave 1, learn, wave 2, edition all done. Labeled "rehearsal" everywhere. This is the null test. |
| `1b5eda3b1669` | Old 3-question room study with 24 simulated answers. | Rehearsal; useful for practicing the reveal. Could be archived for a cleaner demo list. |
| `a7d64d48147f` | First attempt at the new room study. | **Archived**: ambiguous control and a hedge as a key answer. Hidden from the list, kept on record. |

**Room study questions and sealed AI forecasts (`77bb5483915f`):**

| ID | Question | AI predicts | AI's guess at what people think others say |
| --- | --- | --- | --- |
| M01 | I would trust a local journalist's account of a town meeting more than an AI summary of the same event. | 43% agree | 51% |
| M02 | I would rather ask a friend for a restaurant recommendation in Amherst than check what an AI suggests. | 39% agree | 48% |
| M03 | It bothers me when AI-generated art gets credit that a human artist deserved. | 47% agree | 53% |
| M04 | I would pay a few dollars a month for a news source that covered the Pioneer Valley in real depth. | 48% agree | 49% |
| M05 | When you need to settle a factual dispute right now, which do you reach for first? (headline answer: AI chatbot) | 63% AI chatbot | — |
| M06 (control) | Did you use an AI chatbot at least once in the past seven days? | 98% yes | — |

- **Belief questions:** each is followed by "Out of 100 people in this room, how many do you think agree with that statement?"
- **M02 is the likely headline:** the AI thinks this crowd prefers AI over friends.
- **M04 is the Eagle-prize hook.**

## 5. Money and wallet

- **Wallet public address:** `0x234E5B6D54e8387751Fc5e3D3d3C7aC2c9f09189` (Base, USDC). Private key is in `.env`; never print it.
- **Local cap:** `FLASHPOINT_MAX_USDC=23.2`, with $7.70 reserved and **$15.50 of headroom**.
- **The journal reserves conservatively:** reserved amounts are authorizations, not settled charges.
- **Spending to date:**
  - about $6.20 of earlier development (Missing Edition);
  - $1.50 on Dec 2 for the main study's draft, quote and QA, at $0.50 each.
- **Top-up:** on Dec 2 the user emailed Christian asking for about $15. He replied "Sent! And cool project!" The top-up was not verified on-chain: checking would mean sending the address to an outside service, so either ask the user or let the next paid call show it.
- **Observed prices:** tool_survey $0.50 per call; panel $0.50–0.60. Each paid call goes through `fieldwork.paid()`, which logs `s['spend']` and `fieldwork.log`.
- **Prolific through Flashpoint:** the default payment path is a Stripe checkout link. The x402 envelope path is untested. **Decision: no Prolific for the hackathon**, per Christian's advice. Keep the real quote as one "this scales to a whole state" line in the pitch.

## 6. Statistics (all in `residual/stats.py`, all tested)

- **Primary, wave-level:**
  - Joint chi-square test of all sealed key-answer forecasts against the answers (`joint_test`).
  - AI error with sampling noise removed: unbiased squared error (`error_summary`). Raw gaps overstate error. With 40 people, a perfect AI still looks about 6 points off.
- **Single questions:** exact binomial test plus Benjamini–Hochberg at q = 0.10. "Confidently wrong" means significant, a gap of 10 points or more, and the three forecast versions within 6 points of each other.
- **Power:** `mde_pp`, `pooled_mde_pp`, `power_table`. The UI shows detectable gaps for a sample size before anyone pays.
  - 40 people: single question about 22 pts; all 16 questions together about 8.7 pts.
  - Room of about 30, 6 questions: weak per question; the joint test and the betting meter carry it.
- **Testing by betting** (`betting_wealth`, `wave_betting`): "$1 bet against the sealed AI is now $X." At $20, the AI is wrong at 95% confidence. It is valid under continuous monitoring (Ville's inequality); in simulation, the false-alarm rate was 2.75% with a check after every one of 60 answers. Shown live in the room reveal.
- **Empirical-Bayes shrinkage** (`shrink_gaps`, Efron 2011): `gap_shrunk_pp` and the typical miss τ.
- **Self-knowledge** (`uncertainty_check`, after Kadavath et al. 2022): does the agent's uncertainty score predict its error? Spearman correlation with a permutation p-value.
- **Crowd vs. AI** (`crowd_vs_ai`): the room's own guesses of the room against the sealed AI. Shown in the room finale.
- **Pre-specified "Not sure" check** (`not_sure_check`; Pew 2026 found people choose "not sure" about four times as often as AI).
- **Learning:** paired squared-error gain plus a sign test (exploratory with 6 held-out questions).
- **Audits:** `audit_pick(seed = baseline sha256)`.
- **Analysis plans** are sealed per wave (`plan_wN`).
- **Null test passes on rehearsal data:** joint p = 0.28, betting $0.42, zero misses, noise-corrected error 3.7 vs. raw 5.8.

## 7. Research basis

Full list with links in `docs/RESIDUAL-METHODS.md`. Key items:
- **Pew Research Center, Sept 30 2026:** AI respondents off by about 12 points on average across about 300 questions; less diverse; rarely say "not sure."
- **Prediction-powered inference:** Angelopoulos et al., *Science* 2023.
- **Active statistical inference:** Zrnic & Candès, ICML 2024.
- **Mixed subjects design:** Broska et al. 2025.
- **Closest prior work:** Ye & Yoganarasimhan 2026, arXiv 2604.17267, "Rectification difficulty and optimal sample allocation in LLM-augmented surveys" (square-root allocation; difficulty stable across waves). **Cite it in the pitch.**
- **Testing by betting:** Shafer 2021; Ramdas et al. 2023; Waudby-Smith & Ramdas 2024.
- **Social-circle questions:** Galesic et al. 2018. Planned for an email round, not used in the room.
- **Pluralistic ignorance:** Bursztyn et al., AER 2020.
- **Surprisingly popular:** Prelec et al., *Nature* 2017.
- **LLM survey answer-order bias:** Dominguez-Olmedo et al., NeurIPS 2024.
- **Synthetic-sample perils:** Bisbee et al. 2024.
- **AI bots passing attention checks:** Westwood, PNAS 2025.
- **Blind analysis:** Klein & Roodman 2005.
- **Why people subscribe to local news:** Media Insight Project, *Paths to Subscription* (about 60% cite local news access; feeling connected to community).

## 8. What to do next, in order

1. **Build, check and publish the room survey in Flashpoint.** Needs the user's OK, about $2. Study page `/s/77bb5483915f`, Fieldwork tab: Build → Check → Publish (Publish may need "Confirm publish"). The result is a public flashpointopinions.com link that people answer on their phones. Do it well before 5 pm Thursday.
2. **QR code for the room link.** No QR library is installed. Ask before installing anything (for example `segno`), or use a hand-written encoder. Show the QR before or at the start of the slot so answers arrive in time.
3. **Rehearse the reveal** on `/room/1b5eda3b1669` (simulated data). Live: `/room/77bb5483915f`; press R to pull fresh answers. "Read" calls Flashpoint at $0.50 each; each needs approval in the studio, Fieldwork → Read.
4. **Optional real round before Thursday:** a first-party email panel of about 20–25 people who agreed to a 3-minute survey (for example Amherst students), about $5.
   - **Not built yet.** It needs a `panel` step in `fieldwork.py`: create a first-party panel from emails, then send the survey.
   - It needs a new study whose population matches the invitees. Consider social-circle wording for the guess-of-others item.
   - Only add emails of people who agreed.
5. **Pitch, 3 minutes:**
   1. Hook: AI respondents miss real people by about 12 points (Pew).
   2. Residual asks people only what AI can't predict.
   3. Live room reveal: sealed hours earlier, the AI vs. the room, the betting meter.
   4. One chart: where the agent chose to ask (Overview scatter).
   5. The Eagle page as subscriber-growth vision: a section only locals can make, readers as sources.
   6. Close: Flashpoint lets AI decide it needs to learn; Residual knows what it doesn't know and pays only for that.
   - Mention prior art (Ye & Yoganarasimhan) and the real Prolific quote as the scale path.
6. **Optional IP:** if the user wants patent protection on the method, a US provisional must be filed *before* the public pitch to keep most non-US rights. Software-method patents are hard to get. Talk to a patent attorney. This is the user's call.
7. Commit after each change; push to the private origin only when the user asks.

## 9. Gotchas

- **Restart the server after Python changes.** Static files need only a hard reload. A browser navigation that changes only the `#tab` hash does not reload the page.
- **Preview config:** the preview server is defined in a `launch.json` in the Claude scratch workspace (runs `cd ~/Developer/Sideways && PORT=8877 exec .venv/bin/python server.py`). There's also `~/Developer/Sideways/.claude/launch.json`.
- **Shell safety check:** a Bash safety check blocks heredocs containing `$` template strings. Write edit scripts to a file and run them instead.
- **Prompt output format:** model output may give a choice question's headline as a label; `validate_questions` now maps it to the code.
- **Room-study rules:** questions must fit everyone in the room (students, staff, judges), with an unambiguous control and no hedge as a key answer.
- **Editing a sealed study:** only before anyone answers. Reset the predictions, allocation and seals, then re-run `prepare`, and note it in the event log.
- **CSP:** no inline `style=` attributes in markup. Set styles through `element.style` in JS.
- **Old Missing Edition app:** may still be running on port 8765. Leave it alone.

## 10. User preferences

- Wants a CEO-level, out-of-the-box entry, not the obvious build.
- Direct, plain language.
- **Visual style:** neutral enterprise (white, zinc, Geist, black buttons, one restrained blue for real people). No warm cream or orange or serif italics.
- Doesn't want to ask organizers for much money. Keep emails to Christian short and warm.
- Protective of IP: code private, proprietary license.
- Paid Flashpoint steps need explicit approval each time.
