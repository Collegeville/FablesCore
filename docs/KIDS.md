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

The voice is chosen the same way every visit (`speech.pickVoice(voices)`): a high-quality US English voice (Enhanced, Premium, Natural, Neural) first, then a well-known clear one, then one on the device, never a novelty voice; with no US English voice, the browser's default.

The voice reads a sentence at a time, with a short pause (`speech.PAUSE_MS`, 450 ms) after each, so a screen's lines don't run together. Math is said in words (`speech.spoken(text)`): `3x + 7 = 67` is "3 x plus 7 equals 67", the minus sign (−) is "minus" with spaces around it (`x − 8`) and "negative" attached to its number (`x = −4`), `×` is "times", `÷` "divided by", and brackets after a number or `×` get short pauses (`5(x − 3)` is "5 times, x minus 3,"). Games can write their questions with the real symbols.

## 3. The screens (`kit.js`, `kids.css`)

`FablesKids.kit({ store, intro, introAudio, grownUps })` returns the screens, bound to the game's store (`Fables.createStore(id)`, passed to `Fables.start` as `store` too):

- `welcome(area, onPick)`: the robots, the intro with a speaker button, **Who is playing?** with **Early reader** and **Big kid** (saved as the core's `myLevel`, 1 or 2), and a **For grown-ups** link.
- `levelOf(puzzle, answers)`: the level a puzzle is played at, or null before the child has chosen (show the welcome then).
- `screen(area, { puzzle, play, level, say, ask, speak, board, answers, hint, redraw })`: the level bar (switch level before answering; **Reading aloud: on/off**, on by default for Early reader), the robot in its mood with a speech bubble and speaker button, and the board with the game's own pictures, the question, the answers and, after a wrong try, the hint. It reads the question aloud by itself once per puzzle when that's on.
- `answers(play, level, choices, right, layout)`: big buttons, each `{ v, label, icon }` or `{ v, label, content, picture: true }`, submitted as `{ lvl, v }`; after the puzzle, the right one is ringed in green and tried ones are faded. Layouts: `two`, `three`, `pictures`, `list`.
- `resultNote(puzzle, textOf)`: the explanation at the level played.
- `FablesKids.checkAgainst((puzzle, d) => rightValue)`: a `check` for `Fables.start` that compares the answer (lists too) at the level played.

Puzzles carry both levels' data as `early` and `big` (a daily puzzle, so siblings can play the same one) or one of them (an Unlimited puzzle, with `level` 1 or 2). Use the core's `effort: true`, `maxAttempts: 2`, `weeklyRamp: false` and `newGames: false` with these games.

## 4. Players (`players.js`)

Families share tablets, so each child has their own place on a device, picked by tapping a picture. No typing, no accounts. Load `kids/players.js` after `fables.js` and before `kit.js`, and make the game's store with it:

```js
const store = FablesKids.players.store('catchfables'); // this tab's player's store
const kit = FablesKids.kit({ store, intro, grownUps: 'grown-ups.html' });
```

- **"Who's playing?"** With `players.js` loaded, `kit.welcome` shows one big round button per player (their picture on their color, with an optional nickname under it) and a last button, **Add a player**. Adding takes three taps: a picture (16 originals), a color (8), a level (Early reader or Big kid). A grown-up may type a nickname, off to the side. A picture can't be used twice on one device, and there can be up to 8 players.
- **Playing.** The player's picture sits small at the start of the level bar; tapping it goes back to "Who's playing?". The choice lasts for the browser tab (reloading keeps it); a page opened fresh asks again, so the next child doesn't land in a sibling's game.
- **One list, every game.** The games are all served from collegeville.github.io, so they share one storage. A player added in CatchFables is in TeachFables and FairFables with the same picture, color and level. Stars, finished puzzles and puzzles in progress stay per game and per player. Switching level on the level bar changes that player's level in every game.
- **Grown-up controls:** `FablesKids.players.manage(element, { gameId, gameName })` on the game's For grown-ups page (and Help) changes a player's picture, color, level or nickname, removes a player ("This removes their stars on this device"), and saves or loads every player's progress for the game at once. They open after pressing and holding a button for two seconds: a speed bump to keep young players out, not a lock, and the page says so.
- **Storage** (in `fables.js`, as `Fables.kids`, so it needs no document and My Fables sees it): the list is `fables:kids:players` (`[{ id, picture, color, level, nickname?, added }]`, `level` 1 or 2), the last player is `fables:kids:current`, and `fables:kids:schema` numbers the format. `Fables.createStore(game, storage, [], { player })` keeps a player's data under `fables:<game>@<player>:<name>`; without `player`, a store is exactly as before, so the grown-up games are untouched.
- **Migration, with nothing lost.** `players.store` first calls `Fables.kids.migrate`: a game's single-player data moves under Player 1 (the Fox, on teal, at the level from that game's `myLevel`), or under the first player if another game already made the list. Records merge, so nothing finished is lost, whichever game loads first.
- **Saving.** A Young Learners game's save (its Help, the grown-up controls, and My Fables) holds the player list and every player's progress. Loading matches a player to the one on this device with the same picture, or adds them; loading twice adds nothing.
- **Private browsing or blocked storage:** the game works for the visit, and "Who's playing?" says progress won't be kept.

Screenshots of "Who's playing?" with 1, 3 and 8 players, phone and laptop, light and dark, are in `docs/screenshots/`. Tests: `test/players.test.js`.
