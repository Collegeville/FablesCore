'use strict';
// My Fables: saving and moving every game's progress at once (Fables.profile), and My level.
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../fables-core/fables.js');

const DAY = 86400000;
const rec = (id, date, solved = true, track = 'daily') => ({ id, serial: 1, track, date, onTime: true, solved, attempts: 1, maxAttempts: 2 });

// Two games' worth of play, a daily list and known games, on one device.
function playedDevice() {
  const storage = F.memoryStorage();
  const code = F.createStore('codefables', storage);
  code.record(rec('cf-d-0001', '2026-12-01'));
  code.record(rec('cf-d-0002', '2026-12-02', false));
  code.saveState('cf-d-0003', { answers: [1], marks: ['miss'] });
  code.saveSettings({ sound: true, myLevel: 2 });
  const scale = F.createStore('scalefables', storage);
  scale.record(rec('sf-d-0001', '2026-12-03'));
  storage.setItem(F.LIST_KEY, JSON.stringify({ v: 1, games: [{ id: 'codefables', name: 'CodeFables', url: 'https://collegeville.github.io/CodeFables/' }], offered: ['codefables'] }));
  F.markKnown(storage, ['codefables', 'scalefables']);
  return storage;
}

test('a profile holds every game with results or settings, the list and the known games', () => {
  const storage = playedDevice();
  F.createStore('earfables', storage); // opened once, nothing played: not worth saving
  const p = F.profile.exportAll(storage, ['codefables', 'scalefables', 'earfables', 'datafables']);
  assert.equal(p.format, 'fables-profile');
  assert.equal(p.v, 1);
  assert.deepEqual(Object.keys(p.games).sort(), ['codefables', 'scalefables']);
  assert.equal(Object.keys(p.games.codefables.records).length, 2);
  assert.deepEqual(p.games.codefables.states, { 'cf-d-0003': { answers: [1], marks: ['miss'] } });
  assert.equal(p.list.games[0].id, 'codefables');
  assert.deepEqual(p.family.known, ['codefables', 'scalefables']);
});

test('a game missing from the catalog is still saved, so a retired or renamed game is not lost', () => {
  const storage = playedDevice();
  F.createStore('oldfables', storage).record(rec('of-d-0001', '2026-11-20'));
  const p = F.profile.exportAll(storage, ['codefables']);
  assert.ok(p.games.oldfables, 'oldfables is saved');
  assert.ok(p.games.scalefables, 'scalefables is saved');
  storage.setItem(F.profile.KEYS.saved, '1');
  assert.ok(!('profile' in F.profile.exportAll(storage, []).games), 'fables:profile:… is not a game');
});

test('export then import round trip across two games: an empty device gets everything back', () => {
  const p = F.profile.exportAll(playedDevice(), ['codefables', 'scalefables']);
  const fresh = F.memoryStorage();
  const r = F.profile.importAll(fresh, JSON.parse(JSON.stringify(p)));
  assert.deepEqual(r.games.codefables, { added: 2, upgraded: 0, inProgress: 1 });
  assert.deepEqual(r.games.scalefables, { added: 1, upgraded: 0, inProgress: 0 });
  assert.equal(r.list, true);
  assert.equal(r.family, true);
  const again = F.profile.exportAll(fresh, ['codefables', 'scalefables']);
  assert.deepEqual(again.games, p.games);
  assert.deepEqual(again.list, p.list);
  assert.deepEqual(F.createStore('codefables', fresh).settings(), { sound: true, myLevel: 2 }, 'My level travels with the settings');
});

test('importing never turns a solved puzzle unsolved, and only upgrades unsolved ones', () => {
  const storage = playedDevice();
  const other = F.memoryStorage();
  const o = F.createStore('codefables', other);
  o.record(rec('cf-d-0001', '2026-12-01', false)); // unsolved there, solved here
  o.record(rec('cf-d-0002', '2026-12-02', true)); // solved there, unsolved here
  const r = F.profile.importAll(storage, F.profile.exportAll(other));
  assert.deepEqual(r.games.codefables, { added: 0, upgraded: 1, inProgress: 0 });
  const records = Object.fromEntries(F.createStore('codefables', storage).records().map((x) => [x.id, x.solved]));
  assert.deepEqual(records, { 'cf-d-0001': true, 'cf-d-0002': true });
});

test('the daily list is restored only on a device without one; known games merge', () => {
  const storage = playedDevice();
  const mine = storage.getItem(F.LIST_KEY);
  const incoming = F.profile.exportAll(playedDevice());
  incoming.list = { v: 1, games: [{ id: 'earfables', name: 'EarFables', url: 'https://collegeville.github.io/EarFables/' }], offered: [] };
  incoming.family = { v: 1, known: ['earfables'] };
  const r = F.profile.importAll(storage, incoming);
  assert.equal(r.list, false);
  assert.equal(storage.getItem(F.LIST_KEY), mine, 'this device keeps its own list');
  assert.deepEqual(JSON.parse(storage.getItem(F.FAMILY_KEY)).known.sort(), ['codefables', 'earfables', 'scalefables']);
});

test('a file from a newer schema is refused for that game, and the others still import', () => {
  const p = F.profile.exportAll(playedDevice());
  p.games.codefables.schema = 99;
  const fresh = F.memoryStorage();
  const r = F.profile.importAll(fresh, p);
  assert.match(r.games.codefables.error, /newer version/);
  assert.deepEqual(r.games.scalefables, { added: 1, upgraded: 0, inProgress: 0 });
});

test('a file that is not a profile is refused with a plain message', () => {
  for (const bad of [null, {}, { format: 'fables-profile', v: 2, games: {} }, { format: 'something', v: 1, games: {} }, { format: 'fables-profile', v: 1, games: [] }]) {
    assert.throws(() => F.profile.importAll(F.memoryStorage(), bad), { message: 'That isn’t a saved Fables profile.' });
  }
});

test('one game’s saved progress (a fables-progress file) still imports into that game', () => {
  const one = F.createStore('codefables', playedDevice()).exportData();
  const file = { format: 'fables-progress', game: 'codefables', exportedAt: '2026-12-08T00:00:00Z', data: one };
  const fresh = F.memoryStorage();
  assert.deepEqual(F.profile.summary(file), [{ id: 'codefables', results: 2 }]);
  const r = F.profile.importAll(fresh, file);
  assert.deepEqual(r.games, { codefables: { added: 2, upgraded: 0, inProgress: 1 } });
  assert.equal(r.list, false);
});

test('a wrapped store, like DataFables’ (which also takes its legacy files), still gets its wrapper', () => {
  const storage = F.memoryStorage();
  const core = F.createStore('datafables', storage);
  let wrapped = 0;
  const legacy = (data) => (data.legacy ? { records: { 'df-1': rec('df-1', '2026-11-12') } } : data);
  const store = { ...core, importData: (data) => { wrapped++; return core.importData(legacy(data)); } };
  const file = { format: 'fables-profile', v: 1, games: { datafables: { legacy: true } } };
  const r = F.profile.importAll(storage, file, { stores: { datafables: store } });
  assert.equal(wrapped, 1);
  assert.deepEqual(r.games.datafables, { added: 1, upgraded: 0, inProgress: 0 });
});

test('pack and unpack give back the same profile; a damaged link is refused', async () => {
  const p = F.profile.exportAll(playedDevice(), ['codefables', 'scalefables']);
  const packed = await F.profile.pack(p);
  assert.match(packed, /^[A-Za-z0-9_-]+$/, 'URL-safe');
  assert.ok(packed.length < JSON.stringify(p).length, 'smaller than the JSON');
  assert.deepEqual(await F.profile.unpack(packed), p);
  assert.deepEqual(await F.profile.unpack(`https://collegeville.github.io/games/today/#import=${packed}`), p, 'a whole link works too');
  await assert.rejects(F.profile.unpack(packed.slice(0, packed.length / 2)), { message: F.profile.BAD_LINK });
  await assert.rejects(F.profile.unpack('not a link!'), { message: F.profile.BAD_LINK });
});

test('the monthly reminder: only with results, 30 days after the last save (or the first result), hidden 30 days when dismissed', () => {
  const now = Date.UTC(2026, 11, 8);
  assert.equal(F.profile.shouldRemind(F.memoryStorage(), now), false, 'no results, no reminder');
  const storage = playedDevice();
  assert.equal(F.profile.lastSaved(storage), null);
  assert.equal(F.profile.firstPlayed(storage), Date.UTC(2026, 11, 1));
  assert.equal(F.profile.shouldRemind(storage, now), false, 'never saved, but only a week of play: not yet');
  assert.equal(F.profile.shouldRemind(storage, Date.UTC(2027, 0, 5)), true, 'never saved, and over 30 days since the first result');
  F.profile.markSaved(storage, now - 10 * DAY);
  assert.equal(F.profile.shouldRemind(storage, now), false);
  F.profile.markSaved(storage, now - 31 * DAY);
  assert.equal(F.profile.shouldRemind(storage, now), true);
  F.profile.dismissReminder(storage, now);
  assert.equal(F.profile.shouldRemind(storage, now + 29 * DAY), false);
  assert.equal(F.profile.shouldRemind(storage, now + 31 * DAY), true);
});

test('the home-screen note: from the third day played in any game, never once dismissed or in the app', () => {
  const storage = F.memoryStorage();
  const code = F.createStore('codefables', storage);
  code.record(rec('cf-d-0001', '2026-12-01'));
  code.record(rec('cf-u-0001', '2026-12-01', true, 'unlimited'));
  F.createStore('scalefables', storage).record(rec('sf-d-0001', '2026-12-01'));
  code.record(rec('cf-d-0002', '2026-12-02'));
  assert.equal(F.profile.playedDays(storage), 2);
  assert.equal(F.profile.shouldOfferInstall(storage), false);
  F.createStore('scalefables', storage).record(rec('sf-d-0002', '2026-12-03', false));
  assert.equal(F.profile.playedDays(storage), 3);
  assert.equal(F.profile.shouldOfferInstall(storage), true);
  assert.equal(F.profile.shouldOfferInstall(storage, { standalone: true }), false);
  F.profile.dismissInstall(storage);
  assert.equal(F.profile.shouldOfferInstall(storage), false);
  assert.equal(F.profile.isStandalone({ matchMedia: () => ({ matches: true }) }), true);
  assert.equal(F.profile.isStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true);
  assert.equal(F.profile.isStandalone({ matchMedia: () => ({ matches: false }), navigator: {} }), false);
});

test('My level is saved and restored with the settings, and only a real level counts', () => {
  const storage = F.memoryStorage();
  const s = F.createStore('codefables', storage);
  s.saveSettings({ ...s.settings(), myLevel: 3 });
  assert.equal(F.createStore('codefables', storage).settings().myLevel, 3);
  assert.equal(F.myLevelOf(s.settings(), [1, 2, 3]), 3);
  assert.equal(F.myLevelOf(s.settings(), [1, 2]), null, 'a level the game no longer has is ignored');
  assert.equal(F.myLevelOf({ sound: true }, [1, 2, 3]), null);
});

test('Unlimited opens in Pick at my level; without one, as before', () => {
  assert.deepEqual(F.unlimitedStart({ myLevel: 2, storedMode: 'run', defaultMode: 'run' }), { mode: 'pick', level: 2 });
  assert.deepEqual(F.unlimitedStart({ myLevel: null, storedMode: 'run', defaultMode: 'pick' }), { mode: 'run', level: null });
  assert.deepEqual(F.unlimitedStart({ myLevel: null, storedMode: null, defaultMode: 'run' }), { mode: 'run', level: null });
});

test('One more at your level: after a daily puzzle with a level set, and only while one is unsolved', () => {
  const list = [1, 2, 3, 4].map((n) => ({ id: `u${n}`, serial: n, level: n <= 2 ? 1 : 2 }));
  const none = new Set();
  assert.equal(F.oneMoreAtLevel(list, none, { track: 'daily', myLevel: 2 }).id, 'u3');
  assert.equal(F.oneMoreAtLevel(list, new Set(['u3']), { track: 'daily', myLevel: 2 }).id, 'u4');
  assert.equal(F.oneMoreAtLevel(list, new Set(['u3', 'u4']), { track: 'daily', myLevel: 2 }), null, 'all solved: no button');
  assert.equal(F.oneMoreAtLevel(list, none, { track: 'daily', myLevel: null }), null, 'no level set: no button');
  assert.equal(F.oneMoreAtLevel(list, none, { track: 'unlimited', myLevel: 2 }), null, 'not after an Unlimited puzzle');
  assert.equal(F.oneMoreAtLevel(list, none, { track: 'daily', myLevel: 5 }), null, 'no puzzles at that level');
});
