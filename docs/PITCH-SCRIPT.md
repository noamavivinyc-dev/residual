# Legwork: the 3-minute pitch

Slides: https://residual-research.vercel.app/ (arrow keys; N shows these notes). Stage: http://127.0.0.1:8877/legwork/5999989b7f90/stage (run the server first). The QR code opens https://residual-research.vercel.app/scan, which opens the room survey.

## Slide 1: Cover (0:00 to 0:20)

“Legwork is an AI reporter that goes and asks. Scan this now. It’s three questions, under a minute, no names. By the end of these three minutes, your answers are part of the story.”

*Leave the QR code up while people scan. Advance after about 20 seconds.*

## Slide 2: How it works (0:20 to 0:45)

“Local news rarely has time to ask the people a story is about. Legwork reads every local story and picks the one where nobody asked the people it affects. Before it asks anyone, it writes down what it expects them to say and locks that guess. It tests its questions on simulated people, then asks real ones, and writes the story only from what real people said.”

*Switch to the stage window. Press F for full screen, then 4 to jump to Reads.*

## Live demo on the stage (0:45 to 2:30)

**Reads.** “Last night it read 18 local stories from 13 outlets.” *Right arrow.*

**Picks.** “It picked Hampshire College closing. None of the coverage quoted a single student.” *Right arrow.*

**Guesses.** “Before asking anyone, it locked a guess: about half of students would say the closure has little or no effect on them.” *Right arrow.*

**Asks.** “It tested its questions on ten simulated students. Seven of ten said they would feel it. Its guess was off by forty points.” *Right arrow.*

**Digs in.** “So it called the same ten back. Five of ten named harder scheduling.” *Right arrow to Last call. The 30-second countdown starts on its own.*

**Last call.** “Your turn. Thirty seconds. Simulated people only test the questions. The story gets filed from real people, and that’s you.” *When the clock hits zero, click File the story and approve the read (about $0.50). Press it once. Filing runs in the background, so keep going.*

**Drafts.** “This is the draft from the test run. It says up front that those answers were simulated.” *Right arrow once the chip at the bottom says Filed.*

**Files.** “Filed from real answers in this room. Here’s what changed once real people answered.” *Read one real quote out loud, then switch back to the slides and go to slide 4.*

## Slide 4: Close (2:30 to 3:00)

“Eighteen local stories read, two rounds of questions, two dollars and seventy cents to report it. Every quote is checked word for word against the answer it came from. A reporter that goes and asks, on every story.”

*Leave this up for questions. The QR code still works.*

## Slide 3: Backup, only if the stage fails (in place of the demo)

“Before it asked anyone, it locked a guess: most students wouldn’t feel Hampshire closing. Ten simulated students said the opposite, seven in ten. Off by forty points. So it asked a follow-up, and the reason was scheduling. Simulated answers only test the questions. The story gets filed from real ones, which is you.”

*Skip this slide when the live demo works.*

## Likely questions

- **Aren’t the simulated students fake?** Yes, and they’re labeled that way everywhere. They only sharpen the questions, so real people answer three good ones. The filed story leads with real answers.
- **Isn’t the room a biased sample?** Yes. The story says so, and reports counts, not percentages of a population.
- **What stops it inventing quotes?** Code, not the prompt: a quote has to match a stored answer word for word, or it’s dropped.
- **What did it cost?** $2.70 to report the story, $2.00 to build and publish the room survey, and about $0.50 for each read of the room’s answers.
- **What’s next?** A beat that keeps going: each story ends with the next question it wants to ask, and a newsroom could run the same loop on its own reader list instead of a room.

## If something breaks

- Filing fails because fewer than three people answered: go to slide 3, then slide 4.
- The stage won’t load: present slides 1 to 4 in order, with slide 3 as the demo.
- Flashpoint is slow: keep talking over the Drafts scene. The chip at the bottom turns to Filed on its own.
