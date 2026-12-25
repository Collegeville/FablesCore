# Changelog

Every release is a version tag (`v0.1.0`) with a section here. Games record the version they carry in `fables-core/VERSION`. A breaking change, meaning one that needs a game to change its own code, is marked **Breaking** with the steps to follow.

## 0.20.3

- **A drifting mouse no longer lights up a choice** (VnVFables issue #20): 0.20.2 kept hover highlights off after **Next** only until the mouse moved 4 pixels, so a hand resting on a trackpad could still light the choice that happened to be drawn under it, and sometimes that was the answer. Now a choice lights up when the mouse goes to it, never when the choice comes to the mouse: highlights stay off until the mouse has clearly moved (24 pixels) and has left the choice it was resting on. Scrolling a choice under a resting mouse is treated the same way. Clicks, taps and the keyboard work as before.
- No game needs to change anything.

## 0.20.2

- **No choice lights up before you point at it** (VnVFables issue #18): after **Next**, the new part is drawn under a mouse that hasn't moved, and the choice that landed there took the hover highlight, so it could look as if the answer were already marked. Hover highlights, the core's and each game's own, now wait until the mouse really moves after a puzzle is drawn, and never show for touch. Clicks, taps and the keyboard work as before.
- No game needs to change anything.

## 0.20.1

- **My daily list works with the Young Learners games** (CatchFables issue #7): since 0.19.0 those games keep each child's records under `fables:<game>@<player>:records`, but the list only read `fables:<game>:records`, so a kids game never counted as played. Today kept sending the child back to a game they had finished, and its "Skip" line stayed up. `playedToday` and `nextInList` now take an optional `player` and read that child's records (or, with none given, the device's current child, `fables:kids:current`) as well as the plain ones. Grown-up games are unchanged. **The Games page's own copy of `playedToday` (collegeville.github.io) needs the same change.**
- **One clear read-aloud voice** (TeachFables issue #5): left to choose, a browser could read with a different voice from one visit to the next, and some blurred words ("make" heard as "made"). Read-aloud now picks one US English voice the same way every time: a high-quality one (Enhanced, Premium, Natural, Neural) first, then a well-known clear one (Samantha, Ava, Google US English, Aria, Jenny), then one on the device, and never a novelty voice (Bells, Zarvox and the like). With no US English voice, the browser's default reads as before. New: `speech.pickVoice(voices)`.
- No game needs to change anything.

## 0.20.0

- **Read-aloud pauses between sentences** (`fables-core/kids/speech.js`): the voice reads one sentence at a time with a short pause after each (450 ms), so a robot's line, the question and each answer no longer run together. Stopping, or starting another reading, ends the old one at once.
- **Read-aloud says math in words:** `3x + 7 = 67` is "3 x plus 7 equals 67"; the minus sign (−) is "minus" with spaces around it and "negative" attached to its number (`x = −4`); `×` is "times", `÷` "divided by", and brackets get short pauses (`5(x − 3)` is "5 times, x minus 3,"). Before, many voices skipped or mumbled the minus sign. New: `speech.spoken(text)` and `speech.pieces(text)`. See [docs/KIDS.md](docs/KIDS.md) section 2.
- No game needs to change anything.

## 0.19.0

- **Players for the Young Learners games** (`fables-core/kids/players.js`, see [docs/KIDS.md](docs/KIDS.md) section 4): a game that loads it opens on **Who's playing?**, with a big picture for each child and **+** to add one in three taps (picture, color, Early reader or Big kid; a grown-up may add a nickname). Each child's progress is kept apart (`fables:<game>@<player>:…`), and the list of children is shared by every Young Learners game (`fables:kids:players`). The chosen player lasts for the tab; tapping the badge in the corner switches, which reloads the game. Grown-up controls (change or remove a player, save or load everyone's progress) open after a two-second press, through `FablesKids.players.manage(container, { gameId, gameName })`. Progress kept before players existed moves to Player 1 (a fox) the first time, with nothing lost. Nothing is sent anywhere. New in the core: `createStore(…, { player })`, `store.player`, `store.forget(ids)` and `Fables.kids`; a whole-game save includes every player. Games that don't load `players.js` are unchanged. To use it, a kids game loads `fables-core/kids/players.js` before `kit.js` and makes its store with `FablesKids.players.store(GAME_ID)`.
- **Fables Lab** (see [docs/LAB.md](docs/LAB.md)): `lab: true` in a game's settings, with `nameIdeas` (three working names), makes it a Lab experiment. Its puzzle set is the same every day and plays in order, with no archive, streak or "fresh set tomorrow". A quiet strip at the top says it is a Lab experiment, the title shows the name ideas, and the results screen offers **Play again** and **Give feedback**. Give feedback (`fables-core/lab.js`) helps a grown-up write a short message (three quick answers, a favorite name, a comment, the results without any names) and Share or Copy it; nothing is sent anywhere. New: `Fables.lab` (`day`, `results`, `message`). `node tools/new-lab-game.js <Repo> "Name A" "Name B" "Name C"` starts a Lab game with tests, licenses, a hidden-from-search page and a Publish workflow that runs only on push or by hand.
- No game needs to change anything.

## 0.18.0

- **Stars for playing** (`effort: true` in a game's settings), for the Young Learners games, where children earn a star for every puzzle they play, right or wrong, and never see a score or a streak. Wrong tries say "Let’s look again." A finished puzzle says "You got it!" or "Here’s the right answer.", then "⭐ One star for playing." in a friendly gold, never red. The results screen opens with "Great playing!", an encouraging line (`messages.played` to use the game's own), and "You earned 3 stars today. You have 27 stars in all." (stars in all are the player's finished puzzles); each part shows ★ and "played". There is no streak line, and the share is the stars alone (`CatchFables #4 v1 · Thu Dec 17 · ⭐⭐⭐`). Stats shows Stars, Daily puzzles and Extra puzzles; how often answers were right sits under a closed **For grown-ups: right answers**. Help and the Archive talk about stars instead of streaks. New: the `star` share mark (⭐). A game without `effort` looks exactly as before, so no game needs to change.
- **Kids** (`fables-core/kids/`, for the Young Learners games, see [docs/KIDS.md](docs/KIDS.md)): the four robots (Pip, Bolt, Beep and Tinker) and their drawings in four moods, read-aloud with the browser's voice (waiting for the first tap, with a recorded-intro slot), and the shared tap-only screens: the welcome with **Who is playing?**, the level bar, the robot with its speech bubble, big answer buttons with a picture beside every word, and a checker that compares answers at the level played. Moved from CatchFables so TeachFables and FairFables use the same code. Games that don't load these files are unaffected.
- **My level set by the game:** when a game sets `myLevel` itself (CatchFables asks "Who is playing?" on its welcome screen), Unlimited now follows it the next time it opens, as it does for the Help picker; before, the change was seen only after a reload.

## 0.17.0

- **My Fables: save and move every game at once.** New `Fables.profile`: `exportAll(storage, catalog)` returns `{ format: 'fables-profile', v: 1, exportedAt, games: { <id>: exportData() }, list, family }`, with every game that has results or settings on the device, including games no longer in the catalog. `importAll(storage, data, { stores })` imports each game with its own `importData` (a game page may pass its own wrapped store, as DataFables' is), so the rules are unchanged: it adds what is missing, never turns a solved puzzle unsolved, keeps this device's settings, and refuses a game's file from a newer schema while still importing the rest. The daily list is restored only on a device without one, and known games merge. It also takes one game's `fables-progress` file, and refuses anything else with "That isn’t a saved Fables profile." `summary(data)` previews a file. `pack` and `unpack` turn a profile into URL-safe text and back (JSON, `deflate-raw`, base64url); `pack` returns null where the browser has no compression streams. `lastSaved` and `markSaved` keep `fables:profile:lastSaved`. The site's new My Fables page (`/games/me/`) is where players use all this.
- **Help:** under Your data, a line: "To save or move all your Fables at once, use My Fables," linking to `/games/me/`. The per-game buttons stay.
- **Results screens** show at most one quiet line under the buttons: "It’s been a while since you saved your Fables." (with results, and no save in 30 days, counted from the first result for a player who has never saved; **Not now** hides it for 30 days, `fables:profile:remindAfter`), or, from the third day with a daily result in any game, "Add Fables Today to your home screen." (**No thanks** hides it for good, `fables:today:install`; never shown inside the installed app). `profile.shouldRemind`, `dismissReminder`, `playedDays`, `shouldOfferInstall`, `dismissInstall` and `isStandalone` decide them, for the site too.
- **My level:** a game with levels shows **My level** under Help > Settings ("No preference" by default, named by `levelLabels`). It is kept as `myLevel` in the game's settings, so it travels with saved progress. With a level set, Unlimited opens in Pick at that level (until the player chooses a mode), and after the daily puzzle the results screen offers **One more at your level**: an unsolved Unlimited puzzle at that level, hidden when there is none. Daily puzzles, streaks, sharing and the weekly climb don't change. New: `Fables.myLevelOf`, `unlimitedStart` and `oneMoreAtLevel`.
- The daily list's address is now My Fables, `/games/me/#my-list`; the old `/games/#my-list` forwards there.
- No game needs to change anything. **Release after the site's My Fables page is live**, so the new links lead somewhere.

## 0.16.0

- **New in the Fables family:** when a game joins the family, the next results screen in any Fables game says so once: "New in the Fables family", then the game’s name (a link) and its one-line summary, under the moral; more than three new games are summed up as "And 2 more games on the Games page". The list is the Games page's new `games/catalog.json`, read once per visit from the same site, and only when the page is served over http(s). The first time, every game in it becomes known, so nobody is shown the whole family; a game also becomes known once it is played, which clears its New tag on the Games page. What a player knows is kept in the browser under `fables:family`; nothing is sent anywhere. New: `Fables.newGames`, `markKnown` and `FAMILY_KEY`; `newGames: false` in a game's settings turns it off. No game needs to change anything. The Games page also gained a feed of new games for feed readers (RSS), `collegeville.github.io/games/feed.xml`.

## 0.15.0

- **My daily list** (issue #49): a player chooses some of the Fables, in their own order, on the Games page, then keeps one tab on `collegeville.github.io/games/today/`, which opens the first game on the list not yet played today. After today's puzzle, a game on the list offers **Next: <game>** (the next one not yet played today) where it showed "Play more Fables?"; the last one says "That's your list for today." with **Back to my list**, which returns to the start page, and that page starts the list again the next day. Until today's puzzle is done, a line at the top of a listed game's Today screen says "Your daily list: game 2 of 4." and offers **Skip to <game>** (or **Skip, back to my list** on the last game); a skipped game counts as done for that day only, so a game with no puzzle that day never holds up the list. A game not on the list, an archive puzzle and Unlimited show the results screen as before. The list is kept in the browser under `fables:list`, which every game can read because they are all served from collegeville.github.io; nothing is sent anywhere. New: `Fables.dailyList`, `playedToday`, `nextInList`, `skipInList` and `LIST_KEY`, and `store.backing`. No game needs to change anything; the Games page side is in collegeville.github.io.

## 0.14.0

- **Learn more:** a puzzle, or one part of a day, may carry `learnMore`: one link `{ text, url }` or a list of them. After the moral, on the puzzle and on the results screen, the core shows "Learn more:" and the links, each opening in a new tab, so an explanation can point to further reading (ScaleFables issue #30: parallel prefix sums). Links must be https with text; `validateBank` reports any that are not. `Fables.learnMoreLinks(puzzle)` returns the links the core will show. A game without `learnMore` looks exactly as before, so no game needs to change.

## 0.13.1

- **A bass you can hear:** in a chord, the bass note was as soft as each note above it, and below G3 the piano voice was mostly a fundamental that phone and laptop speakers cannot play, so the bass of a grand-staff progression could vanish (ChordFables issue #1). Now every note below G3 is louder and brighter, with stronger upper partials the ear rebuilds the pitch from, and under three or more notes the lowest sounds a little louder (`timeline` marks it `bass: true`). Notes at G3 and above sound as before, so EarFables and ClapFables need no change.

## 0.13.0

- **Chords and the grand staff** (for ChordFables; see [docs/MUSIC.md](docs/MUSIC.md)): a chord is an event with `pitches`, and a piece may have a second `bass` staff. The engraver draws stacked noteheads with one stem, seconds set beside the stem, accidentals in columns so they never collide, the bass clef, and the grand staff joined by a brace. It can label each chord underneath (`annotations`). Playback sounds every note of a chord together, each softer, so a chord is no louder than a note. `harmonicForm` and `choiceChecks({ harmony: true })` judge choices by what a listener hears of harmony: the bass note and the pitch classes above it, so a chord revoiced with octave doublings counts as the same. `pickTheScore` takes `labels` (chord names, shown only after the puzzle is done) and `unit` ("Show each chord as it plays"). Melodies and rhythms draw, sound and compare exactly as before: EarFables and ClapFables need no change.
- **Small link previews:** the example's `index.html` drops `og:image`, so a shared link shows the game's small icon beside its name, as before, rather than a large 512 px picture. The family check now flags a game page that still has `og:image`. Each game removes its four `og:image` lines; nothing in `fables-core/` changes.

## 0.12.1

- **Calendar reminder:** semicolons in the event's text are now escaped (`\;`), as the calendar standard requires. Before, a game whose name or tagline contained a semicolon could make some calendar apps cut the description short. No game needs to change anything.

## 0.12.0

- **The problem-report link, for every puzzle:** under every finished puzzle and on the results screen, a quiet line: "Spotted a problem with this puzzle? Tell us. Reporting uses a free GitHub account." It opens a new issue in the game's own repo, titled from `feedbackUrl`, with the game and its version and the puzzle's permanent ID, number and version filled in (unless the game's template sets its own body). A repeat reports the original puzzle; a multi-part day reports the part.
- **Required settings:** a game without `id`, `name`, `url` or `feedbackUrl` refuses to start and says which are missing, rather than quietly differing from the family (`Fables.missingSettings`). **Breaking** for a game without `feedbackUrl`: add `feedbackUrl: 'https://github.com/Collegeville/<Game>/issues/new?title=Puzzle%20{id}%20({serial})'` to its `game` settings before taking this update.

## 0.11.1

- **Practice it with Unlimited made on demand:** when the Archive has no unplayed puzzle of the weakest kind, a game whose Unlimited is made on demand (DataFables, EarFables, ClapFables) opens the first unplayed Unlimited puzzle of that kind.

## 0.11.0

Everything here came from DataFables, decided with Mike on 2026-11-30 so every Fables game has it.

- **Difficulty log in every game:** an opt-in switch under Help keeps, on the device only, each finished puzzle's difficulty, kind, level and tries (plus a game's own `logDetails`), to download and share for tuning difficulty, or clear. Moved from DataFables into the core.
- **Skills in every game's Stats:** solve rate by kind of puzzle (`concept`, or a game's `conceptOf`), what is reliable and what needs work, and **Practice it** for the weakest kind: an unplayed past puzzle from the Archive, or Unlimited's Pick mode set to that concept. Records now note their concept; older ones get it from the bank. Shown once results cover two kinds. Moved from DataFables into the core.
- **Run or Pick in every game's Unlimited:** a choice at the top of Unlimited between Run (the level rises with solves in a row, through the game's levels in order) and Pick (choose a level or concept, or a random mix). Pick stays the default, and Run for a game with `unlimitedLevels: 'run'` (DataFables); the player's choice is remembered. Stats shows current and best run everywhere.
- **A first-visit card in every game:** the first time a player opens Today, a card shows the game's "How to play" help, with **Got it**. A game can still supply its own cards (`intro`), as DataFables does, or turn them off with `intro: false`.
- **The Archive is on for every game:** the Archive tab (past days as practice, never touching the streak) is now on by default, for the last 60 days. `game.archive: false` turns it off; `{ days }` changes how far back it goes.
- **Make it a habit:** Help offers "Add a daily 8:00 AM reminder to your calendar", a small calendar file with a daily event that links to the game (`Fables.reminderIcs`). Shown when the game sets `url`. Moved from DataFables into the core.
- **Your data:** Help gets a section to download a player's results (`<game>-progress-<date>.json`) and import them on another phone or browser. Importing adds what is missing, never replaces a solved puzzle with an unsolved one, brings puzzles in progress across, and keeps the device's own settings. The core's store gains `exportData()` and `importData(data)`; a store adapter can supply its own (DataFables does, so its older export files still import). Moved from DataFables into the core.

## 0.10.0

- **A bank can say when its ramp starts:** `rampFrom` on a bank (a Monday) means earlier days are checked without the weekly-ramp rules, in the browser and by `build-site.js`. For a game that added the ramp after launch, so its whole history can live in one bank (DataFables).
- **The author's name:** `game.author` sets the name in the footer's copyright notice, so a Fables game built by someone else can carry its own notice. It defaults to Michael A. Heroux, so existing games are unchanged.

## 0.9.0

- **Music** (`fables-core/music/`, for EarFables and ClapFables, see [docs/MUSIC.md](docs/MUSIC.md)): a music data model with a canonical audible form (two pieces sound the same exactly when it matches, so a tie and a longer note count as one sound), standard-notation and beaming rules, seeded random numbers and a generate-and-check harness with the shared pick-the-score checks, a small SVG engraver (treble and one-line percussion staves), a Web Audio engine with a lookahead scheduler and the iPhone silent-switch workaround, and the pick-the-score cards with a listen counter, keyboard play, and every choice playable after the answer. Games that don't load these files are unaffected.
- **Unlimited made on demand:** `unlimitedGenerator` ({ levels, levelOf, idOf, serialOf, make }) gives an endless Unlimited track from a seeded generator. U-n is always the same puzzle.
- **Named levels:** `game.levelLabels` names levels in the Unlimited picker and the kicker ("Sunday capstone" rather than "Level 7"). The concept picker is left out when a game has no concepts.
- **A note in the share:** `shareNote(puzzle, { track, set })` adds a short note after the score in the shared text and picture (the music games use it for listens: `🎧 2`).

## 0.8.0

- **The Collegeville mark:** every game's header now shows the Collegeville mark, small, at the far right, linking to the Games page (`game.gamesUrl` if set). It is built into the core, so a game needs no file or code change. The game's own icon and name still lead.

## 0.7.2

- **The link goes last again:** reverts 0.7.1. With the link at the end, Messages shows the game's colored link preview, which players prefer, even though it arrives as its own bubble.

## 0.7.1

- **One message per paste:** a shared result now puts its link right under the header line, never first or last. Messages on iPhone and Mac splits a link at the start or end of a message into a bubble of its own, so a pasted result, or several pasted together, arrived as more than one message.

## 0.7.0

- **Game versions** (issue #13): `fables-core/build-site.js` stamps each publish with the game version, the date of the change being published and which change of that day it is (2026.11.26.2), in the published bank and in `version.json`. It changes only when the repository does. A game passes it as `game.version`; the header shows it with the FablesCore version, and every shared result and share picture carries it. An open page that finds a newer one names it ("Version 2026.11.26.3 is ready.") as it reloads or offers Refresh. **Each game's publish workflow needs the full history:** `fetch-depth: 0` on `actions/checkout`.
- **Puzzle versions:** a puzzle's `puzzleVersion` starts at 1 and goes up when what players see or are graded on changes; moving it to another date or number is not a change. `Fables.versionPuzzles(bank, previous)` sets them when a bank is built. The version is in the puzzle's line (`#4 v1 · …`), the results screen and every share. A puzzle revised since a player started it starts fresh, with a note; a finished result stays in their stats. Store adapters should save and return the `v` field of a puzzle's state.

## 0.6.0

- **About tab:** `game.about` (HTML) adds an About tab after Help, for the game's purpose, its motivation relative to AI, and the big ideas players learn. The core adds a closing line on the Fables family, linking to the Games page. On phones the tabs tighten so six (with Archive) fit on one line.

## 0.5.0

- **Results screen:** the end of a game opens its own screen: congratulations when everything was solved, encouragement when it wasn't, and something in between ("Nice work, 2 of 3 solved") for a multi-part day with some parts solved. It holds the score, streak, explanation, moral and share box, a link back to the puzzle, and a **Play more Fables?** link to the Games page. It opens after a single puzzle, after the last part of a multi-part day, and after every Unlimited or Archive puzzle; earlier parts still show their result below the board. The browser's Back button returns to the puzzle.
- **The finished puzzle** now shows its verdict, explanation and moral with a **See your results** button; the share box and streak moved to the results screen.
- **A puzzle every day:** when a game's daily puzzles have all been played, they play again in passes, each in its own fixed order, with everyone on the same puzzle each day, the weekly climb kept, and no puzzle back soon after it was played. A repeat keeps its number, starts fresh under its own ID (`ux-d-0005@2`) and counts toward the streak. New puzzles play after unplayed ones and before repeats. See "Playing the collection again" in the README. Games with a `provider` are not affected.
- **Open pages stay current:** a page left open looks for a new day or a new release when it is shown again and every five minutes. It reloads by itself if the player is idle, and otherwise offers a **Refresh** button. `game.updates: false` turns this off.
- **`fables-core/build-site.js`:** the site builder the games each had a copy of. It publishes the repeats that are due and writes `version.json`. **Each game's `tools/build-site.js` should now call it** (see "Keeping future puzzles private"); a game that does not will run out of daily puzzles as before, and will notice new days but not new releases.
- **`game.messages`** and **`game.gamesUrl`** (optional) replace the messages and the Games page address. `resultNote` is called for both screens and gets `screen: 'results'` or `'puzzle'`: a note that points at the board ("marked above") should not say so on the results screen.
- **Fix:** a one-try puzzle that is missed says "Not solved." rather than "All one try used."
- **Fix:** a repeated Unlimited puzzle is reset with an empty state rather than `null`, which a store adapter might not accept.

## 0.4.1

- **Fix:** in Unlimited, **Next puzzle** after a missed puzzle served the same puzzle again, already finished, so the button seemed to do nothing (UDXFables issue #1). Unlimited now prefers puzzles not played yet, then brings back missed ones, and repeats solved ones only after that.
- **Fix:** a finished Unlimited puzzle that comes around again (a missed one, or a repeat) starts fresh, so it can be played instead of showing its old result.

## 0.4.0

- **A weekly ramp that starts on a date:** `weeklyRamp: { from: 'YYYY-MM-DD' }` (a Monday). Days from then on follow the ramp rules and show "Monday · level 1 of 6" and "Sunday capstone"; earlier days are checked and labeled without it. Help says when the ramp starts. `validateBank(bank, { ramp })` takes the same date. For DataFables, whose ramp starts after days already published.
- **Fix:** serial numbers are checked to increase with the date for every game, not only games with a ramp.

## 0.3.1

- **Fix:** Daily stats (played, solved, the guess chart) count only puzzles played on their own day. Archive practice no longer inflates them, matching the streak and DataFables' long-standing rule.
- **Fix:** the practice banner's "Back to today" link is readable with every game color (it fell just short of the contrast minimum with DataFables' teal), and it no longer carries the archive day's part or puzzle link.

## 0.3.0

Toward moving DataFables onto the core (see DataFables' docs/MIGRATION.md).

- **Multi-part days:** a daily puzzle can have `parts`, played in order with a, b, c steps, each unlocking when the one before is done. Shared once at the end with a row per part; counts toward the streak when every part is finished on the day.
- **A guess limit per puzzle:** `maxAttempts` on a puzzle or part overrides the game's.
- **Store adapter:** a game can pass its own `store`, so existing saved data stays where it is. `tagRecord()` adds fields to every record.
- **Fix:** an absent optional piece of the result panel no longer shows as the word "false".
- **Provider:** a game can load puzzles on demand (one file per day) instead of passing a whole bank; each loaded puzzle is checked.
- **Archive tab** (`archive`), played as practice outside the streak.
- **Run-based Unlimited levels** (`unlimitedLevels: 'run'`), with current and best run on Stats; an unfinished Unlimited puzzle resumes.
- **`weeklyRamp: false`** for games without the ramp yet.
- **Hooks:** `intro`, `stats`, `help`, `resultNote`, plus `Fables.el` for building their elements.
- **Fix:** changing the Unlimited filter starts a matching puzzle instead of resuming the old one.

## 0.2.0

- Streaks now count a day when its daily puzzle is finished, solved or not, matching DataFables. A daily puzzle played on a later day (from a shared link) does not fill in a past day; records carry `onTime` for this.
- A **Save picture** button in the share box draws a 1200 × 630 result card (game, puzzle number, date, score, the colored squares, streak) from the same spoiler-free pieces as the text. On phones it opens the share sheet with the picture; elsewhere it downloads a PNG.
- `Fables.shareParts` and `Fables.drawShareCard` are available to games.
- The example game has a new icon (dots, one out of line), leaving rising bars for ScaleFables.

## 0.1.0

First version.

- Page shell: header with the game's icon and name, Today, Unlimited, Stats and Help tabs, and the standard footer. Light and dark themes, phone and desktop layouts.
- Feedback: one call announces every outcome. Success is instant and unmistakable (green panel, check mark, short animation, "Solved in two tries."); a miss is calm and says how many tries are used and left. Never color alone, a screen-reader live region, reduced-motion respected, optional chime (off by default).
- Sharing: a spoiler-free emoji grid with a header line (game, puzzle number, date, tries, streak) and a link that opens the same puzzle by ID. Copy button with a visible confirmation, and the phone's share sheet where available.
- Weekly schedule: Monday to Saturday climb from level 1 to 6, Sunday is the capstone. `planWeek` lays out a week when a bank is built.
- Puzzle identity: every puzzle has a permanent ID and a serial number per track (daily #12, unlimited U-7), checked when the bank loads.
- Unlimited mode: its own numbers and stats, filters by concept and level or a random mix, prefers unsolved puzzles, never touches the streak.
- Difficulty: a weighted structural score and a hook for later correction with player data.
- Progress: streaks, stats and in-progress games in local storage, namespaced per game, with schema migrations.
- Icons: `tools/make-icon.js` draws the family-style icon in every size a game needs.
- Example game, tests, and the release and update Actions.
