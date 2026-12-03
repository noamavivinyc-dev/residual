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
3. **By 4 pm: build and publish the room survey** (each step asks for approval; about $1–1.50 total). The QR code appears on the assignment page and at `/legwork/<id>/room`.
4. *Optional, your call:* post the public link in the hackathon Discord in the afternoon. People opt in by clicking; nobody is emailed. Early real answers mean a filed story exists before you walk in, which is the fallback if the live read is slow.
5. **At the pitch:** open the room screen first so people scan while you talk. Near the end, on the assignment page, press **File with real answers** (one read, about $0.50, then about 20–40 s to rewrite).

## Pitch, 3 minutes

**0:00 — Hook (room screen up).** "Every local story is about people who never got asked. Legwork is an AI reporter that goes and asks them. Scan this now: three questions, forty seconds. You're the last round of reporting on a story it's been working since last night."

**0:20 — It found the story.** Switch to the assignment page. "It read [N] local news items this week and picked [story]: [why, one line from the page]. Nobody had asked students." Point at "Other stories it considered".

**0:45 — It wrote down a guess.** "Before asking anyone, it wrote down what it expected: [expected summary]. Hashed, timestamped. That's the reporter's bias, on the record."

**1:05 — It asked, and it was wrong.** Scroll to the chart. "It asked ten synthetic students through Flashpoint. The biggest miss: [finding]. So it did what a reporter does: it called them back and asked why, with options built from their own answers."

**1:35 — The draft is honest about what it is.** "This draft is a pre-test on fictional personas, and it says so in the second paragraph. Every quote is checked word for word against a stored answer."

**1:55 — You file the story.** Press **File with real answers**. While it rewrites: "Synthetic respondents are the cheap pre-interview. Real people are the story. You just answered." Show the filed version, **What changed when real people answered**, and a real quote.

**2:35 — Close.** "Christian asked for AI that decides it needs to learn something, goes and finds the people, and does something with it. This is that, on a beat: it ends with the next question it wants to ask. For a paper like the Eagle, it's a reporter that does the asking on every story, for about $0.50 a call."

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
