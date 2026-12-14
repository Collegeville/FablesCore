'use strict';
// My daily list (issue #49): the Games page writes the player's list under fables:list, and each
// game reads it, with that game's own records, to point to the next game after today's puzzle,
// or to skip a game for the day.
// The Games page (collegeville.github.io, games.html) keeps its own copy of this format and of
// playedToday; this test pins both, so change them together.
const test = require('node:test');
const assert = require('node:assert/strict');
const Fables = require('../fables-core/fables.js');

const DAY = '2026-12-07';
const game = (id, name) => ({ id, name, url: `https://collegeville.github.io/${name}/` });
const LIST = [game('codefables', 'CodeFables'), game('vnvfables', 'VnVFables'), game('earfables', 'EarFables')];

function storageWith(list, records = {}) {
  const s = Fables.memoryStorage();
  if (list !== undefined) s.setItem(Fables.LIST_KEY, typeof list === 'string' ? list : JSON.stringify(list));
  for (const [id, recs] of Object.entries(records)) s.setItem(`fables:${id}:records`, JSON.stringify(Object.fromEntries(recs.map((r) => [r.id, r]))));
  return s;
}
const single = (date, extra = {}) => ({ id: `p-${date}`, track: 'daily', date, solved: true, ...extra });
const part = (date, letter, parts = 3) => ({ id: `d-${date}${letter}`, track: 'daily', date, set: `d-${date}`, part: letter, parts, solved: false });

test('the list is read under fables:list, version 1, and anything else means no list', () => {
  assert.equal(Fables.LIST_KEY, 'fables:list');
  assert.deepEqual(Fables.dailyList(storageWith({ v: 1, games: LIST, offered: ['codefables'] })), { games: LIST, offered: ['codefables'], skipped: null });
  assert.deepEqual(Fables.dailyList(storageWith({ v: 1, games: LIST, skipped: { date: DAY, ids: ['earfables'] } })).skipped, { date: DAY, ids: ['earfables'] });
  assert.deepEqual(Fables.dailyList(storageWith({ v: 1, games: LIST })).offered, []);
  for (const bad of [undefined, 'not json', { v: 2, games: LIST }, { v: 1 }, { v: 1, games: [] }, { v: 1, games: [{ id: 'x' }] }]) {
    assert.equal(Fables.dailyList(storageWith(bad)), null, JSON.stringify(bad));
  }
  assert.equal(Fables.dailyList(null), null);
});

test('a game is played today once its daily puzzle, or every part of a multi-part day, is recorded', () => {
  assert.equal(Fables.playedToday(storageWith(undefined, { codefables: [single(DAY)] }), 'codefables', DAY), true);
  assert.equal(Fables.playedToday(storageWith(undefined, { codefables: [single(DAY, { solved: false })] }), 'codefables', DAY), true, 'a miss still finishes the day');
  assert.equal(Fables.playedToday(storageWith(undefined, { codefables: [single('2026-12-06')] }), 'codefables', DAY), false, 'yesterday is not today');
  assert.equal(Fables.playedToday(storageWith(undefined, { codefables: [{ ...single(DAY), track: 'unlimited' }] }), 'codefables', DAY), false, 'Unlimited does not count');
  assert.equal(Fables.playedToday(storageWith(undefined, { vnvfables: [part(DAY, 'a'), part(DAY, 'b')] }), 'vnvfables', DAY), false, 'two of three parts');
  assert.equal(Fables.playedToday(storageWith(undefined, { vnvfables: [part(DAY, 'a'), part(DAY, 'b'), part(DAY, 'c')] }), 'vnvfables', DAY), true);
  assert.equal(Fables.playedToday(storageWith(), 'earfables', DAY), false);
  const broken = Fables.memoryStorage();
  broken.setItem('fables:codefables:records', '{');
  assert.equal(Fables.playedToday(broken, 'codefables', DAY), false);
});

test('the next game is the first one after this game not yet played today; none means the list is done', () => {
  const list = { v: 1, games: LIST };
  assert.equal(Fables.nextInList(storageWith(list), 'scalefables', DAY), null, 'not on the list');
  assert.equal(Fables.nextInList(storageWith(), 'codefables', DAY), null, 'no list');
  assert.deepEqual(Fables.nextInList(storageWith(list), 'codefables', DAY), { at: 0, count: 3, next: LIST[1] });
  assert.deepEqual(Fables.nextInList(storageWith(list, { vnvfables: [part(DAY, 'a'), part(DAY, 'b'), part(DAY, 'c')] }), 'codefables', DAY), { at: 0, count: 3, next: LIST[2] }, 'a game already played is passed over');
  assert.deepEqual(Fables.nextInList(storageWith(list), 'earfables', DAY), { at: 2, count: 3, next: null }, 'the last game');
  assert.deepEqual(Fables.nextInList(storageWith(list, { earfables: [single(DAY)] }), 'vnvfables', DAY), { at: 1, count: 3, next: null }, 'everything after is played');
});

test('a skipped game counts as done for today only, and skipping keeps the rest of the list', () => {
  const s = storageWith({ v: 1, games: LIST, offered: ['codefables'] });
  assert.equal(Fables.skipInList(s, 'vnvfables', DAY), true);
  assert.equal(Fables.skipInList(s, 'vnvfables', DAY), true, 'twice is the same as once');
  assert.deepEqual(JSON.parse(s.getItem('fables:list')), { v: 1, games: LIST, offered: ['codefables'], skipped: { date: DAY, ids: ['vnvfables'] } });
  assert.deepEqual(Fables.nextInList(s, 'codefables', DAY).next, LIST[2], 'the skipped game is passed over');
  assert.deepEqual(Fables.nextInList(s, 'codefables', '2026-12-08').next, LIST[1], 'the next day it is back');
  Fables.skipInList(s, 'earfables', '2026-12-08');
  assert.deepEqual(Fables.dailyList(s).skipped, { date: '2026-12-08', ids: ['earfables'] }, 'a new day starts a new skip list');
  assert.equal(Fables.skipInList(Fables.memoryStorage(), 'codefables', DAY), false, 'no list, nothing to skip');
});

// CatchFables issue #7: a Young Learners game keeps each child's records under
// fables:<game>@<player>:records, so the list must read those, or a kids game never counts as
// played and the list keeps sending the child back to it.
test('a Young Learners game counts as played from the child’s own records', () => {
  const recs = (list) => JSON.stringify(Object.fromEntries(list.map((r) => [r.id, r])));
  const kidsList = [game('catchfables', 'CatchFables'), game('teachfables', 'TeachFables'), game('codefables', 'CodeFables')];
  const s = storageWith({ v: 1, games: kidsList });
  s.setItem('fables:catchfables@fox123:records', recs([part(DAY, 'a'), part(DAY, 'b'), part(DAY, 'c')]));
  s.setItem('fables:teachfables@fox123:records', recs([single(DAY)]));
  assert.equal(Fables.playedToday(s, 'catchfables', DAY, 'fox123'), true, 'the child named');
  assert.equal(Fables.playedToday(s, 'catchfables', DAY, 'owl456'), false, 'another child has not played');
  assert.equal(Fables.playedToday(s, 'catchfables', DAY), false, 'no child named and none current');
  s.setItem(Fables.kids.CURRENT_KEY, JSON.stringify('fox123'));
  assert.equal(Fables.playedToday(s, 'catchfables', DAY), true, 'the device’s current child, as the Today page reads it');
  assert.deepEqual(Fables.nextInList(s, 'catchfables', DAY, 'fox123'), { at: 0, count: 3, next: kidsList[2] }, 'TeachFables, played by this child, is passed over');
  assert.deepEqual(Fables.nextInList(s, 'catchfables', DAY, 'owl456'), { at: 0, count: 3, next: kidsList[1] }, 'but not for a child who has not played it');
  s.setItem('fables:codefables:records', recs([single(DAY)]));
  assert.equal(Fables.playedToday(s, 'codefables', DAY, 'fox123'), true, 'a grown-up game’s plain records still count');
});
