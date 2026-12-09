# Kids: the shared pieces for the Young Learners games

`fables-core/kids/` holds what CatchFables, TeachFables and FairFables share: the four robots, their drawings, read-aloud, and the big, tap-only screens. Each file is a plain script like `fables.js`: in the browser it adds to `window.FablesKids`; under Node (tests, bank builders) it is a CommonJS module. A game that doesn't load these files is unaffected.

```html
<link rel="stylesheet" href="fables-core/kids/kids.css">
<script src="fables-core/kids/robots.js" defer></script>   <!-- the four robots: names, colors, order -->
<script src="fables-core/kids/robot.js" defer></script>    <!-- drawing a robot in a mood -->
<script src="fables-core/kids/speech.js" defer></script>   <!-- read-aloud with the browser's voice -->
<script src="fables-core/kids/kit.js" defer></script>      <!-- the shared screens -->
```

## 1. The robots (`robots.js`, `robot.js`)

- `ROBOTS`: Pip, Bolt, Beep and Tinker, each `{ name, head, body, ears, dot, mark }`. Names, colors and order live here only, so a change (the family is voting on a favorite name) reaches every game with the next core update. Puzzles store a robot's place in this list, and their text says `{R}` where the name goes.
- `robotSvg(robot, mood, label)`: one robot as an SVG string, in the mood `happy`, `think`, `oops` or `proud`. With `label` it is an image with that name; without, it is decorative.
- `named(text, robot)`: `{R}` becomes the robot's name.

## 2. Read-aloud (`speech.js`)

`speech.say(text)` speaks with the browser's own voice (`speechSynthesis`); `sayIfAllowed(text)` speaks only once the child has tapped something this visit, since browsers block sound before that; `playOrSay(src, text)` plays a recording if the file exists (a game's `audio/intro.m4a`) and otherwise speaks; `stop()`; `can` is false where there is no voice. Nothing is recorded or sent anywhere, and no game uses a microphone.

## 3. The screens (`kit.js`, `kids.css`)

`FablesKids.kit({ store, intro, introAudio, grownUps })` returns the screens, bound to the game's store (`Fables.createStore(id)`, passed to `Fables.start` as `store` too):

- `welcome(area, onPick)`: the robots, the intro with a speaker button, **Who is playing?** with **Early reader** and **Big kid** (saved as the core's `myLevel`, 1 or 2), and a **For grown-ups** link.
- `levelOf(puzzle, answers)`: the level a puzzle is played at, or null before the child has chosen (show the welcome then).
- `screen(area, { puzzle, play, level, say, ask, speak, board, answers, hint, redraw })`: the level bar (switch level before answering; **Reading aloud: on/off**, on by default for Early reader), the robot in its mood with a speech bubble and speaker button, and the board with the game's own pictures, the question, the answers and, after a wrong try, the hint. It reads the question aloud by itself once per puzzle when that's on.
- `answers(play, level, choices, right, layout)`: big buttons, each `{ v, label, icon }` or `{ v, label, content, picture: true }`, submitted as `{ lvl, v }`; after the puzzle, the right one is ringed in green and tried ones are faded. Layouts: `two`, `three`, `pictures`, `list`.
- `resultNote(puzzle, textOf)`: the explanation at the level played.
- `FablesKids.checkAgainst((puzzle, d) => rightValue)`: a `check` for `Fables.start` that compares the answer (lists too) at the level played.

Puzzles carry both levels' data as `early` and `big` (a daily puzzle, so siblings can play the same one) or one of them (an Unlimited puzzle, with `level` 1 or 2). Use the core's `effort: true`, `maxAttempts: 2`, `weeklyRamp: false` and `newGames: false` with these games.
