'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkGame } = require('../tools/family-check.js');

// A game as its repo would serve it, with what to change per test.
const NOTICE = "> **Spoiler notice:** the puzzles and their answers are open content, and you're welcome to browse them.";
function serve(files) {
  global.fetch = async (url) => {
    const path = url.split('/HEAD/')[1];
    return path in files ? { ok: true, text: async () => files[path] } : { ok: false };
  };
}
const bank = (lastDate, unlimited) => `window.G_BANK = ${JSON.stringify({ daily: [{ id: 'g-d-0001', serial: 1, date: lastDate }], unlimited: Array.from({ length: unlimited }, (_, i) => ({ id: `g-u-${i}` })) })};`;
const good = {
  'puzzles/bank.js': bank('2027-06-01', 120),
  'README.md': `# G\n\n${NOTICE}\n`,
  'puzzles/README.md': `# Puzzle data\n\n${NOTICE}\n`,
  'index.html': '<meta property="og:title" content="G">',
  'game.js': "feedbackUrl: 'https://x.test/new',",
  'fables-core/VERSION': '1.0.0\n',
};
const run = (files) => (serve(files), checkGame({ repo: 'C/G', coreDir: 'fables-core' }, { today: '2026-11-30', latest: '1.0.0' }));

test('a game that meets every standard has no problems', async () => {
  const r = await run(good);
  assert.deepEqual(r.problems, []);
  assert.ok(r.notes.some((n) => /26 weeks ahead/.test(n)));
});

test('the family check names what needs attention', async () => {
  const r = await run({ ...good, 'puzzles/bank.js': bank('2027-01-10', 40), 'README.md': '# G', 'index.html': '', 'game.js': '', 'fables-core/VERSION': '0.9.0' });
  const text = r.problems.join('\n');
  for (const p of [/5 weeks ahead\): add weeks now/, /40 stored puzzles, under the floor of 100/, /README has no spoiler notice/, /no link preview tags/, /no feedbackUrl/, /FablesCore 0\.9\.0, latest is 1\.0\.0/]) assert.match(text, p);
});

test('a share image is flagged, since it makes link previews large', async () => {
  const r = await run({ ...good, 'index.html': '<meta property="og:title" content="G"><meta property="og:image" content="x">' });
  assert.match(r.problems.join('\n'), /og:image, which makes link previews large/);
});

test('a short runway above the warning is a note, and Unlimited on demand needs no list', async () => {
  const r = await run({ ...good, 'puzzles/bank.js': bank('2027-02-20', 0), 'game.js': "feedbackUrl: 'x', unlimitedGenerator: {" });
  assert.deepEqual(r.problems, []);
  assert.ok(r.notes.some((n) => /under 13 weeks, extend soon/.test(n)));
  assert.ok(r.notes.includes('Unlimited made on demand'));
});

test('a site entry is checked only for its core version', async () => {
  const { checkSite } = require('../tools/family-check.js');
  const realFetch = global.fetch;
  global.fetch = async (url) => ({ ok: true, text: async () => (url.endsWith('assets/fables-core/VERSION') ? '0.17.0\n' : '') });
  try {
    assert.deepEqual((await checkSite({ repo: 'Collegeville/collegeville.github.io', coreDir: 'assets/fables-core' }, { latest: '0.17.0' })).problems, []);
    assert.match((await checkSite({ repo: 'Collegeville/collegeville.github.io', coreDir: 'assets/fables-core' }, { latest: '0.18.0' })).problems[0], /latest is 0.18.0/);
  } finally {
    global.fetch = realFetch;
  }
});

test('a Lab game skips runway, Unlimited and link previews, but not the rest', async () => {
  const { checkLab } = require('../tools/family-check.js');
  const lab = { 'README.md': `# G\n\n${NOTICE}\n`, 'game.js': "feedbackUrl: 'https://x.test/new',", 'fables-core/VERSION': '1.0.0\n' };
  serve(lab); // no bank daily schedule, no puzzles/README.md, no og tags
  const ok = await checkLab({ repo: 'C/L', coreDir: 'fables-core' }, { latest: '1.0.0' });
  assert.deepEqual(ok.problems, []);
  serve({ 'README.md': '# G', 'game.js': '', 'fables-core/VERSION': '0.9.0' });
  const bad = (await checkLab({ repo: 'C/L', coreDir: 'fables-core' }, { latest: '1.0.0' })).problems.join('\n');
  for (const p of [/README has no spoiler notice/, /no feedbackUrl/, /FablesCore 0\.9\.0, latest is 1\.0\.0/]) assert.match(bad, p);
});

test('the registry marks StepFables as a Lab game', () => {
  const registry = require('../registry.json');
  const step = registry.games.find((g) => g.repo === 'Collegeville/StepFables');
  assert.equal(step?.kind, 'lab');
  assert.ok(registry.games.every((g) => [undefined, 'site', 'lab'].includes(g.kind)));
});
