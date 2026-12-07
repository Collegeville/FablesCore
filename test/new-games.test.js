'use strict';
// New in the Fables family: the Games page publishes games/catalog.json, and each game (and the
// Games page) keeps fables:family, the games this player already knows. collegeville.github.io
// (games/catalog.json, assets/js/fables-list.js) keeps its own copy of this format; this test
// pins it, so change them together.
const test = require('node:test');
const assert = require('node:assert/strict');
const Fables = require('../fables-core/fables.js');

const game = (id, name) => ({ id, name, url: `https://collegeville.github.io/${name}/`, summary: `${name} does things.`, launched: '2026-12-04' });
const CATALOG = { v: 1, games: [game('chordfables', 'ChordFables'), game('vnvfables', 'VnVFables'), game('codefables', 'CodeFables')] };
const known = (s) => JSON.parse(s.getItem('fables:family'));

test('the first time, every game in the catalog becomes known and none is new', () => {
  const s = Fables.memoryStorage();
  assert.equal(Fables.FAMILY_KEY, 'fables:family');
  assert.deepEqual(Fables.newGames(s, CATALOG, 'codefables'), []);
  assert.deepEqual(known(s), { v: 1, known: ['chordfables', 'vnvfables', 'codefables'] });
});

test('a game added since is new, newest first, until it is marked known; the game being played never is', () => {
  const s = Fables.memoryStorage();
  s.setItem('fables:family', JSON.stringify({ v: 1, known: ['codefables'] }));
  assert.deepEqual(Fables.newGames(s, CATALOG, 'codefables').map((g) => g.id), ['chordfables', 'vnvfables']);
  assert.deepEqual(Fables.newGames(s, CATALOG, 'vnvfables').map((g) => g.id), ['chordfables'], 'the game being played');
  assert.equal(Fables.markKnown(s, CATALOG.games.map((g) => g.id)), true);
  assert.deepEqual(Fables.newGames(s, CATALOG, 'codefables'), []);
  assert.deepEqual(known(s).known, ['codefables', 'chordfables', 'vnvfables'], 'nothing known is lost');
});

test('a catalog that cannot be read, or a game without an https address, is never announced', () => {
  const s = Fables.memoryStorage();
  s.setItem('fables:family', JSON.stringify({ v: 1, known: [] }));
  for (const bad of [null, {}, { games: 'x' }, { games: [] }]) assert.deepEqual(Fables.newGames(s, bad, 'codefables'), [], JSON.stringify(bad));
  assert.deepEqual(Fables.newGames(s, { v: 1, games: [{ id: 'evil', name: 'Evil', url: 'javascript:alert(1)' }, { id: 'x' }] }, 'codefables'), []);
  assert.deepEqual(Fables.newGames(null, CATALOG, 'codefables'), [], 'no storage');
  s.setItem('fables:family', '{');
  assert.deepEqual(Fables.newGames(s, CATALOG, 'codefables'), [], 'an unreadable record starts afresh, as a first time');
});
