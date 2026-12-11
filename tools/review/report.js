// Flags, results and the report. Output goes to review/ in each game repo, never into puzzle files:
//   review/results.jsonl  one line per puzzle: hashes, raw model outputs, models, effort, date
//   review/REPORT.md      flagged puzzles only, most severe first, with a summary line on top
'use strict';
const { existsSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const config = require('./config.js');

// Severity: 1 wrong answer, 2 ambiguity, 3 missing definitions, 4 other checklist items.
const SEVERITY = { 1: 'Wrong answer', 2: 'Ambiguity', 3: 'Missing definition or assumption', 4: 'Other checklist items' };

function flagsFor(blind, review) {
  const reasons = [];
  const add = (severity, text) => reasons.push({ severity, text });
  const outs = blind.map((b) => b.output);
  if (outs.some((o) => !o)) add(2, `a blind run gave no usable answer (${blind.filter((b) => !b.output).map((b) => b.error).join('; ')})`);
  if (review?.output) {
    const r = review.output;
    r.blind_matches_key.forEach((m, i) => { if (!m) add(1, `blind run ${i + 1} picked "${outs[i]?.answer ?? '?'}", not the key`); });
    if (!r.blind_runs_agree) add(2, 'the two blind runs disagree');
    if (r.solution_depends_on_unstated_assumption) add(3, 'the solution depends on an unstated assumption');
    const items = Object.entries(r.checklist);
    for (const [name, c] of items) {
      if (c.result === 'pass') continue;
      const sev = name === 'one_defensible_answer' ? 2 : ['terms_defined', 'assumptions_stated_or_standard'].includes(name) ? 3 : name === 'facts_correct' ? 1 : 4;
      add(sev, `checklist ${name.replace(/_/g, ' ')}: ${c.result} (${c.evidence})`);
    }
  } else if (review) {
    add(2, `the reviewer gave no usable answer (${review.error})`);
  }
  outs.forEach((o, i) => {
    if (!o) return;
    if (o.confidence < config.minConfidence) add(2, `blind run ${i + 1} confidence ${o.confidence}`);
    if (o.runner_up?.defensible) add(2, `blind run ${i + 1} names a defensible runner-up: "${o.runner_up.answer}"`);
  });
  return { flagged: reasons.length > 0, severity: reasons.length ? Math.min(...reasons.map((r) => r.severity)) : null, reasons };
}

// Previous results for a game, keyed by puzzle id.
function loadResults(dir) {
  const file = join(dir, 'review', 'results.jsonl');
  const map = new Map();
  if (!existsSync(file)) return map;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const r = JSON.parse(line); map.set(r.id, r); } catch { /* skip a damaged line */ }
  }
  return map;
}

function saveResults(dir, map) {
  mkdirSync(join(dir, 'review'), { recursive: true });
  const lines = [...map.values()].sort((a, b) => a.id.localeCompare(b.id)).map((r) => JSON.stringify(r));
  writeFileSync(join(dir, 'review', 'results.jsonl'), `${lines.join('\n')}\n`);
}

const quote = (text) => text.split('\n').map((l) => `> ${l}`).join('\n');

function writeReport(dir, game, map, { checkedNow, costNow, skipped }) {
  const all = [...map.values()];
  const flagged = all.filter((r) => r.flagged).sort((a, b) => a.severity - b.severity || a.id.localeCompare(b.id));
  const totalCost = all.reduce((s, r) => s + (r.cost ?? 0), 0);
  const lines = [
    `# ${game}: puzzle review`,
    '',
    `**${all.length} puzzles checked, ${flagged.length} flagged. API cost: $${totalCost.toFixed(2)} in all, $${costNow.toFixed(2)} in the latest run (${checkedNow} puzzles reviewed, ${skipped} unchanged since a clean review and skipped).**`,
    '',
    'Made by `FablesCore/tools/review` (see its README). Each puzzle was solved twice by a model that saw only what the player sees, then checked by a reviewer that saw the answer key and explanation. Flags are leads for a person to check; this report changes nothing.',
    '',
  ];
  let current = null;
  for (const r of flagged) {
    if (r.severity !== current) {
      current = r.severity;
      lines.push(`## ${SEVERITY[current]}`, '');
    }
    lines.push(`### ${r.id} (${r.track}${r.date ? `, ${r.date}` : ''})`, '');
    lines.push('**Player view:**', '', quote(`${r.view.title ? `**${r.view.title}**\n\n` : ''}${r.view.text}`), '');
    if (r.view.hasImage) lines.push('_The player also sees a picture (a chart, figure or drawing)._', '');
    lines.push(`**Key:** ${r.key}`, '');
    r.blind.forEach((b, i) => {
      const o = b.output;
      lines.push(o
        ? `**Blind run ${i + 1}** (${b.model}): "${o.answer}", confidence ${o.confidence}. ${o.reasoning}${o.assumptions.length ? ` Assumed: ${o.assumptions.join('; ')}.` : ''}${o.runner_up ? ` Runner-up: "${o.runner_up.answer}" (${o.runner_up.defensible ? 'defensible' : 'not defensible'}).` : ''}`
        : `**Blind run ${i + 1}** (${b.model}): no usable answer (${b.error}).`, '');
    });
    lines.push('**Why it is flagged:**', '', ...r.reasons.map((x) => `- ${x.text}`), '');
    if (r.review?.output?.suggested_fix) lines.push(`**Suggested fix:** ${r.review.output.suggested_fix}`, '');
  }
  if (!flagged.length) lines.push('Nothing flagged.', '');
  mkdirSync(join(dir, 'review'), { recursive: true });
  writeFileSync(join(dir, 'review', 'REPORT.md'), lines.join('\n'));
  return { checked: all.length, flagged: flagged.length, totalCost };
}

module.exports = { flagsFor, loadResults, saveResults, writeReport, SEVERITY };
