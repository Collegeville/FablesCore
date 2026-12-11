// The puzzles to review: every game in registry.json that has a local clone, every daily puzzle
// (each part of a multi-part day on its own) and every stored Unlimited puzzle.
//
// For each puzzle this gives how to open it in the game (so the player view is exactly what the
// game renders) and the bank record, which holds the answer key and the author's explanation.
'use strict';
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { createHash } = require('node:crypto');
const config = require('./config.js');

const REGISTRY = join(__dirname, '..', '..', 'registry.json');

function games(root) {
  const reg = JSON.parse(readFileSync(REGISTRY, 'utf8'));
  const list = Object.values(reg).find(Array.isArray);
  return list.filter((g) => g.kind !== 'site').map((g) => {
    const name = g.repo.split('/')[1];
    const dir = join(root, name);
    return { name, dir, present: existsSync(join(dir, 'puzzles', 'bank.js')) && existsSync(join(dir, 'index.html')), skip: config.skip[name] ?? null };
  });
}

function loadBank(dir) {
  const sandbox = {};
  new Function('window', readFileSync(join(dir, 'puzzles', 'bank.js'), 'utf8'))(sandbox);
  return Object.values(sandbox).find((v) => v && typeof v === 'object' && ('daily' in v || 'unlimited' in v)) ?? null;
}

// Fields that identify or schedule a puzzle but say nothing about its content.
const BOOKKEEPING = ['id', 'serial', 'date', 'seed', 'puzzleVersion', 'difficulty', 'difficultyInputs', 'generatorVersion', 'review'];
const record = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => !BOOKKEEPING.includes(k) && k !== 'parts'));

const today = () => new Date().toISOString().slice(0, 10);

// Every puzzle of one game, each with the address that opens it.
function puzzles(game) {
  const bank = loadBank(game.dir);
  if (!bank) return [];
  const out = [];
  for (const d of bank.daily ?? []) {
    if (Array.isArray(d.parts)) {
      d.parts.forEach((part, i) => {
        const letter = 'abcdefgh'[i];
        // A later part opens only after the earlier ones are finished, so the renderer marks those
        // as done first, as a player's own progress would.
        const earlier = d.parts.slice(0, i).map((q, j) => ({ id: q.id ?? `${d.id}${'abcdefgh'[j]}`, part: 'abcdefgh'[j] }));
        out.push({ game: game.name, id: part.id ?? `${d.id}${letter}`, track: 'daily', open: { date: d.date, p: d.id, t: letter, set: d.id, serial: d.serial, parts: d.parts.length, earlier }, level: d.level, record: { ...record(d), ...record(part) } });
      });
    } else {
      out.push({ game: game.name, id: d.id, track: 'daily', open: { date: d.date, p: d.id }, level: d.level, record: record(d) });
    }
  }
  for (const u of bank.unlimited ?? []) out.push({ game: game.name, id: u.id, track: 'unlimited', open: { date: today(), p: u.id }, level: u.level, record: record(u) });
  return out;
}

// The answer key as text: the right choice when the puzzle has choices, otherwise the stored answer.
function answerKey(rec, viewText = '') {
  const show = (c) => (typeof c === 'string' ? c : JSON.stringify(c));
  if (Array.isArray(rec.choices) && Number.isInteger(rec.answer) && rec.choices[rec.answer] !== undefined) {
    return { text: show(rec.choices[rec.answer]), index: rec.answer, choices: rec.choices.map(show) };
  }
  // The kids games keep each level's content and answer in a variant (early, big); the key is the
  // variant the game opened at, as its level bar shows.
  const level = /^Big kid$/m.test(viewText) && rec.big ? 'big' : rec.early ? 'early' : null;
  if (level && typeof rec[level] === 'object') {
    const { say, source, why, ...answerPart } = rec[level];
    return { text: `${level === 'big' ? 'Big kid' : 'Early reader'} version: ${JSON.stringify(answerPart)}`, index: null, choices: null };
  }
  return { text: JSON.stringify(rec.answer ?? null), index: null, choices: null };
}

// The author's explanation and notes, as the player sees them after answering.
function authorNotes(rec) {
  const parts = [];
  if (rec.explanation) parts.push(typeof rec.explanation === 'string' ? rec.explanation : JSON.stringify(rec.explanation));
  if (rec.researchShows) parts.push(rec.researchShows);
  if (rec.note) parts.push(rec.note);
  if (rec.early?.why) parts.push(`Early reader: ${rec.early.why}`);
  if (rec.big?.why) parts.push(`Big kid: ${rec.big.why}`);
  if (rec.moral) parts.push(`Moral: ${rec.moral}`);
  if (Array.isArray(rec.sources)) parts.push(`Sources: ${rec.sources.map((s) => s.citation ?? s).join(' | ')}`);
  return parts.join('\n\n');
}

const hash = (value) => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex').slice(0, 16);

module.exports = { games, loadBank, puzzles, answerKey, authorNotes, hash, record };
