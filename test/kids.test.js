'use strict';
// The shared kids kit (fables-core/kids/) for the Young Learners games: the robots, their
// drawings, read-aloud without a browser, and the pure parts of the screens.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ROBOTS } = require('../fables-core/kids/robots.js');
const { robotSvg, named } = require('../fables-core/kids/robot.js');
const { speech } = require('../fables-core/kids/speech.js');
const { moodOf, levelFor, checkAgainst } = require('../fables-core/kids/kit.js');

test('four robots, each with a name, colors and a chest mark', () => {
  assert.deepEqual(ROBOTS.map((r) => r.name), ['Pip', 'Bolt', 'Beep', 'Tinker']);
  for (const r of ROBOTS) for (const k of ['head', 'body', 'ears', 'dot']) assert.match(r[k], /^#[0-9a-f]{6}$/i, `${r.name} ${k}`);
});

test('every robot draws in every mood, labeled or decorative', () => {
  for (const r of ROBOTS) for (const mood of ['happy', 'think', 'oops', 'proud']) {
    const s = robotSvg(r, mood, `${r.name} the robot`);
    assert.match(s, /^<svg[^>]*role="img" aria-label="\w+ the robot"/);
    assert.ok(s.includes(`mood-${mood}`));
  }
  assert.match(robotSvg(ROBOTS[0]), /aria-hidden="true"/);
});

test('{R} becomes the robot name', () => {
  assert.equal(named('Is {R} right? {R} thinks so.', ROBOTS[1]), 'Is Bolt right? Bolt thinks so.');
});

test('read-aloud is quietly off where there is no browser voice', () => {
  assert.equal(speech.can, false);
  assert.equal(speech.say('hello'), false);
  assert.equal(speech.sayIfAllowed('hello'), false);
});

test('the robot looks thoughtful, then worried after a miss, then proud or happy', () => {
  assert.equal(moodOf({ answers: [], done: false }), 'think');
  assert.equal(moodOf({ answers: [1], done: false }), 'oops');
  assert.equal(moodOf({ answers: [1], done: true, solved: true }), 'proud');
  assert.equal(moodOf({ answers: [1, 2], done: true, solved: true }), 'happy');
  assert.equal(moodOf({ answers: [1, 2], done: true, solved: false }), 'oops');
});

test('a puzzle is played at its own level, or the level it was started at', () => {
  assert.equal(levelFor({ big: {} }, [], 'early'), 'big');
  assert.equal(levelFor({ early: {}, big: {} }, [], 'early'), 'early');
  assert.equal(levelFor({ early: {}, big: {} }, [{ lvl: 'big' }], 'early'), 'big');
  assert.equal(levelFor({ early: {}, big: {} }, [], null), null);
});

test('answers are checked at the level played, and can be lists', () => {
  const check = checkAgainst((p, d) => d.answer);
  const p = { early: { answer: 1 }, big: { answer: ['up', 'right'] } };
  assert.equal(check(p, { lvl: 'early', v: 1 }).correct, true);
  assert.equal(check(p, { lvl: 'big', v: 1 }).correct, false);
  assert.deepEqual(check(p, { lvl: 'big', v: ['up', 'right'] }), { correct: true, mark: 'hit' });
});
