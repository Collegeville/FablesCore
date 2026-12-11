'use strict';
// The puzzle review tool's own logic (tools/review): flag rules, answer keys, hashing. No browser
// and no API calls: rendering and the models are exercised by a dry run and the pilot.
const test = require('node:test');
const assert = require('node:assert/strict');
const { flagsFor } = require('../tools/review/report.js');
const { answerKey, authorNotes, hash, record } = require('../tools/review/catalog.js');
const { BlindSchema, ReviewSchema } = require('../tools/review/prompts.js');

const blindOut = (over = {}) => ({ answer: '7', confidence: 0.95, reasoning: 'r', assumptions: [], runner_up: null, ambiguity: null, ...over });
const pass = { result: 'pass', evidence: 'ok' };
const reviewOut = (over = {}) => ({
  blind_matches_key: [true, true], blind_runs_agree: true, solution_depends_on_unstated_assumption: false,
  checklist: { one_defensible_answer: pass, terms_defined: pass, facts_correct: pass, explanation_beats_runner_up: pass, distractors_wrong_for_reason: pass, assumptions_stated_or_standard: pass },
  suggested_fix: null, ...over,
});
const blind = (a = {}, b = {}) => [{ output: blindOut(a) }, { output: blindOut(b) }];

test('a clean puzzle is not flagged', () => {
  assert.deepEqual(flagsFor(blind(), { output: reviewOut() }), { flagged: false, severity: null, reasons: [] });
});

test('each rule in the spec flags, at its severity', () => {
  const sev = (b, r) => flagsFor(b, { output: reviewOut(r) }).severity;
  assert.equal(sev(blind(), { blind_matches_key: [true, false] }), 1, 'a blind run picks another answer');
  assert.equal(sev(blind(), { blind_runs_agree: false }), 2, 'the blind runs disagree');
  assert.equal(sev(blind(), { solution_depends_on_unstated_assumption: true }), 3, 'an unstated assumption');
  assert.equal(sev(blind({ confidence: 0.7 }), {}), 2, 'low confidence');
  assert.equal(sev(blind({}, { runner_up: { answer: '8', why: 'w', defensible: true } }), {}), 2, 'a defensible runner-up');
  assert.equal(flagsFor(blind({}, { runner_up: { answer: '8', why: 'w', defensible: false } }), { output: reviewOut() }).flagged, false, 'an indefensible runner-up is fine');
  for (const [item, want] of [['one_defensible_answer', 2], ['terms_defined', 3], ['facts_correct', 1], ['explanation_beats_runner_up', 4], ['distractors_wrong_for_reason', 4], ['assumptions_stated_or_standard', 3]]) {
    const checklist = { ...reviewOut().checklist, [item]: { result: 'unsure', evidence: 'e' } };
    assert.equal(sev(blind(), { checklist }), want, item);
  }
  assert.equal(flagsFor([{ error: 'declined' }, { output: blindOut() }], { output: reviewOut() }).flagged, true, 'a run with no answer');
});

test('answer keys: the right choice, a stored answer, or the kids level the game opened at', () => {
  assert.equal(answerKey({ choices: ['7', '8'], answer: 1 }).text, '8');
  assert.equal(answerKey({ answer: { type: 'duplicate_row' } }).text, '{"type":"duplicate_row"}');
  const kid = { early: { real: true, say: 's', why: 'w' }, big: { real: false, say: 's' } };
  assert.match(answerKey(kid, 'Early reader\nTinker says:').text, /^Early reader version: \{"real":true\}/);
  assert.match(answerKey(kid, 'Big kid\nTinker says:').text, /^Big kid version: \{"real":false\}/);
  assert.match(authorNotes({ explanation: 'because', moral: 'm' }), /because[\s\S]*Moral: m/);
});

test('hashes change with content but not with bookkeeping', () => {
  const a = { id: 'x-1', serial: 1, date: '2027-01-01', puzzleVersion: 1, prompt: 'p', choices: ['a'], answer: 0 };
  assert.equal(hash(record(a)), hash(record({ ...a, id: 'x-2', serial: 9, date: '2027-02-02', puzzleVersion: 3 })));
  assert.notEqual(hash(record(a)), hash(record({ ...a, prompt: 'q' })));
});

test('the output schemas accept what they ask for', () => {
  assert.ok(BlindSchema.safeParse(blindOut()).success);
  assert.ok(!BlindSchema.safeParse({ answer: '7' }).success);
  assert.ok(ReviewSchema.safeParse(reviewOut()).success);
});
