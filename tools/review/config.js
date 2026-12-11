// Settings for the puzzle review: models, effort, prices and which games are reviewed.
// Change a model or effort here, or per run on the command line (see README.md).
'use strict';

module.exports = {
  // Pass 1 runs twice per puzzle, independently. A different model on the second run makes a
  // disagreement more informative than two runs of the same model.
  blind: [
    { model: 'claude-opus-5-5', effort: 'high' },
    { model: 'claude-opus-5-5', effort: 'high' },
  ],
  // Pass 2: the informed reviewer.
  reviewer: { model: 'claude-opus-5-5', effort: 'high' },
  maxTokens: 16000,

  // Prices in dollars per million tokens, standard (not batch) rates. Batch runs cost half.
  // From the Claude API docs as cached on 2026-11-03: check the current pricing page before a
  // full sweep and update these if they changed. Images count as input tokens.
  prices: {
    'claude-opus-5-5': { input: 4, output: 20 },
    'claude-fable-5-2': { input: 8, output: 40 },
    'claude-sonnet-5-5': { input: 2, output: 10 },
    'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  },
  batchDiscount: 0.5,

  // Until real usage is recorded, cost estimates use these per-call averages.
  defaultUsage: {
    blind: { input: 1500, output: 3000 },
    reviewer: { input: 4500, output: 3000 },
  },

  // Games whose puzzles a text-and-image model can't play: the player hears audio.
  skip: {
    EarFables: 'puzzles are heard (audio), not read',
    ClapFables: 'puzzles are heard (audio), not read',
    ChordFables: 'puzzles are heard (audio), not read',
  },

  // Flag when blind confidence is below this.
  minConfidence: 0.8,
};
