# Legwork demo as the product (design, approved Dec 3)

## Why

Noam's feedback on the stage demo: it does not read as a product demonstration. It narrates what the AI did, in ten
scenes, and the story Legwork produces is a footnote. The demo can be scripted, but it must read like Noam using the
product: everything pre-filled, and he clicks Send or Submit. Later: "make sure it looks awesome with great UI. It
doesn't have to look like my site, but make sure the product is gnarly."

## Goals

- One app screen. Left: the assignment and Legwork's work, step by step. Right: what that step produced, ending in the story.
- Every advance is a click on a product action with a plain verb: Send, Lock guess, Send survey, Send follow-up,
  Write draft, Ask the room, File from real answers.
- The story is the hero: it stays on screen from step 5 and visibly changes when real people answer.

## Anti-goals

- Pretending last night's run is happening live. Steps 1–5 replay the real run (sources, numbers, draft, costs), and each
  log line shows its real timestamp.
- Calling simulated respondents anything but simulated students.
- A chat thread: the story would scroll away.

## Approaches considered

1. **App screen, two panes (picked).** Left column of actions and log, right canvas showing each step's output, then the story.
2. Chat thread, like an AI assistant. Familiar, but the story scrolls away and each step is a wall of text.
3. Keep the stage and add an input at the start. Cheapest, but it is still a recap after the first click.

## The six clicks

1. **Send** the pre-filled assignment ("Amherst, Massachusetts. Find the local story nobody asked students about.").
   Canvas: 18 stories from 13 outlets stream in; three candidates; Hampshire closing is picked, with "who was never asked".
2. **Lock guess.** Canvas: the question and Legwork's expected answers, 52% "little or no effect", stamped with the SHA-256.
3. **Send survey** to 10 simulated students ($1.60). Canvas: ten answers arrive; guess vs heard bars; the 52% is struck
   through; "Off by 40 points".
4. **Send follow-up** to the same 10 ($1.10). Canvas: reasons; 5 of 10 name harder scheduling; one simulated quote.
5. **Write draft.** Canvas becomes the story sheet: headline types in, then dek, lede, body, checked quotes, and a
   banner saying it was drafted from simulated answers.
6. **Ask the room.** A QR panel slides over the sheet. **File from real answers** asks for approval (one paid read,
   about $0.50, 3+ answers), streams the server's live progress, then rewrites the sheet: changed text is highlighted,
   real people's quotes turn blue, and a "What changed" note appears.

Arrow keys step forward and back without paying; File is only ever the button. A view-only copy (hosted `/demo`)
stops at step 6 with the File button off.

## Look (Noam's call: free rein, "gnarly")

- Colors: desk `#0B1120` (deep ink navy app), ink `#E9EDF7`, muted `#8A93AD`, sheet `#F7F8FA` (the story's paper),
  people blue `#4D7CFF` (real people only), marker `#FFE14A` (what real people changed), proof red `#FF5B45`
  (the wrong guess, only there).
- Type: Geist for the app; Charter (Iowan Old Style, Georgia) for the story, because it is a newspaper story.
- Layout: top bar with assignment and budget meter; left column (about 440px) with the composer and the route,
  a vertical line through every step, since the product is legwork; right canvas fills the rest.
- Motion language is copy editing: a strike through the wrong guess, a highlighter sweep over what changed, a check on
  every verified quote. One orchestrated moment per click; nothing moves on its own otherwise.

## Builder notes

- Rewrite `static/stage.html|js|css` in place, so routes, the hosted copy and tests keep working.
- Keep from the old stage: `api`, the approve dialog, `fileStory` polling, `roomUrl`/`qrUrl`, `QR.svg`, `VIEW`, `latest()`.
- Update `docs/PITCH-SCRIPT.md` via `pitch/script.py`, slide notes, `LEGWORK.md`, and rebuild and redeploy the site.

## Change, later on Dec 3: the chat, in Ezra AI's frame

Noam: "for the demo use ui that looks like my ezra ai ui it works very well." That reverses the anti-goal above, so the
demo is now a chat. It uses Ezra AI's frame and tokens: a light 248px sidebar with the assignment and spend meters, a
centered 800px conversation, and a rounded composer with a dark send arrow.

- Each step is a message already typed into the composer. Send runs it. Chips under the message say what it costs and
  whether the answers are simulated.
- Each reply opens with Legwork's work log, a collapsible box like Ezra's model thinking. It shows the run's real
  timestamps. Then comes the prose answer and the step's card: the pick and sources, the locked guess, the simulated
  survey, the follow-up, the story as a document, and the QR code.
- The newest message you sent scrolls to the top, as in any chat. On the room step, the conversation scrolls until the
  whole QR card is visible.
- Filing stays live, and the send arrow turns blue for it. It still asks first, streams the server's log and then
  rewrites the story. The hosted `/demo` copy stops at the room step with send off.
