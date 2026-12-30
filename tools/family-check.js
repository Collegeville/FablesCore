#!/usr/bin/env node
// The weekly family check: node tools/family-check.js [--markdown]
//
// Reads every active game in registry.json from its public repo on GitHub and checks it against the
// family's standards (decided with Mike, 2026-11-30):
//   - runway: daily puzzles built at least 13 weeks ahead without a gap; below 8 weeks is a problem
//   - Unlimited: made on demand, or a stored list of at least 100 puzzles
//   - the spoiler notice in the README and in puzzles/README.md
//   - link preview tags, and a problem-report link (feedbackUrl)
//   - the latest FablesCore
// A Lab game ("kind": "lab") is an invited-tester experiment with no daily schedule: only its
// spoiler notice, problem-report link and FablesCore are checked (see checkLab).
// Prints a report; exits 1 if anything needs attention. The Family check workflow runs it every
// Monday and keeps one issue open in FablesCore while there are problems.
'use strict';
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const Fables = require('../fables-core/fables.js');

const RUNWAY_WEEKS = 13; // the standard
const RUNWAY_WARN_WEEKS = 8; // below this, it is a problem
const UNLIMITED_FLOOR = 100;
const ROOT = join(__dirname, '..');
const NOTICE = /^> \*\*Spoiler notice:\*\* the puzzles and their answers are open content/m;

// A file's text, or null when the repo has no such file (404). Any other failure (a dropped
// connection, a rate limit, a server error) is tried again, and then throws: a file that couldn't be
// downloaded is not a file that is missing.
async function fetchText(repo, path, { tries = 4, wait = 2000 } = {}) {
  let why;
  for (let k = 0; k < tries; k++) {
    if (k) await new Promise((r) => setTimeout(r, wait * 2 ** (k - 1)));
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/${path}`);
      if (res.ok) return await res.text();
      if (res.status === 404) return null;
      why = `HTTP ${res.status}`;
    } catch (e) {
      why = e.message;
    }
  }
  throw new Error(`could not download ${path} (${why})`);
}

// The last day of the unbroken run of daily puzzles from today (or from the first puzzle, for a game
// that hasn't started), and how many puzzles are held for later than that. Some games hold the
// puzzles from before launch day for later weeks, so the last date alone overstates the runway.
function runway(dates, today) {
  const days = [...new Set(dates)].map(Fables.dayNumber).sort((a, b) => a - b);
  const byNumber = new Map(dates.map((d) => [Fables.dayNumber(d), d]));
  const start = Math.max(Fables.dayNumber(today), days[0]);
  let end = null;
  for (let n = start; byNumber.has(n); n++) end = n;
  const last = end ?? days.filter((n) => n < start).at(-1);
  return { through: byNumber.get(last), ranOut: end === null, held: days.filter((n) => n > last).length };
}

function loadBank(source) {
  const sandbox = {};
  new Function('window', source)(sandbox);
  return Object.values(sandbox)[0];
}

// One game's findings: { repo, problems: [...], notes: [...] }.
async function checkGame({ repo, coreDir }, { today, latest }) {
  const problems = [];
  const notes = [];
  const [bankSource, readme, puzzlesReadme, page, gameJs, version] = await Promise.all([
    fetchText(repo, 'puzzles/bank.js'), fetchText(repo, 'README.md'), fetchText(repo, 'puzzles/README.md'),
    fetchText(repo, 'index.html'), fetchText(repo, 'game.js'), fetchText(repo, `${coreDir}/VERSION`),
  ]);
  if (!bankSource) {
    problems.push('could not read puzzles/bank.js');
  } else {
    const bank = loadBank(bankSource);
    const { through, ranOut, held } = runway(bank.daily.filter((d) => !d.of).map((d) => d.date), today);
    const weeks = ranOut ? 0 : Math.floor((Fables.dayNumber(through) - Fables.dayNumber(today)) / 7);
    const later = held ? `, then ${held} on later dates` : '';
    const line = ranOut ? `no new daily puzzle today: the last was ${through}${later}` : `daily puzzles through ${through} (${weeks} weeks ahead)${later}`;
    if (weeks < RUNWAY_WARN_WEEKS) problems.push(`${line}: add weeks now`);
    else if (weeks < RUNWAY_WEEKS) notes.push(`${line}: under ${RUNWAY_WEEKS} weeks, extend soon`);
    else notes.push(line);
    const stored = bank.unlimited?.length ?? 0;
    const onDemand = /unlimitedGenerator\s*:/.test(gameJs ?? '');
    if (onDemand) notes.push('Unlimited made on demand');
    else if (stored < UNLIMITED_FLOOR) problems.push(`Unlimited holds ${stored} stored puzzles, under the floor of ${UNLIMITED_FLOOR}`);
    else notes.push(`Unlimited holds ${stored} stored puzzles`);
  }
  if (!NOTICE.test(readme ?? '')) problems.push('README has no spoiler notice in the family wording');
  if (!NOTICE.test(puzzlesReadme ?? '')) problems.push('puzzles/README.md has no spoiler notice');
  if (!/property="og:title"/.test(page ?? '')) problems.push('index.html has no link preview tags');
  if (/property="og:image"/.test(page ?? '')) problems.push('index.html has og:image, which makes link previews large: remove it');
  if (!/feedbackUrl\s*:/.test(gameJs ?? '')) problems.push('game.js sets no feedbackUrl (problem-report link)');
  const v = version?.trim();
  if (v !== latest) problems.push(`FablesCore ${v ?? 'unknown'}, latest is ${latest}: merge its update pull request`);
  return { repo, problems, notes };
}

// A site that carries the core (the Collegeville site, for My Fables) has no puzzles to check:
// only that its copy of the core is the latest.
async function checkSite({ repo, coreDir }, { latest }) {
  const v = (await fetchText(repo, `${coreDir}/VERSION`))?.trim();
  return { repo, problems: v === latest ? [] : [`FablesCore ${v ?? 'unknown'}, latest is ${latest}: merge its update pull request`], notes: ['site: carries FablesCore for My Fables'] };
}

// A Lab game (docs/LAB.md) has a short fixed set and no daily schedule, so there is no runway or
// Unlimited floor to meet, and it stays unadvertised, so no link preview tags are expected. It
// still needs the README spoiler notice, a problem-report link and the latest FablesCore.
async function checkLab({ repo, coreDir }, { latest }) {
  const [readme, gameJs, version] = await Promise.all([
    fetchText(repo, 'README.md'), fetchText(repo, 'game.js'), fetchText(repo, `${coreDir}/VERSION`),
  ]);
  const problems = [];
  if (!NOTICE.test(readme ?? '')) problems.push('README has no spoiler notice in the family wording');
  if (!/feedbackUrl\s*:/.test(gameJs ?? '')) problems.push('game.js sets no feedbackUrl (problem-report link)');
  const v = version?.trim();
  if (v !== latest) problems.push(`FablesCore ${v ?? 'unknown'}, latest is ${latest}: merge its update pull request`);
  return { repo, problems, notes: ['Lab game: no daily runway or Unlimited floor to check'] };
}

async function familyCheck(today = Fables.today(new Date(), 'America/Chicago')) {
  const registry = JSON.parse(readFileSync(join(ROOT, 'registry.json'), 'utf8'));
  const latest = readFileSync(join(ROOT, 'fables-core', 'VERSION'), 'utf8').trim();
  const games = registry.games.filter((g) => g.active);
  const check = { site: checkSite, lab: checkLab };
  // A few games at a time, so GitHub doesn't turn requests away. A game that can't be downloaded is
  // reported as not checked, never as missing its files.
  const results = [];
  for (let k = 0; k < games.length; k += 4) {
    results.push(...await Promise.all(games.slice(k, k + 4).map(async (g) => {
      try {
        return await (check[g.kind] ?? checkGame)(g, { today, latest });
      } catch (e) {
        return { repo: g.repo, problems: [`not checked this time: ${e.message}. Run the check again`], notes: [] };
      }
    })));
  }
  return results;
}

function report(results, today) {
  const lines = [`Fables family check, ${today}`, ''];
  for (const r of results) {
    lines.push(`${r.problems.length ? '⚠️' : '✅'} ${r.repo.split('/')[1]}`);
    for (const p of r.problems) lines.push(`  - Needs attention: ${p}`);
    for (const n of r.notes) lines.push(`  - ${n}`);
  }
  return lines.join('\n');
}

module.exports = { familyCheck, fetchText, runway, checkGame, checkSite, checkLab, report, RUNWAY_WEEKS, RUNWAY_WARN_WEEKS, UNLIMITED_FLOOR };

if (require.main === module) {
  const today = Fables.today(new Date(), 'America/Chicago');
  familyCheck(today).then((results) => {
    console.log(report(results, today));
    process.exit(results.some((r) => r.problems.length) ? 1 : 0);
  });
}
