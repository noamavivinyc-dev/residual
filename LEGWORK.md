# Legwork — run-of-show and pitch

**An AI reporter that goes and asks.** It reads the local news, picks a story whose coverage never heard from the students it affects, writes down what it expects them to say, asks them through Flashpoint, calls back about whatever surprised it, and writes the story. At the pitch, the room answers and it files the story again from what real people said.

Run: `PORT=8877 .venv/bin/python server.py`, open http://127.0.0.1:8877. Residual is still at `/residual`.

## What is real and what is simulated

| Part | What it is |
| --- | --- |
| News | Real, this month, cited and linked. Facts in the story come only from these. |
| Expectations | The model's own guesses, hashed (SHA-256) before anyone answers. |
| Waves 1 and 2 | Flashpoint **synthetic** panel: 10 fictional student personas, asked twice (same panel called back). Called "synthetic respondents" everywhere, never students. |
| Draft | Written from the synthetic pre-test, and says so in the first paragraphs. |
| Room round | **Real people**: a public Flashpoint link, anonymous, answered on phones in the room. Not a random sample of students, and the filed story says so. |
| Quotes | Must be word-for-word text from a stored answer, or they are dropped. The page shows how many were dropped. |
| Rehearsal | No Flashpoint calls; the model simulates answers. Bannered on every page. |

## Today (Thursday Dec 3)

1. **Real reporting run** (needs your OK; ceiling $5, about 6 paid calls, takes 10–40 min depending on the synthetic panel). Home → "Start an assignment".
2. **Read the draft.** If the story or questions are weak, run another (another ≤ $5; wallet headroom is about $15).
3. **Done: the room survey is live** (built and published for $2.00): https://flashpointopinions.com/004cd70d-8483-4657-aaff-4f3d8a9e8549. The QR codes on the slides and the demo open https://residual-research.vercel.app/scan, a phone page whose button opens the survey.
4. *Optional, your call:* post the public link in the hackathon Discord in the afternoon. People opt in by clicking; nobody is emailed. Early real answers mean a filed story exists before you walk in, which is the fallback if the live read is slow.
5. **At the pitch:** open http://127.0.0.1:8877/ (the demo is the front page) and follow the script. It is a chat with Legwork, laid out like Ezra AI: each message is already typed in the box at the bottom, and each step is one click on the send arrow (send the assignment, lock the guess, test on simulated students, call them back, write the draft, ask the room). Steps 1–5 replay last night’s run with its real times and costs, and each reply opens with Legwork’s work log. The last message, **File the story from this room’s answers** (blue send arrow), is live: one read, about $0.50, needs at least 3 answers, asks you to approve, then about 20–40 s to rewrite while the work log shows the progress. Press it once.

## Pitch, 3 minutes

The script is in [docs/PITCH-SCRIPT.md](docs/PITCH-SCRIPT.md) and at https://residual-research.vercel.app/script.
Slides 1, 2 and 4 bracket the live demo (http://127.0.0.1:8877/, or `/legwork/5999989b7f90`); slide 3 is the backup. The working pages moved: start or rehearse at `/assignments`, the full story and room controls at `/legwork/<id>/story`.
Public slides: https://residual-research.vercel.app/ (N shows the notes). The old research demo is at `/research`.

## Likely questions

- **Isn't a synthetic panel fake?** Yes, and it's labeled that way. It's used to sharpen the questions, so the real people only see three. The filed story leads with real answers.
- **Isn't the room a biased sample?** Yes. The story says so, and reports counts, not percentages of a population.
- **What stops invented quotes?** Code, not the prompt: a quote has to match a stored answer word for word, or it's dropped.
- **What did it cost?** Shown on the page: reporting and room spending, separately, against their caps.
- **What's next?** A continuous beat: it ends each story with the next question, and the same loop runs on a newsroom's own reader list (first-party email panels) instead of a room.

## Fallbacks

- Live read slow or failing: show the filed version from earlier Discord answers, or the draft plus the room screen counts.
- Flashpoint down entirely: the rehearsal assignment shows the whole loop, clearly bannered as simulated.
- An unknown paid outcome stops the run on purpose. Check it in Flashpoint, then press acknowledge.
