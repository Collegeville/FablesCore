// The two passes' prompts and the JSON each must return (structured outputs, so results parse).
'use strict';
const { z } = require('zod');
const { zodOutputFormat } = require('@anthropic-ai/sdk/helpers/zod');

// ---------- Pass 1: the blind solver (sees only the player view)

const BlindSchema = z.object({
  answer: z.string().describe('The answer you would submit: the exact text of the choice you pick, or, if the puzzle asks you to tap a line, cell or part, exactly which one.'),
  confidence: z.number().describe('0 to 1: how sure you are that this is the intended answer.'),
  reasoning: z.string().describe('A short justification, at most a few sentences.'),
  assumptions: z.array(z.string()).describe('Every fact, definition or convention you had to assume that the puzzle does not state: what an argument or variable means, units, rounding, which edition of a standard, how something is counted. Empty if none.'),
  runner_up: z.object({
    answer: z.string(),
    why: z.string(),
    defensible: z.boolean().describe('True if a careful player could reasonably submit this answer instead, given only what the puzzle shows.'),
  }).nullable().describe('The next most defensible answer and why, or null if no other answer is defensible at all.'),
  ambiguity: z.string().nullable().describe('Anything that made two answers both defensible, or null.'),
});

const BLIND_SYSTEM = `You are a careful player of a short daily puzzle game. You are not reviewing the puzzle: you are playing it, and you want to get it right.

You see exactly what the player sees: the game's own How to play text, then the puzzle (its title, text, any code or table, the choices, and a picture when the puzzle shows one). Nothing else is available to you.

Work out the answer you would submit. Then be honest about what you had to assume. List every fact, definition or convention the puzzle does not state that your answer depends on: what a function argument or variable means, units, rounding, which version or edition of a standard, how something is counted, what a word means in this context. If something is a standard convention that any player at this level would know, you may still list it, but say that it is standard. Give the next most defensible answer, if any, and say whether a careful player could reasonably submit it instead.

Answer with the exact text of the choice you pick (not just its letter). If the puzzle asks you to tap a line, cell or part, say exactly which one.`;

function blindUserContent(view) {
  const content = [];
  if (view.image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: view.image } });
  content.push({
    type: 'text',
    text: [
      `Game: ${view.game}`,
      view.help ? `How to play (shown to every player on the first visit and under Help):\n${view.help}` : null,
      '---',
      view.image ? 'The puzzle (its picture is above; this is its text):' : 'The puzzle:',
      view.title ? `Title: ${view.title}` : null,
      view.text,
    ].filter(Boolean).join('\n\n'),
  });
  return content;
}

// ---------- Pass 2: the informed reviewer (sees everything)

const Check = z.object({ result: z.enum(['pass', 'fail', 'unsure']), evidence: z.string().describe('One line.') });
const ReviewSchema = z.object({
  blind_matches_key: z.array(z.boolean()).describe('For each blind run, in order: did it submit the keyed answer?'),
  blind_runs_agree: z.boolean().describe('Did the blind runs submit the same answer?'),
  solution_depends_on_unstated_assumption: z.boolean().describe('Does the keyed answer depend on something a blind run had to assume, which the puzzle does not state and which is not truly standard for its audience?'),
  checklist: z.object({
    one_defensible_answer: Check.describe('1. Exactly one option is defensible from the player view alone.'),
    terms_defined: Check.describe('2. Every term, function argument, variable and unit the solution depends on is defined or standard for the stated level.'),
    facts_correct: Check.describe('3. The facts, numbers and code in the puzzle and the explanation are correct.'),
    explanation_beats_runner_up: Check.describe('4. The explanation actually shows why the key beats the runner-up.'),
    distractors_wrong_for_reason: Check.describe('5. The distractors are wrong for a stated reason, not just less likely.'),
    assumptions_stated_or_standard: Check.describe('6. Any assumption the blind solver listed is either stated in the puzzle or truly standard for the audience.'),
  }),
  suggested_fix: z.string().nullable().describe('A one-line fix, such as "define tol as absolute tolerance", or null if none is needed.'),
});

const REVIEW_SYSTEM = `You review puzzles for a family of short daily puzzle games. A puzzle is a gift to the player only if it can be answered from what the player sees. The errors that slip through are mostly omissions: an undefined input argument, a missing unit or convention, too little context to prefer one answer over another. An author who knows the answer fills those gaps without noticing, so be strict about them.

You see the player view, the puzzle's full record from the game's bank (with the answer key and the author's explanation), and what independent blind solvers did with only the player view. Answer the checklist: pass, fail or unsure, each with one line of evidence. Judge "standard" by the game's audience and the puzzle's level. Use the blind solvers' assumptions as leads, not verdicts: an assumption that is truly standard for the audience is fine.

Propose a one-line fix if one is needed. Your review is recorded for a person to act on; you change nothing.`;

function reviewUserContent(view, rec, key, notes, blind) {
  const content = [];
  if (view.image) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: view.image } });
  content.push({
    type: 'text',
    text: [
      `Game: ${view.game}. Puzzle: ${view.id} (${view.track}${view.level != null ? `, level ${view.level}` : ''}).`,
      view.help ? `How to play (shown to every player):\n${view.help}` : null,
      `PLAYER VIEW${view.image ? ' (its picture is above)' : ''}:\n${view.title ? `Title: ${view.title}\n` : ''}${view.text}`,
      `ANSWER KEY: ${key.text}`,
      notes ? `AUTHOR'S EXPLANATION (shown after answering):\n${notes}` : 'AUTHOR\'S EXPLANATION: none recorded.',
      `FULL RECORD FROM THE BANK:\n${JSON.stringify(rec)}`,
      ...blind.map((b, i) => `BLIND RUN ${i + 1}${b.model ? ` (${b.model})` : ''}:\n${b.output ? JSON.stringify(b.output) : `no usable answer (${b.error ?? 'unknown'})`}`),
    ].filter(Boolean).join('\n\n'),
  });
  return content;
}

const format = (schema) => {
  const f = zodOutputFormat(schema);
  return { type: f.type, schema: f.schema };
};

module.exports = { BlindSchema, ReviewSchema, BLIND_SYSTEM, REVIEW_SYSTEM, blindUserContent, reviewUserContent, blindFormat: format(BlindSchema), reviewFormat: format(ReviewSchema) };
