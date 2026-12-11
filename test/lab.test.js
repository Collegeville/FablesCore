'use strict';
// Fables Lab (Fables.lab, lab.js and tools/new-lab-game.js): the fixed set as today's puzzle, the
// feedback message and the results it fills in, and a starter whose own tests pass.
const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { execFileSync } = require('node:child_process');
const F = require('../fables-core/fables.js');

const rec = (id, solved) => ({ id, serial: 1, track: 'daily', date: '2026-12-10', onTime: true, solved, attempts: 1, maxAttempts: 2 });
const NAMES = ['StepFables', 'BalanceKids', 'UndoFables'];

test('a Lab bank\'s fixed set is today\'s puzzle, every day, with fixed part ids', () => {
  const bank = { set: [{ prompt: 'a' }, { id: 'x-2', prompt: 'b' }], daily: [], unlimited: [] };
  const d1 = F.lab.day(bank, 'lab-steps', '2026-12-10');
  const d2 = F.lab.day(bank, 'lab-steps', '2027-03-01');
  assert.equal(d1.daily.length, 1);
  assert.equal(d1.daily[0].date, '2026-12-10');
  assert.equal(d2.daily[0].date, '2027-03-01');
  assert.deepEqual(d1.daily[0].parts.map((p) => p.id), ['lab-steps-1', 'x-2']);
  assert.deepEqual(d2.daily[0].parts.map((p) => p.id), d1.daily[0].parts.map((p) => p.id), 'progress survives from day to day');
  assert.deepEqual(F.validateBank(d1), { ok: true, errors: [] });
  assert.deepEqual(F.lab.day({ set: [], daily: [] }, 'lab-x', '2026-12-10').daily, []);
});

test('the feedback message: name ideas, the three taps, results and comment, in that order', () => {
  assert.equal(F.lab.message({ names: NAMES, keep: 'keep', name: 'StepFables', results: 'Played 14 puzzles, 12 stars.', comment: 'She liked the robot.' }),
    'Fables Lab: StepFables? BalanceKids? UndoFables? Keep it. Name: StepFables. Played 14 puzzles, 12 stars. Comment: She liked the robot.');
  assert.equal(F.lab.message({ names: NAMES }), 'Fables Lab: StepFables? BalanceKids? UndoFables?', 'every tap is optional');
  assert.match(F.lab.message({ names: NAMES, keep: 'unsure', name: 'none' }), /Not sure about it\. Name: none of these\./);
  assert.match(F.lab.message({ names: NAMES, keep: 'no' }), /Not for me\./);
});

test('results are filled in from this device: one line, or one per player, never a name or picture', () => {
  const storage = F.memoryStorage();
  assert.equal(F.lab.results(storage, 'lab-steps'), '', 'nothing played');
  const s = F.createStore('lab-steps', storage);
  s.record(rec('lab-steps-1', true));
  s.record(rec('lab-steps-2', false));
  assert.equal(F.lab.results(storage, 'lab-steps'), 'Played 2 puzzles, 1 solved.');
  assert.equal(F.lab.results(storage, 'lab-steps', { stars: true }), 'Played 2 puzzles, 2 stars.');
  // A Young Learners experiment: one line per player who played, unnamed.
  const kids = F.memoryStorage();
  const fox = F.kids.add(kids, { picture: 'fox', color: 'teal', nickname: 'Maya' });
  const owl = F.kids.add(kids, { picture: 'owl', color: 'gold', nickname: 'Theo' });
  F.kids.add(kids, { picture: 'cat', color: 'pink' }); // hasn't played
  for (let i = 1; i <= 14; i++) F.createStore('lab-steps', kids, [], { player: fox.id }).record(rec(`lab-steps-${i}`, i % 2 === 0));
  for (let i = 1; i <= 3; i++) F.createStore('lab-steps', kids, [], { player: owl.id }).record(rec(`lab-steps-${i}`, true));
  const line = F.lab.results(kids, 'lab-steps', { stars: true });
  assert.equal(line, 'Player 1: Played 14 puzzles, 14 stars. Player 2: Played 3 puzzles, 3 stars.');
  assert.doesNotMatch(line, /Maya|Theo|fox|owl|cat/i, 'no nickname or picture');
  assert.doesNotMatch(F.lab.message({ names: NAMES, results: line }), /Maya|Theo|fox|owl/i);
});

test('a Lab game\'s keys are not a game\'s in My Fables bookkeeping, and its progress is saved like any game', () => {
  const storage = F.memoryStorage();
  F.createStore('lab-steps', storage).record(rec('lab-steps-1', true));
  const p = F.profile.exportAll(storage, []);
  assert.ok(p.games['lab-steps'], 'a Lab game\'s progress is in the saved profile, under its stable id');
});

test('new-lab-game.js writes a starter whose own tests pass and whose site builds', () => {
  const dir = mkdtempSync(join(tmpdir(), 'labstarter-'));
  const out = join(dir, 'TryFables');
  try {
    execFileSync('node', [join(__dirname, '..', 'tools', 'new-lab-game.js'), 'TryFables', 'TryFables', 'Testy', 'Sampler', '--out', out], { stdio: 'pipe' });
    for (const f of ['index.html', 'game.js', 'puzzles/bank.js', 'fables-core/fables.js', 'fables-core/lab.js', 'README.md', 'LICENSE', 'LICENSE-CONTENT', '.github/workflows/publish.yml', '.github/workflows/update-fables-core.yml', 'icons/icon.svg']) {
      assert.ok(statSync(join(out, f)).isFile(), f);
    }
    const game = readFileSync(join(out, 'game.js'), 'utf8');
    assert.match(game, /id: 'lab-try'/, 'a stable id from the repository name');
    assert.match(readFileSync(join(out, 'README.md'), 'utf8'), /GitHub Desktop/);
    // Its own tests, run on their own (a failing test makes this throw).
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    execFileSync('npm', ['test'], { cwd: out, stdio: 'pipe', env });
    execFileSync('node', ['tools/build-site.js', '2026-12-10'], { cwd: out, stdio: 'pipe' });
    assert.ok(readdirSync(join(out, 'dist')).includes('index.html'));
    // An existing folder is never overwritten; a bad name is refused.
    assert.throws(() => execFileSync('node', [join(__dirname, '..', 'tools', 'new-lab-game.js'), 'TryFables', 'A', 'B', 'C', '--out', out], { stdio: 'pipe' }));
    assert.throws(() => execFileSync('node', [join(__dirname, '..', 'tools', 'new-lab-game.js'), 'Try Fables', 'A', 'B', 'C', '--out', join(dir, 'x')], { stdio: 'pipe' }));
    assert.throws(() => execFileSync('node', [join(__dirname, '..', 'tools', 'new-lab-game.js'), 'TwoFables', 'A', 'B', '--out', join(dir, 'y')], { stdio: 'pipe' }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('no email address or phone number in the Lab code or docs', () => {
  for (const f of ['fables-core/lab.js', 'tools/new-lab-game.js', 'tools/lab-publish.yml', 'docs/LAB.md']) {
    const text = readFileSync(join(__dirname, '..', f), 'utf8');
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, `${f} has an email address`);
    assert.doesNotMatch(text, /(?:\+?1[ .-]?)?\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/, `${f} has a phone number`);
  }
});
