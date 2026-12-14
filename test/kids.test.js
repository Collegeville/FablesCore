'use strict';
// The shared kids kit (fables-core/kids/) for the Young Learners games: the robots, their
// drawings, read-aloud without a browser, and the pure parts of the screens.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ROBOTS } = require('../fables-core/kids/robots.js');
const { robotSvg, named } = require('../fables-core/kids/robot.js');
const { speech, makeSpeech } = require('../fables-core/kids/speech.js');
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

test('read-aloud says math in words: minus, negative, plus, equals, times, divided by, brackets', () => {
  const said = (t) => speech.spoken(t);
  assert.equal(said('3x + 7 = 67'), '3 x plus 7 equals 67');
  assert.equal(said('x − 8 = 4'), 'x minus 8 equals 4');
  assert.equal(said('x = −4'), 'x equals negative 4');
  assert.equal(said('−7x + 1 = 22'), 'negative 7 x plus 1 equals 22');
  assert.equal(said('Divide both sides by −2'), 'Divide both sides by negative 2');
  assert.equal(said('That’s a sign slip: to undo − 8, add 8.'), 'That’s a sign slip: to undo minus 8, add 8.');
  assert.equal(said('5(x − 3) = 55'), '5 times, x minus 3, equals 55');
  assert.equal(said('Left side: −7 × (−3) + 1 = 22. ✓'), 'Left side: negative 7 times, negative 3, plus 1 equals 22.');
  assert.equal(said('x ÷ 4 = 5'), 'x divided by 4 equals 5');
  assert.equal(said('Yes! 4 rows of 3 is 4 × 3 = 12.'), 'Yes! 4 rows of 3 is 4 times 3 equals 12.');
  // Ordinary words are left alone.
  assert.equal(said('A step-by-step x-box, for ages 8-12 (or so).'), 'A step-by-step x-box, for ages 8-12 (or so).');
});

test('read-aloud pauses between sentences, and stopping ends the reading', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const heard = [];
  let speaking = null;
  const win = {
    SpeechSynthesisUtterance: function (text) { this.text = text; },
    speechSynthesis: { speak: (u) => { heard.push(u.text); speaking = u; }, cancel: () => { speaking = null; } },
  };
  const voice = makeSpeech(win);
  const finish = () => { const u = speaking; speaking = null; u.onend(); };
  assert.equal(voice.say('Let’s solve x − 8 = 4. The balance is level! Keep it that way.'), true);
  assert.deepEqual(heard, ['Let’s solve x minus 8 equals 4.']);
  finish();
  t.mock.timers.tick(voice.PAUSE_MS - 1);
  assert.equal(heard.length, 1, 'a pause before the next sentence');
  t.mock.timers.tick(1);
  assert.deepEqual(heard.slice(1), ['The balance is level!']);
  finish();
  voice.stop();
  t.mock.timers.tick(voice.PAUSE_MS * 2);
  assert.equal(heard.length, 2, 'nothing more after stop');
  // A new reading replaces the old one, and the old one's end doesn't start anything.
  voice.say('One. Two.');
  const old = speaking;
  voice.say('Three. Four.');
  old.onend();
  t.mock.timers.tick(voice.PAUSE_MS);
  assert.deepEqual(heard.slice(2), ['One.', 'Three.']);
  finish();
  t.mock.timers.tick(voice.PAUSE_MS);
  assert.deepEqual(heard.slice(4), ['Four.']);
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

// TeachFables issue #5: left to choose, a browser may read with a different voice each visit, and
// some blur words ("make" heard as "made"). Read-aloud picks one clear US English voice.
test('read-aloud chooses one clear US English voice, and never a novelty one', () => {
  const v = (name, lang = 'en-US', extra = {}) => ({ name, lang, localService: false, default: false, ...extra });
  const pick = (list) => speech.pickVoice(list)?.name ?? null;
  assert.equal(pick([]), null);
  assert.equal(pick([v('Thomas', 'fr-FR'), v('Daniel', 'en-GB')]), null, 'no US English voice: the browser default');
  assert.equal(pick([v('Zarvox'), v('Bells'), v('Fred')]), 'Fred', 'novelty voices are passed over');
  assert.equal(pick([v('Fred', 'en-US', { default: true }), v('Samantha')]), 'Samantha', 'a well-known clear voice');
  assert.equal(pick([v('Samantha'), v('Ava (Enhanced)')]), 'Ava (Enhanced)', 'high quality first');
  assert.equal(pick([v('Microsoft David'), v('Microsoft Aria Online (Natural) - English (United States)')]), 'Microsoft Aria Online (Natural) - English (United States)');
  assert.equal(pick([v('Fred'), v('Alex', 'en_US', { localService: true })]), 'Alex', 'on the device, and en_US counts');
  // say() sets it on every sentence.
  const heard = [];
  const win = {
    SpeechSynthesisUtterance: function (text) { this.text = text; },
    speechSynthesis: { getVoices: () => [v('Bells'), v('Samantha')], addEventListener() {}, speak: (u) => heard.push(u), cancel() {} },
  };
  makeSpeech(win).say('Hello.');
  assert.equal(heard[0].voice.name, 'Samantha');
});
