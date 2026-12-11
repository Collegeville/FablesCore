# Fables Lab: trying out new game ideas

Fables Lab is where a new game idea gets its first try: a small first version with a handful of puzzles, a link sent to a few invited testers, and a conversation about whether it's worth doing more. It is an open door, not a hidden room: the Lab page (collegeville.github.io/lab/) is linked quietly from the Games page, and anyone who finds it may play. Testers send feedback themselves, by text, email or whatever they normally use; the site never collects or sends anything.

## What a Lab game is (and isn't)

- **Small:** as few as 5 to 10 puzzles, a fixed set played in order, with **Play again**. No daily schedule or weekly ramp. A Lab game may add Unlimited, as any game does.
- **Allowed to change:** no first-edition fixture and no "never change a published puzzle" rule. Progress may reset when puzzles change, and the strip says so.
- **Kept out of the regular Fables plumbing:** not in the new-games feed, the "New in the Fables family" alert, Fables Today, custom daily lists, or the org profile's game list. The site's catalog keeps `lab` entries off the shelves.
- **Kept off search engines** by default (`<meta name="robots" content="noindex">` on the Lab page and every Lab game): a default, not a lock.
- **Same standards where they matter:** every answer is checked (a generator and a checker, or a reviewed table for hand-made puzzles), and the standing policies apply in full: original images only, MIT and CC BY 4.0, the copyright line, nothing sent anywhere.

## Starting one

```
node tools/new-lab-game.js <RepoName> "Name A" "Name B" "Name C"   [--id lab-something] [--out folder]
```

In FablesCore. It writes a starter folder (by default beside FablesCore) with FablesCore vendored, a sample set of 5 puzzles whose answers its own builder checks, `lab: true` with the three name ideas and a stable id, `noindex`, a README with the Lab notice and the GitHub Desktop steps, the licenses, and the publish and Update FablesCore workflows. Its own tests pass from the start. Creating the GitHub repository stays a step for Mike, on github.com and in GitHub Desktop, as the starter's README explains.

## In the game (FablesCore)

```js
Fables.start({
  game: { id: 'lab-steps', name: 'StepFables', nameIdeas: ['StepFables', 'BalanceKids', 'UndoFables'], lab: true, ... },
  bank: { set: [ ...puzzles in order... ], daily: [], unlimited: [ ... ] },
  ...
});
```

- **`lab: true`** adds a small, plain strip at the top of every screen, "Fables Lab experiment: puzzles may change or reset.", linking to the Lab page (`labUrl` to change it). The title shows the name ideas ("StepFables? BalanceKids? UndoFables?") with "Working names" in small type.
- **The fixed set** (`bank.set`) is played as today's puzzle every day, part by part, in order (`Fables.lab.day`). The end screen has **Play again** (it clears the set's results and progress, `store.forget`), **Share** as in the grown-up games, and **Give feedback**. There is no archive, streak or weekly ramp.
- **Young Learners experiments** (`effort: true`): Share sits in a small "For grown-ups" corner of the end screen, and shares only the game and its stars: never the player's picture, nickname or anything personal. Kid profiles (kids/players.js) work as in the other Young Learners games.
- **Stable ids:** a Lab game's `id` (for example `lab-steps`) is its storage key and never changes. Its name may change when it is promoted, and the repository may be renamed (GitHub keeps the old address redirecting), but players' progress stays under the same id.

## Give feedback (`fables-core/lab.js`)

One panel, opened from the Lab page or from a Lab game's end screen (`FablesLab.feedback({ games, game })`). Its whole job is to help an invited tester write a message:

1. **Which game?** (preselected from inside a game).
2. **Results, filled in for you** from this device's progress (`Fables.lab.results`): puzzles played and stars or puzzles solved, one line per player for a Young Learners game, with no names. The tester can remove it, and paste a result from another device.
3. **Three optional taps:** Keep it? (Keep it, Not sure, Not for me), Which name do you like? (the three ideas, or None of these), and Anything else?
4. **The finished message** (`Fables.lab.message`), for example "Fables Lab: StepFables? BalanceKids? UndoFables? Keep it. Name: StepFables. Played 14 puzzles, 12 stars. Comment: ...", with **Share** (the device's share sheet) and **Copy**.

**No contact details are on the site.** Invited testers already have the inviter's number or email; the panel says "Send it to the person who invited you." Nothing is saved or sent until the tester shares or copies the message, and then it goes only where they send it. A future dedicated feedback number would reach testers only through their invitation link, never the site (see the spec); it is not part of this version.

## The site's catalog

In collegeville.github.io's `_data/games.yml`, a Lab game has `status: lab` and: `names:` (the three name ideas), `name:` (the repository name), `idea:`, `learn:` (what we're trying to learn), `audience:`, `id:` (its stable id, the one its progress is kept under; the Give feedback panel reads results with it), `entered:` (the date it entered the Lab), `icon:`, `alt:` and `url:`, and `stars: true` for a Young Learners experiment (its results are stars, one line per player). The Games page ignores `lab` and `set-aside` entries; the Lab page lists them.

## Core updates and the family check

Register a Lab game in FablesCore's `registry.json` with `"kind": "lab"`, for example `{ "repo": "Collegeville/StepFables", "coreDir": "fables-core", "active": true, "kind": "lab" }`. A release then opens its update pull request right away, like any game (the release token must include the repository). The weekly family check skips what a Lab game doesn't have, the daily runway, the Unlimited floor and link preview tags, and still checks the README spoiler notice, the problem-report link (`feedbackUrl`) and the FablesCore version.

## Promoting an experiment

1. Mike picks the name, from the three ideas or a new one.
2. Rename the repository (github.com: **Settings > General > Repository name**), and change the catalog entry to a normal `live` entry on the right shelf, with the new `url:`.
3. Remove `lab: true` (keep the stable `id`), build the full bank with the daily schedule and weekly ramp, and launch on a **Monday** (`LAUNCH_DAY` = `FIRST_MONDAY`), so nothing has to be held.
4. Add a real icon and set `launched:`, so the new-games feed and alert pick it up.
5. After the first publish, freeze the first-edition fixture, as for every live game.
6. In FablesCore's `registry.json`, remove `"kind": "lab"` from its entry, so the weekly family check holds it to the full standards (runway, Unlimited, link previews).
7. Rename `entered:` to `from_lab:` (same date), so the Lab page lists it under "Moved to the shelves."

**Setting one aside:** archive the repository (read-only, still viewable: **Settings > General > Archive this repository**), set `status: set-aside` with one line in `learned:`, and its card stays on the Lab page under "Tried and set aside."
