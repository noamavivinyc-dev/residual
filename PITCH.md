# The Missing Edition — three-minute demo

**A newsroom that asks before it publishes.**

Open the saved mission before presenting. This is a recorded real API run with explicitly synthetic readers. Pitches are described in the supplied event materials as December 3, 5–6 p.m. Eastern; the exact submission cutoff and full rubric remain unconfirmed.

## Script

**0:00–0:25 — The problem.** “A newspaper can write more stories and still miss the people who aren’t reading. I built The Missing Edition: an editorial studio that asks what those people need, decides what to ask next, and lets the answers change the product.” Show the objective and six stages.

**0:25–0:50 — Three bets.** “I gave it one objective: help the Berkshire Eagle earn a place in younger non-subscribers’ lives without abandoning existing readers. It researched the problem and proposed a newcomer guide, a weekend guide and a civic explainer.” Show the concepts and source drawer. “These are hypotheses, not proven demand.”

**0:50–1:20 — Flashpoint is the learning infrastructure.** “The app uses Flashpoint’s MCP directly. It created an unpublished survey and ran eight fictional readers through Flashpoint’s synthetic panel service. Five chose the weekend guide. But two chose civic coverage and one chose practical newcomer information.” Show the 1 / 5 / 2 counts. “I am working solo. These are synthetic respondents, not real residents.”

**1:20–1:55 — The next question isn’t scripted.** Show the question and alternatives. “From those answers it generated competing follow-ups and ranked them using an inspectable uncertainty-and-impact heuristic. Before the second survey, it committed different actions: if access is the main barrier, prioritize free access; if relevance is the barrier, prioritize content differentiation. Then it reused the same Flashpoint panel for a different instrument.”

**1:55–2:15 — An honest split.** Show 4 yes / 3 no / 1 unsure. “That is inconclusive under its fixed strict-majority rule. It keeps that strategic choice open.”

**2:15–2:45 — The creative result.** Choose **See the revised edition**. “Here is Eagle Out: a fast weekend guide, a free resource, a practical starter feature and an accountability corner for the readers who might disappear in the average.” Expand **Why this exists** under accountability. “Every section links to stored response records. This is a concept edition of story pitches; it doesn’t invent reported events.”

**2:45–3:00 — Close.** “The next useful edition starts with the question you haven’t asked yet. The Missing Edition makes that learning loop executable, inspectable and visible in the work it produces.”

## Questions

**What actually ran?** Native web research, two actual Flashpoint surveys, a reusable eight-person synthetic panel, 16 response records, an answer-driven follow-up and a linked concept edition. The mission journal reserved 3.2 USDC conservatively; model usage is separate. Development required fixes and checkpoint recovery. Do not claim this recorded run needed zero intervention.

**Why not just ask Flashpoint?** The app carries an editorial objective across studies, chooses the next uncertainty from disagreement, commits branches before the follow-up, preserves dissent in the creative output and maintains the chain from survey to edition.

**What does synthetic evidence prove?** Execution and adaptation to provider-returned data. It does not prove subscriber growth or what residents want. The mixed-age, uncalibrated panel is illustrative. A real-reader pilot should ask neutral questions about respondents’ own behavior rather than the broad third-person question in this run.

**What is novel?** The product interaction: disagreement changes both the next study and the shape of the edition, with a visible minority section and per-section explanation. Do not claim a first-ever autonomous newspaper or measured superiority.

**What is next?** A newsroom pilot with real readers and a measured read/share/subscribe funnel. That is future validation.

## Fallback

A clean checkout opens the recorded mission with `python3 server.py`. `docs/examples/missing-edition.html` is portable offline HTML. The original studio at `/studio` is secondary material; keep this pitch focused on the editorial loop.
