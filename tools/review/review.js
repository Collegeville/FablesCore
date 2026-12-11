#!/usr/bin/env node
// Fables puzzle review: finds the rare puzzle that can't be answered from what the player sees.
// See README.md in this folder. Run from FablesCore:  node tools/review/review.js --help
'use strict';
const { mkdirSync, writeFileSync, readFileSync, existsSync } = require('node:fs');
const { join, resolve } = require('node:path');
const config = require('./config.js');
const catalog = require('./catalog.js');
const render = require('./render.js');
const prompts = require('./prompts.js');
const report = require('./report.js');

const HELP = `Usage: node tools/review/review.js [options]

Which puzzles
  --root DIR            folder holding the game clones (default: the folder above FablesCore)
  --games A,B           only these games (default: every game in registry.json with a clone)
  --ids Game:id,...     only these puzzles (for seeded known-bad puzzles)
  --sample N            a random sample of N puzzles across the chosen games
  --seed S              seed for --sample (default 1)
  --changed-base DIR    only puzzles whose bank record differs from the bank in DIR (a checkout
                        of the base branch: for the pull-request check)
  --recheck             review again even if unchanged since a clean review

How
  --dry-run             render and write what each model would see to --out; no API calls
  --out DIR             where --dry-run writes (default: review-dry-run in the current folder)
  --batch               use the Message Batches API (half price; results within 24 hours)
  --blind-only          run only the blind solver (the pull-request check)
  --max-cost DOLLARS    stop before starting, or partway, if the cost would pass this
  --concurrency N       requests at a time without --batch (default 4)
  --comment FILE        also write a short Markdown summary (for a pull-request comment)

Models (defaults in config.js)
  --blind-model M       model for both blind runs
  --blind2-model M      model for the second blind run only (for example claude-fable-5-2)
  --reviewer-model M    model for the reviewer
  --effort E            effort for every pass: low, medium, high, xhigh or max`;

function parseArgs(argv) {
  const o = { root: resolve(__dirname, '..', '..', '..'), seed: '1', concurrency: 4, out: 'review-dry-run' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => argv[++i];
    switch (a) {
      case '--help': case '-h': console.log(HELP); process.exit(0); break;
      case '--root': o.root = resolve(val()); break;
      case '--games': o.games = val().split(','); break;
      case '--ids': o.ids = val().split(','); break;
      case '--sample': o.sample = Number(val()); break;
      case '--seed': o.seed = val(); break;
      case '--changed-base': o.changedBase = resolve(val()); break;
      case '--recheck': o.recheck = true; break;
      case '--dry-run': o.dryRun = true; break;
      case '--out': o.out = val(); break;
      case '--batch': o.batch = true; break;
      case '--blind-only': o.blindOnly = true; break;
      case '--max-cost': o.maxCost = Number(val()); break;
      case '--concurrency': o.concurrency = Number(val()); break;
      case '--comment': o.comment = val(); break;
      case '--blind-model': { const m = val(); config.blind.forEach((b) => { b.model = m; }); break; }
      case '--blind2-model': config.blind[1].model = val(); break;
      case '--reviewer-model': config.reviewer.model = val(); break;
      case '--effort': { const e = val(); config.blind.forEach((b) => { b.effort = e; }); config.reviewer.effort = e; break; }
      default: console.error(`Unknown option ${a}\n\n${HELP}`); process.exit(1);
    }
  }
  return o;
}

// A small seeded shuffle, so a sample can be repeated.
function seeded(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) { h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Estimated cost of one puzzle, from recorded usage where there is some, else config defaults.
function estimatePerPuzzle(previous, hasImage, opts) {
  const used = [...previous.values()].filter((r) => r.usage);
  const avg = (pick, fallback) => (used.length ? used.reduce((s, r) => s + pick(r), 0) / used.length : fallback);
  const imageTokens = hasImage ? 1600 : 0;
  const disc = opts.batch ? config.batchDiscount : 1;
  const price = (m) => config.prices[m] ?? { input: 0, output: 0 };
  let total = 0;
  for (const b of config.blind) {
    const p = price(b.model);
    total += ((avg((r) => r.usage.blindInput, config.defaultUsage.blind.input) + imageTokens) * p.input + avg((r) => r.usage.blindOutput, config.defaultUsage.blind.output) * p.output) / 1e6;
  }
  if (!opts.blindOnly) {
    const p = price(config.reviewer.model);
    total += ((avg((r) => r.usage.reviewInput, config.defaultUsage.reviewer.input) + imageTokens) * p.input + avg((r) => r.usage.reviewOutput, config.defaultUsage.reviewer.output) * p.output) / 1e6;
  }
  return total * disc;
}

// Did a blind answer pick the key? Used only by --blind-only, where there is no reviewer to judge.
const norm = (s) => String(s).toLowerCase().replace(/^[a-d][).:]\s+/, '').replace(/[^a-z0-9.+\-*/=<>()]+/g, ' ').trim();
function matchesKey(answer, key) {
  if (key.index == null) return null; // not a choice puzzle: a person checks
  const a = norm(answer);
  const k = norm(key.text);
  return a === k || (k.length > 6 && a.includes(k));
}

async function pool(items, n, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) await fn(items[next++]); }));
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const all = catalog.games(opts.root).filter((g) => !opts.games || opts.games.includes(g.name));
  const skippedGames = all.filter((g) => g.skip || !g.present);
  for (const g of skippedGames) console.log(`Skipping ${g.name}: ${g.skip ?? 'no local clone with puzzles/bank.js'}`);
  const games = all.filter((g) => !g.skip && g.present);

  // Which puzzles.
  let chosen = games.flatMap((g) => catalog.puzzles(g).map((p) => ({ ...p, dir: g.dir })));
  if (opts.ids) {
    const want = new Set(opts.ids);
    chosen = chosen.filter((p) => want.has(`${p.game}:${p.id}`));
    for (const id of want) if (!chosen.some((p) => `${p.game}:${p.id}` === id)) console.log(`Not found: ${id}`);
  }
  if (opts.changedBase) {
    // The same records, read from a checkout of the base branch: only new or changed ones stay.
    const before = new Map(catalog.puzzles({ name: 'base', dir: opts.changedBase }).map((p) => [p.id, catalog.hash(p.record)]));
    chosen = chosen.filter((p) => before.get(p.id) !== catalog.hash(p.record));
  }
  if (opts.sample) {
    const rnd = seeded(opts.seed);
    chosen = chosen.map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).slice(0, opts.sample).map(([, p]) => p);
  }
  if (!chosen.length) { console.log('No puzzles to review.'); if (opts.comment) writeFileSync(opts.comment, 'Puzzle review: no new or changed puzzles.\n'); return; }

  // Render each game's chosen puzzles in the game itself.
  const browser = await render.launch();
  const byGame = new Map();
  for (const p of chosen) byGame.set(p.game, [...(byGame.get(p.game) ?? []), p]);
  const work = [];
  for (const [game, items] of byGame) {
    const dir = items[0].dir;
    const help = await render.helpText(browser, dir);
    process.stdout.write(`Rendering ${items.length} ${game} puzzles... `);
    const views = await render.renderGame(browser, dir, items);
    console.log('done.');
    for (const p of items) {
      const v = views.get(p.id);
      if (v.error) { console.log(`  ${p.id}: could not render (${v.error})`); continue; }
      const key = catalog.answerKey(p.record, v.text);
      const notes = catalog.authorNotes(p.record);
      const { visualMarkup, ...shown } = v;
      const view = { game, id: p.id, track: p.track, level: p.level, help, ...shown };
      const contentHash = catalog.hash({ help, title: v.title, text: v.text, visual: v.visualMarkup ? catalog.hash(v.visualMarkup) : null, key: key.text, notes });
      work.push({ ...p, view, key, notes, contentHash });
    }
  }
  await browser.close();

  // Skip puzzles unchanged since their last clean review.
  const previous = new Map(games.map((g) => [g.name, report.loadResults(g.dir)]));
  const firstOfHash = new Map();
  const todo = [];
  let skipped = 0;
  for (const w of work) {
    const prev = previous.get(w.game).get(w.id);
    if (!opts.recheck && prev && prev.hash === w.contentHash && !prev.flagged) { skipped++; continue; }
    const dupKey = `${w.game}:${w.contentHash}`;
    if (firstOfHash.has(dupKey)) { w.sameAs = firstOfHash.get(dupKey); continue; }
    firstOfHash.set(dupKey, w);
    todo.push(w);
  }
  const duplicates = work.filter((w) => w.sameAs);
  const estimate = todo.reduce((s, w) => s + estimatePerPuzzle(previous.get(w.game), !!w.view.image, opts), 0);
  console.log(`\n${work.length} puzzles rendered: ${todo.length} to review, ${duplicates.length} identical to another puzzle (reviewed once), ${skipped} unchanged since a clean review.`);
  console.log(`Estimated cost: $${estimate.toFixed(2)}${opts.batch ? ' (batch prices)' : ''}. Models: blind ${config.blind.map((b) => `${b.model}/${b.effort}`).join(' + ')}${opts.blindOnly ? '' : `, reviewer ${config.reviewer.model}/${config.reviewer.effort}`}.`);

  if (opts.dryRun) {
    mkdirSync(opts.out, { recursive: true });
    for (const w of todo) {
      const file = join(opts.out, `${w.game}-${w.id}.md`.replace(/[^A-Za-z0-9._-]/g, '_'));
      const blindText = prompts.blindUserContent(w.view).find((c) => c.type === 'text').text;
      writeFileSync(file, `# ${w.game} ${w.id}\n\n## What the blind solver sees${w.view.image ? ' (plus a picture)' : ''}\n\n${blindText}\n\n## Answer key\n\n${w.key.text}\n\n## Author's notes\n\n${w.notes}\n`);
      if (w.view.image) writeFileSync(file.replace(/\.md$/, '.png'), Buffer.from(w.view.image, 'base64'));
    }
    console.log(`Dry run: wrote ${todo.length} player views to ${opts.out}. No API calls were made.`);
    return;
  }
  if (opts.maxCost != null && estimate > opts.maxCost) {
    console.log(`Stopping: the estimate is over --max-cost $${opts.maxCost}. Narrow the run or raise the limit.`);
    process.exitCode = 2;
    return;
  }

  const api = require('./api.js');
  let spent = 0;
  const overBudget = () => opts.maxCost != null && spent > opts.maxCost;
  const date = new Date().toISOString();

  // Pass 1: blind runs.
  const blindParams = (w, b) => api.params({ model: b.model, effort: b.effort, system: prompts.BLIND_SYSTEM, content: prompts.blindUserContent(w.view), format: prompts.blindFormat });
  if (opts.batch) {
    const reqs = todo.flatMap((w, i) => config.blind.map((b, k) => ({ custom_id: `b${k}-${i}`, params: blindParams(w, b) })));
    const { results } = await api.batch(reqs, () => prompts.BlindSchema, { onStatus: console.log });
    todo.forEach((w, i) => { w.blind = config.blind.map((b, k) => ({ ...results.get(`b${k}-${i}`), effort: b.effort })); });
  } else {
    await pool(todo, opts.concurrency, async (w) => {
      if (overBudget()) { w.stopped = true; return; }
      w.blind = [];
      for (const b of config.blind) {
        const r = await api.call(blindParams(w, b), prompts.BlindSchema).catch((err) => ({ error: `${err.status ?? ''} ${err.message}`.trim(), cost: 0 }));
        spent += r.cost ?? 0;
        w.blind.push({ ...r, effort: b.effort, model: r.model ?? b.model });
      }
    });
  }

  // Pass 2: the informed reviewer.
  const reviewed = todo.filter((w) => w.blind);
  if (!opts.blindOnly) {
    const reviewParams = (w) => api.params({ model: config.reviewer.model, effort: config.reviewer.effort, system: prompts.REVIEW_SYSTEM, content: prompts.reviewUserContent(w.view, w.record, w.key, w.notes, w.blind), format: prompts.reviewFormat });
    if (opts.batch) {
      const { results } = await api.batch(reviewed.map((w, i) => ({ custom_id: `r-${i}`, params: reviewParams(w) })), () => prompts.ReviewSchema, { onStatus: console.log });
      reviewed.forEach((w, i) => { w.review = { ...results.get(`r-${i}`), effort: config.reviewer.effort }; });
    } else {
      await pool(reviewed, opts.concurrency, async (w) => {
        if (overBudget()) { w.stopped = true; return; }
        const r = await api.call(reviewParams(w), prompts.ReviewSchema).catch((err) => ({ error: `${err.status ?? ''} ${err.message}`.trim(), cost: 0 }));
        spent += r.cost ?? 0;
        w.review = { ...r, effort: config.reviewer.effort, model: r.model ?? config.reviewer.model };
      });
    }
  }
  if (opts.batch) spent = reviewed.reduce((s, w) => s + w.blind.reduce((t, b) => t + (b.cost ?? 0), 0) + (w.review?.cost ?? 0), 0);

  // Flags and results.
  const done = reviewed.filter((w) => opts.blindOnly || w.review);
  for (const w of done) {
    const f = report.flagsFor(w.blind, opts.blindOnly ? null : w.review);
    if (opts.blindOnly) {
      w.blind.forEach((b, i) => {
        const m = b.output ? matchesKey(b.output.answer, w.key) : null;
        if (m === false) f.reasons.push({ severity: 1, text: `blind run ${i + 1} picked "${b.output.answer}", not the key` });
        if (m === null && b.output) f.reasons.push({ severity: 4, text: `blind run ${i + 1} answered "${b.output.answer}": check it against the key by hand` });
      });
      const answers = w.blind.map((b) => b.output && norm(b.output.answer));
      if (answers.every(Boolean) && new Set(answers).size > 1) f.reasons.push({ severity: 2, text: 'the two blind runs disagree' });
      for (const b of w.blind) if (b.output?.assumptions.length) f.reasons.push({ severity: 3, text: `assumed: ${b.output.assumptions.join('; ')}` });
      f.flagged = f.reasons.length > 0;
      f.severity = f.flagged ? Math.min(...f.reasons.map((r) => r.severity)) : null;
    }
    const usage = {
      blindInput: Math.round(w.blind.reduce((s, b) => s + (b.usage?.input_tokens ?? 0), 0) / w.blind.length),
      blindOutput: Math.round(w.blind.reduce((s, b) => s + (b.usage?.output_tokens ?? 0), 0) / w.blind.length),
      reviewInput: w.review?.usage?.input_tokens ?? 0,
      reviewOutput: w.review?.usage?.output_tokens ?? 0,
    };
    w.result = {
      id: w.id, game: w.game, track: w.track, date: w.open.date, level: w.level, hash: w.contentHash, reviewedAt: date,
      view: { title: w.view.title, text: w.view.text, hasImage: !!w.view.image }, key: w.key.text,
      blind: w.blind.map((b) => ({ model: b.model, effort: b.effort, output: b.output ?? null, error: b.error ?? null })),
      review: w.review ? { model: w.review.model, effort: w.review.effort, output: w.review.output ?? null, error: w.review.error ?? null } : null,
      flagged: f.flagged, severity: f.severity, reasons: f.reasons, usage,
      cost: w.blind.reduce((s, b) => s + (b.cost ?? 0), 0) + (w.review?.cost ?? 0),
      mode: opts.batch ? 'batch' : 'direct',
    };
  }
  for (const w of duplicates) if (w.sameAs.result) w.result = { ...w.sameAs.result, id: w.id, track: w.track, date: w.open.date, sameAs: w.sameAs.id, cost: 0 };

  // Write results and reports, game by game.
  const summary = [];
  for (const g of games) {
    const mine = work.filter((w) => w.game === g.name && w.result);
    if (!mine.length) continue;
    const map = previous.get(g.name);
    for (const w of mine) map.set(w.id, w.result);
    report.saveResults(g.dir, map);
    const s = report.writeReport(g.dir, g.name, map, { checkedNow: mine.filter((w) => !w.sameAs).length, costNow: mine.reduce((t, w) => t + (w.result.cost ?? 0), 0), skipped });
    summary.push({ game: g.name, ...s, flaggedNow: mine.filter((w) => w.result.flagged) });
  }

  const n = done.length;
  console.log(`\nReviewed ${n} puzzles for $${spent.toFixed(2)} (${n ? `$${(spent / n).toFixed(3)} a puzzle` : ''}). Flagged now: ${done.filter((w) => w.result.flagged).length}.`);
  if (todo.some((w) => w.stopped)) console.log(`Stopped early at --max-cost $${opts.maxCost}: ${todo.filter((w) => w.stopped).length} puzzles not reviewed.`);
  if (n && (opts.sample || opts.ids)) {
    const catalogue = catalog.games(opts.root).filter((g) => !g.skip && g.present).reduce((s, g) => s + catalog.puzzles(g).length, 0);
    const per = spent / n;
    console.log(`Projection for the whole catalogue (${catalogue} puzzles, before removing duplicates): about $${(per * catalogue).toFixed(0)} at these prices one request at a time, about $${(per * catalogue * config.batchDiscount).toFixed(0)} with --batch.`);
  }
  for (const s of summary) console.log(`  ${s.game}: review/REPORT.md, ${s.flagged} flagged of ${s.checked}`);
  if (opts.ids) {
    for (const id of opts.ids) {
      const w = work.find((x) => `${x.game}:${x.id}` === id);
      console.log(`  seed ${id}: ${w?.result ? (w.result.flagged ? `flagged (${report.SEVERITY[w.result.severity]})` : 'NOT flagged') : 'not reviewed'}`);
    }
  }
  if (opts.comment) {
    const flagged = done.filter((w) => w.result.flagged);
    const body = [
      `### Puzzle review (warning only, never blocks merging)`,
      '',
      `${n} new or changed puzzles checked by a blind solver that sees only what the player sees; ${flagged.length} flagged.`,
      '',
      ...flagged.map((w) => `- **${w.game} ${w.id}**: ${w.result.reasons.map((r) => r.text).join('; ')}`),
    ].join('\n');
    writeFileSync(opts.comment, `${body}\n`);
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
