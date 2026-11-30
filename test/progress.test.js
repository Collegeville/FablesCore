'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../fables-core/fables.js');

const rec = (date, solved = true, track = 'daily') => ({ id: `${track}-${date}`, date, solved, track, attempts: 1, maxAttempts: 3 });

test('streaks count consecutive days whose daily puzzle was finished, solved or not', () => {
  const records = [rec('2026-11-20'), rec('2026-11-21', false), rec('2026-11-22')];
  assert.equal(F.currentStreak(records, '2026-11-23'), 3, 'not yet played today; a missed puzzle still counts');
  assert.equal(F.currentStreak([...records, rec('2026-11-23', false)], '2026-11-23'), 4);
  assert.equal(F.currentStreak(records, '2026-11-24'), 0, 'skipped a day');
});

test('a daily puzzle played late, from a shared link, does not fill in a past day', () => {
  const records = [rec('2026-11-21'), { ...rec('2026-11-22'), onTime: false }];
  assert.equal(F.currentStreak(records, '2026-11-23'), 0);
  assert.equal(F.maxStreak(records), 1);
});

test('unlimited puzzles never touch the streak', () => {
  const records = [rec('2026-11-21'), rec('2026-11-22', true, 'unlimited')];
  assert.equal(F.currentStreak(records, '2026-11-22'), 1);
  assert.equal(F.maxStreak(records), 1);
});

test('max streak and per-track stats', () => {
  const records = [rec('2026-11-01'), rec('2026-11-02'), rec('2026-11-03'), rec('2026-11-10'), rec('2026-11-11', false),
    { ...rec('2026-11-11', true, 'unlimited'), attempts: 2 }];
  assert.equal(F.maxStreak(records), 3);
  assert.equal(F.currentStreak(records, '2026-11-11'), 2, 'the unsolved 11th still extends the 10th');
  assert.deepEqual(F.trackStats(records, 'daily'), { played: 5, solved: 4, winRate: 80, distribution: { 1: 4 } });
  assert.deepEqual(F.trackStats(records, 'unlimited'), { played: 1, solved: 1, winRate: 100, distribution: { 2: 1 } });
});

test('the store records each puzzle once, namespaced per game', () => {
  const storage = F.memoryStorage();
  const a = F.createStore('alpha', storage);
  const b = F.createStore('beta', storage);
  assert.equal(a.record(rec('2026-11-23')), true);
  assert.equal(a.record({ ...rec('2026-11-23'), solved: false }), false, 'second record ignored');
  assert.equal(a.records()[0].solved, true);
  assert.equal(b.records().length, 0);
  assert.deepEqual([...a.solvedIds()], ['daily-2026-11-23']);
  a.saveState('p1', { answers: [2] });
  assert.deepEqual(a.loadState('p1'), { answers: [2] });
  assert.equal(a.settings().sound, false, 'sound is off by default');
});

test('migrations run once, in order, and keep existing progress', () => {
  const storage = F.memoryStorage();
  const v1 = F.createStore('game', storage);
  v1.record(rec('2026-11-22'));
  const seen = [];
  const migrations = [({ read, write }) => { seen.push('to v2'); write('records', read('records', {})); }];
  F.createStore('game', storage, migrations);
  const again = F.createStore('game', storage, migrations);
  assert.deepEqual(seen, ['to v2']);
  assert.equal(again.records().length, 1);
});

test('blocked storage falls back to memory without throwing', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} };
  const store = F.createStore('game', broken);
  assert.equal(store.record(rec('2026-11-23')), false);
  assert.deepEqual(store.records(), []);
});

test('daily stats leave out archive practice; unlimited counts everything', () => {
  const records = [rec('2026-11-20'), { ...rec('2026-11-19'), onTime: false }, { ...rec('2026-11-18', false), onTime: false }];
  assert.deepEqual(F.trackStats(records, 'daily'), { played: 1, solved: 1, winRate: 100, distribution: { 1: 1 } });
});

test('a player can export progress and import it on another device', () => {
  const phone = F.createStore('alpha', F.memoryStorage());
  phone.record(rec('2026-11-23'));
  phone.record({ ...rec('2026-11-24'), solved: false });
  phone.saveState('p1', { answers: [2, 3] });
  phone.saveSettings({ sound: true });
  const saved = JSON.parse(JSON.stringify(phone.exportData()));
  assert.equal(Object.keys(saved.records).length, 2);
  assert.deepEqual(saved.states, { p1: { answers: [2, 3] } });

  const laptop = F.createStore('alpha', F.memoryStorage());
  laptop.record({ ...rec('2026-11-23'), solved: false }); // missed here, solved on the phone
  laptop.saveState('p1', { answers: [2] });
  laptop.saveSettings({ sound: false });
  assert.deepEqual(laptop.importData(saved), { added: 1, upgraded: 1, inProgress: 1 });
  assert.equal(laptop.records().length, 2);
  assert.equal(laptop.records().find((r) => r.date === '2026-11-23').solved, true, 'solved wins');
  assert.deepEqual(laptop.loadState('p1'), { answers: [2, 3] }, 'the further-along game wins');
  assert.equal(laptop.settings().sound, false, "this device's settings win");
  assert.deepEqual(laptop.importData(saved), { added: 0, upgraded: 0, inProgress: 0 }, 'importing twice adds nothing');
  assert.throws(() => laptop.importData({ nope: 1 }), /not saved progress/);
  assert.throws(() => laptop.importData({ ...saved, schema: 99 }), /newer version/);
});

test('skills: solve rate by concept, with what is reliable, what needs work and the weakest', () => {
  const r = (concept, solved) => ({ id: `${concept}-${Math.random()}`, track: 'daily', concept, solved });
  const records = [r('loops', true), r('loops', true), r('loops', false), r('lists', false), r('lists', false), r('vars', true), r('vars', true), { id: 'x', solved: true }];
  const s = F.skillsOf(records, { loops: 'Loops' });
  assert.deepEqual(s.list.map((k) => [k.concept, k.label, k.solved, k.attempts]), [['vars', 'vars', 2, 2], ['loops', 'Loops', 2, 3], ['lists', 'lists', 0, 2]]);
  assert.deepEqual(s.reliable.map((k) => k.concept), ['vars']);
  assert.deepEqual(s.needsWork.map((k) => k.concept), ['lists']);
  assert.equal(s.weakest.concept, 'lists');
  assert.equal(F.skillsOf([]).weakest, null);
});
