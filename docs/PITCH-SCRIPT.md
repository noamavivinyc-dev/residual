# Legwork: the 3-minute pitch

Slides: https://residual-research.vercel.app/ (arrow keys; N shows these notes). Demo: http://127.0.0.1:8877/ (run the server first). The QR code opens https://residual-research.vercel.app/scan, which opens the room survey.

## Slide 1: Cover (0:00 to 0:20)

“Legwork is an AI reporter that goes and asks. Scan this now. It’s three questions, under a minute, no names. By the end of these three minutes, your answers are part of the story.”

*Leave the QR code up while people scan. Advance after about 20 seconds.*

## Slide 2: How it works (0:20 to 0:45)

“Local news rarely has time to ask the people a story is about. Legwork reads every local story and picks the one where nobody asked the people it affects. Before it asks anyone, it writes down what it expects them to say and locks that guess. It tests its questions on simulated people, then asks real ones, and writes the story only from what real people said.”

*Switch to the demo window (http://127.0.0.1:8877/). Press F for full screen. It is a chat with Legwork: each message is already typed in the box at the bottom, and each step is one click on the send arrow.*

## Live demo (0:45 to 2:30)

**Send the assignment.** “This is Legwork. The assignment is typed in: cover Amherst, find the story nobody asked students about. This replays last night’s run, step by step. It read 18 local stories from 13 outlets and picked Hampshire College closing. None of the coverage quoted a single student.” *Click send.*

**Lock the guess.** “Before asking anyone, it writes down what it expects and locks it with a hash: about half of students would say the closure has little or no effect on them.” *Click send.*

**Test on simulated students.** “It tests its questions on ten simulated students, for a dollar sixty. It guessed 52 percent would shrug it off. Two in ten did. Off by forty points.” *Click send.*

**Call them back.** “So it calls the same ten back to ask why. Five of ten named harder scheduling.” *Click send.*

**Write the draft.** “Here’s the draft. It says up front that every answer so far is simulated.” *Click send. Let the headline type in.*

**Ask the room.** “Simulated people only test the questions. The story gets filed from real people, and that’s you. Scan now: three questions, no names.” *Click send. Give the room about 30 seconds; the timer under the code counts up.*

**File from the room’s answers.** “Now it reads what this room said and rewrites the story from it.” *Click the blue send arrow, then Yes, file it (one read, about $0.50). Press it once. Legwork’s work log shows each step as the server does it, usually 20 to 40 seconds; keep talking.*

**Filed.** “Filed from real answers in this room. Highlighted is what changed when real people answered, and the blue quotes are you, checked word for word.” *Read one real quote out loud, then switch back to the slides and go to slide 4.*

## Slide 4: Close (2:30 to 3:00)

“Eighteen local stories read, two rounds of questions, two dollars and seventy cents to report it. Every quote is checked word for word against the answer it came from. A reporter that goes and asks, on every story.”

*Leave this up for questions. The QR code still works.*

## Slide 3: Backup, only if the demo fails (in place of the demo)

“Before it asked anyone, it locked a guess: most students wouldn’t feel Hampshire closing. Ten simulated students said the opposite, seven in ten. Off by forty points. So it asked a follow-up, and the reason was scheduling. Simulated answers only test the questions. The story gets filed from real ones, which is you.”

*Skip this slide when the live demo works.*

## Likely questions

- **Aren’t the simulated students fake?** Yes, and they’re labeled that way everywhere. They only sharpen the questions, so real people answer three good ones. The filed story leads with real answers.
- **Isn’t the room a biased sample?** Yes. The story says so, and reports counts, not percentages of a population.
- **What stops it inventing quotes?** Code, not the prompt: a quote has to match a stored answer word for word, or it’s dropped.
- **What did it cost?** $2.70 to report the story, $2.00 to build and publish the room survey, and about $0.50 for each read of the room’s answers.
- **What’s next?** A beat that keeps going: each story ends with the next question it wants to ask, and a newsroom could run the same loop on its own reader list instead of a room.

## If something breaks

- Filing fails (for example, fewer than three people answered): the reason shows above the message box. Go to slide 3, then slide 4.
- The demo won’t load: present slides 1 to 4 in order, with slide 3 as the demo.
- Flashpoint is slow: keep talking. The work log shows each step as it happens, and the story rewrites itself when it’s done.
