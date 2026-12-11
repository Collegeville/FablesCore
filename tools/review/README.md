# Puzzle review

Finds the rare Fables puzzle that can't be answered from what the player sees. It flags puzzles for a person to fix; it never edits a puzzle.

The errors that slip through are mostly omissions: an undefined argument, a missing unit or convention, too little context to prefer one answer. Someone who already knows the answer fills those gaps without noticing. So the main check is a **blind solve**: a fresh model sees only what the player sees, picks an answer, and lists every assumption it had to make.

Built from the spec "Fables Puzzle Review Pass" (Mike, 2026-12-09).

## How it works

1. **The player view, exactly as the game renders it.** Each puzzle is opened in the game's own page (`index.html` from the local clone) in headless Chrome, before any answer. The view is the puzzle's title and the visible text of its puzzle area: prompt, code, table (one line per row), and choices. When the puzzle shows a chart, figure, diagram or drawing, a picture of the puzzle area goes too. The game's How to play text comes along, because every player sees it on the first visit and under Help, and that is where conventions such as "dice are fair unless a puzzle says otherwise" live. Nothing shown only after answering is included. The kids games open at Early reader, as a new player would; their key is that level's answer.
2. **Pass 1, the blind solver.** Two independent calls per puzzle, each seeing only the player view. Each returns its answer, confidence, reasoning, every assumption it made, the runner-up (and whether it is defensible), and any ambiguity.
3. **Pass 2, the informed reviewer.** One call that sees everything: the player view, the bank record with the answer key, the author's explanation, and both blind runs. It answers a fixed six-item checklist (pass, fail or unsure, each with a line of evidence) and may suggest a one-line fix.
4. **Flags.** A puzzle is flagged if either blind run misses the key, the two runs disagree, the solution depends on an unstated assumption, a blind run's confidence is under 0.8 or it names a defensible runner-up, or any checklist item is fail or unsure.

## Output, in each game repo

- `review/results.jsonl`: one line per puzzle with its content hash, the player view, the key, every raw model output, the models and effort, the date, the token usage and the cost.
- `review/REPORT.md`: flagged puzzles only, most severe first (wrong answer, then ambiguity, then missing definitions, then other checklist items). Each entry shows the puzzle id, the player view, what each blind run did, why it was flagged, and the suggested fix. A summary line on top gives puzzles checked, flagged, and the API cost.

**Reruns skip unchanged puzzles.** A puzzle whose content hash (player view, key and explanation) matches its last clean review is skipped. Change a puzzle, and it is reviewed again. Identical puzzles, such as a written game's daily part and its Unlimited copy, are reviewed once.

**Music games are skipped** (EarFables, ClapFables, ChordFables): their puzzles are heard, and a text-and-image model can't hear them.

## Running it

From FablesCore, with every game cloned beside it (as on Mike's Mac):

```
node tools/review/review.js --help
```

**Sign in first.** The tool reads Claude API credentials from the environment: `ant auth login` (a browser sign-in to a Claude Console account) or an `ANTHROPIC_API_KEY` variable. The key is never written to a file or a report.

| What | Command |
| --- | --- |
| See what the models would see, free | `node tools/review/review.js --sample 20 --dry-run --out /tmp/views` |
| Seeded known-bad puzzles (the pilot) | `node tools/review/review.js --ids LimitFables:li-d-0012,ChanceFables:ch-u-0040` |
| 20 puzzles, with a cost projection for everything | `node tools/review/review.js --sample 20` |
| One game, cheaply, overnight | `node tools/review/review.js --games ChanceFables --batch --max-cost 25` |
| Full sweep | `node tools/review/review.js --batch --max-cost 300` |
| Review again even if unchanged | add `--recheck` |

`--batch` uses the Message Batches API: half price, results within 24 hours (usually within an hour). `--max-cost` stops before starting if the estimate is over the limit, and stops partway through a run that isn't batched.

## Changing models and effort

Defaults are in `config.js`: Claude Opus 5.5 (`claude-opus-5-5`) at high effort for both passes. Per run:

- `--blind2-model claude-fable-5-2` makes the second blind run a different model. A disagreement between two different models says more than one between two runs of the same model.
- `--blind-model M`, `--reviewer-model M`, `--effort low|medium|high|xhigh|max`.

Prices in `config.js` are from the Claude API docs as of 2026-11-03. Check the pricing page before a full sweep. Requests made one at a time use the server-side fallback, so a request a model declines is re-run on a fallback model, and the result names the model that answered. Batches can't use the fallback, so a declined request there is recorded as declined (and flagged for a person).

## Reading the report

Start at the top of `review/REPORT.md`. **Wrong answer** means a blind solver, seeing only the player view, chose something other than the key; either the key is wrong or the puzzle doesn't say enough. **Ambiguity** means two answers are defensible. **Missing definition** means the answer depends on something the puzzle never states. Each entry ends with the reviewer's suggested fix. Fix the puzzle in its own repo (its template, its content file or its builder), rebuild, and rerun; only the changed puzzles are reviewed again.

## The pull-request check

`puzzle-review.yml` is a workflow for each game repo (`.github/workflows/puzzle-review.yml`). On a pull request that changes puzzles, it runs the blind solver on the new and changed puzzles only, with a $5 limit, and posts the flags as a comment. It warns and never blocks merging.

It needs an `ANTHROPIC_API_KEY` secret. Add it once for the whole organization, on the GitHub website: **Collegeville organization > Settings > Secrets and variables > Actions > New organization secret**, named `ANTHROPIC_API_KEY`, available to the Fables repositories. Without it, the check says so and stops. Pull requests from forks can't see secrets, so they are skipped.

## Tests

`npm test` in FablesCore includes `test/review.test.js`: the flag rules, the answer keys and the hashing. Rendering and the models are checked by a dry run and the pilot.
