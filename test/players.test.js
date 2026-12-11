'use strict';
// Players for the Young Learners games (Fables.kids and createStore's `player`): separate progress
// per child, one list shared across games, migration with nothing lost, save and load, removal.
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../fables-core/fables.js');

const rec = (id, solved = true) => ({ id, serial: 1, track: 'daily', date: '2026-12-10', onTime: true, solved, attempts: 1, maxAttempts: 2 });
const GAMES = ['catchfables', 'teachfables', 'fairfables'];

test('two players in one game keep separate stars, records and states; switching loses nothing', () => {
  const storage = F.memoryStorage();
  const fox = F.kids.add(storage, { picture: 'fox', color: 'teal', level: 1 });
  const owl = F.kids.add(storage, { picture: 'owl', color: 'gold', level: 2 });
  const a = F.createStore('catchfables', storage, [], { player: fox.id });
  const b = F.createStore('catchfables', storage, [], { player: owl.id });
  a.record(rec('catch-d-0001a'));
  a.saveState('catch-d-0001b', { answers: [{ lvl: 'early', v: 1 }], marks: ['miss'] });
  b.record(rec('catch-d-0001a', false));
  b.saveSettings({ readAloud: false });
  // Back and forth: each sees only their own.
  for (let i = 0; i < 3; i++) {
    const again = F.createStore('catchfables', storage, [], { player: fox.id });
    assert.equal(again.records().length, 1);
    assert.equal(again.records()[0].solved, true);
    assert.ok(again.loadState('catch-d-0001b'));
    assert.equal(again.settings().readAloud, undefined);
    const other = F.createStore('catchfables', storage, [], { player: owl.id });
    assert.equal(other.records()[0].solved, false);
    assert.equal(other.loadState('catch-d-0001b'), null);
    assert.equal(other.settings().readAloud, false);
  }
});

test('a player added in one game is there in every other, with the same picture, color and level', () => {
  const storage = F.memoryStorage();
  F.kids.add(storage, { picture: 'rocket', color: 'coral', level: 2, nickname: 'Ace' });
  // Another game on the same site reads the same storage.
  const list = F.kids.players(storage);
  assert.equal(list.length, 1);
  assert.deepEqual({ picture: list[0].picture, color: list[0].color, level: list[0].level, nickname: list[0].nickname }, { picture: 'rocket', color: 'coral', level: 2, nickname: 'Ace' });
  F.createStore('teachfables', storage, [], { player: list[0].id }).record(rec('teach-d-0001a'));
  assert.equal(F.createStore('catchfables', storage, [], { player: list[0].id }).records().length, 0, 'stars stay per game');
});

test('pictures are unique on a device, and there are at most 8 players', () => {
  const storage = F.memoryStorage();
  F.kids.add(storage, { picture: 'fox', color: 'teal' });
  assert.throws(() => F.kids.add(storage, { picture: 'fox', color: 'gold' }), /taken/);
  for (const p of ['owl', 'cat', 'fish', 'star', 'moon', 'sun', 'tree']) F.kids.add(storage, { picture: p, color: 'teal' });
  assert.equal(F.kids.players(storage).length, 8);
  assert.throws(() => F.kids.add(storage, { picture: 'kite', color: 'teal' }), /up to 8/);
});

// Single-player data, as the three games keep it today.
function oldDevice() {
  const storage = F.memoryStorage();
  const catchS = F.createStore('catchfables', storage);
  catchS.record(rec('catch-d-0001a'));
  catchS.record(rec('catch-d-0002a', false));
  catchS.saveSettings({ myLevel: 2, readAloud: true });
  const teach = F.createStore('teachfables', storage);
  teach.record(rec('teach-d-0001a'));
  teach.saveState('teach-d-0001b', { answers: [{ lvl: 'big', v: [0] }], marks: ['miss'] });
  const fair = F.createStore('fairfables', storage);
  fair.record(rec('fair-d-0001a'));
  return storage;
}
const plainKeys = (storage, game) => {
  const out = [];
  for (let i = 0; i < storage.length; i++) if (storage.key(i).startsWith(`fables:${game}:`) && !storage.key(i).endsWith(':schema')) out.push(storage.key(i));
  return out;
};

test('migration: every game\'s single-player data ends up under one player, nothing lost, whichever loads first', () => {
  for (const order of [GAMES, [...GAMES].reverse(), ['teachfables', 'catchfables', 'fairfables']]) {
    const storage = oldDevice();
    for (const g of order) F.kids.migrate(storage, g, { picture: 'fox', color: 'teal' });
    const list = F.kids.players(storage);
    assert.equal(list.length, 1, `one player (${order})`);
    const p = list[0];
    for (const g of GAMES) assert.deepEqual(plainKeys(storage, g), [], `${g}'s old keys moved`);
    const c = F.createStore('catchfables', storage, [], { player: p.id });
    assert.equal(c.records().length, 2);
    assert.equal(c.settings().readAloud, true);
    const t = F.createStore('teachfables', storage, [], { player: p.id });
    assert.equal(t.records().length, 1);
    assert.ok(t.loadState('teach-d-0001b'));
    assert.equal(F.createStore('fairfables', storage, [], { player: p.id }).records().length, 1);
    // Running it again changes nothing.
    for (const g of GAMES) F.kids.migrate(storage, g, { picture: 'fox', color: 'teal' });
    assert.equal(F.kids.players(storage).length, 1);
    assert.equal(F.createStore('catchfables', storage, [], { player: p.id }).records().length, 2);
  }
  // Player 1's level comes from the first game to migrate that had one.
  const s = oldDevice();
  F.kids.migrate(s, 'catchfables', { picture: 'fox', color: 'teal' });
  assert.equal(F.kids.players(s)[0].level, 2);
  assert.ok(s.getItem(F.kids.SCHEMA_KEY), 'the list has a schema number');
  // A device with nothing to migrate gets no player.
  const empty = F.memoryStorage();
  assert.equal(F.kids.migrate(empty, 'catchfables', { picture: 'fox', color: 'teal' }), null);
  assert.equal(F.kids.players(empty).length, 0);
});

test('save then load on a fresh device restores every player and their progress; loading twice adds nothing', () => {
  const storage = F.memoryStorage();
  const fox = F.kids.add(storage, { picture: 'fox', color: 'teal', level: 1, nickname: 'Max' });
  const owl = F.kids.add(storage, { picture: 'owl', color: 'gold', level: 2 });
  F.createStore('catchfables', storage, [], { player: fox.id }).record(rec('catch-d-0001a'));
  F.createStore('catchfables', storage, [], { player: owl.id }).record(rec('catch-d-0001a', false));
  F.createStore('catchfables', storage, [], { player: owl.id }).record(rec('catch-d-0002a'));
  const saved = JSON.parse(JSON.stringify(F.createStore('catchfables', storage).exportData()));
  assert.equal(saved.players.length, 2);

  const fresh = F.memoryStorage();
  const r = F.createStore('catchfables', fresh).importData(saved);
  assert.equal(r.added, 3);
  const list = F.kids.players(fresh);
  assert.deepEqual(list.map((p) => [p.picture, p.level, p.nickname ?? null]).sort(), [['fox', 1, 'Max'], ['owl', 2, null]]);
  const byPic = (pic) => F.createStore('catchfables', fresh, [], { player: list.find((p) => p.picture === pic).id });
  assert.equal(byPic('fox').records().length, 1);
  assert.equal(byPic('owl').records().length, 2);
  const again = F.createStore('catchfables', fresh).importData(saved);
  assert.equal(again.added, 0);
  assert.equal(F.kids.players(fresh).length, 2, 'a loaded player with the same picture is matched, not duplicated');

  // The whole My Fables profile carries the kids games too.
  const profile = F.profile.exportAll(storage, ['catchfables']);
  assert.ok(profile.games.catchfables.byPlayer);
  assert.equal(F.profile.summary(profile).find((g) => g.id === 'catchfables').results, 3);
  const other = F.memoryStorage();
  F.profile.importAll(other, profile);
  assert.equal(F.kids.players(other).length, 2);
});

test('removing a player removes only their data, in every game', () => {
  const storage = F.memoryStorage();
  const fox = F.kids.add(storage, { picture: 'fox', color: 'teal' });
  const owl = F.kids.add(storage, { picture: 'owl', color: 'gold' });
  for (const g of GAMES) {
    F.createStore(g, storage, [], { player: fox.id }).record(rec(`${g}-1`));
    F.createStore(g, storage, [], { player: owl.id }).record(rec(`${g}-1`));
  }
  F.createStore('codefables', storage).record(rec('cf-d-0001'));
  F.kids.setCurrent(storage, fox.id);
  F.kids.remove(storage, fox.id);
  assert.deepEqual(F.kids.players(storage).map((p) => p.picture), ['owl']);
  for (const g of GAMES) {
    assert.equal(F.createStore(g, storage, [], { player: fox.id }).records().length, 0);
    assert.equal(F.createStore(g, storage, [], { player: owl.id }).records().length, 1);
  }
  assert.equal(F.createStore('codefables', storage).records().length, 1, 'a grown-up game is untouched');
  assert.equal(F.kids.current(storage), null);
});

test('a grown-up game\'s keys and export are exactly as before', () => {
  const storage = F.memoryStorage();
  const s = F.createStore('codefables', storage);
  s.record(rec('cf-d-0001'));
  assert.ok(storage.getItem('fables:codefables:records'));
  assert.equal(s.player, null);
  assert.deepEqual(Object.keys(s.exportData()).sort(), ['records', 'schema', 'settings', 'states']);
});
