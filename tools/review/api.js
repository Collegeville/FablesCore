// Calls to Claude: one request at a time (samples, PR checks) or the Message Batches API (full
// sweeps, half price). Credentials come from the environment: ANTHROPIC_API_KEY, or a profile
// from `ant auth login`. The key is never written anywhere.
'use strict';
const Anthropic = require('@anthropic-ai/sdk');
const config = require('./config.js');

let client;
const api = () => (client ??= new Anthropic());

function params({ model, effort, system, content, format }) {
  // Thinking is always on for these models; effort sets its depth.
  return {
    model,
    max_tokens: config.maxTokens,
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort, format },
  };
}

function cost(model, usage, batch) {
  const p = config.prices[model];
  if (!p || !usage) return 0;
  const input = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) * 1.25 + (usage.cache_read_input_tokens ?? 0) * 0.1;
  const dollars = (input * p.input + (usage.output_tokens ?? 0) * p.output) / 1e6;
  return batch ? dollars * config.batchDiscount : dollars;
}

// Read a finished message: its JSON, checked against the schema, or the reason there is none.
function readMessage(message, schema) {
  if (message.stop_reason === 'refusal') return { error: `declined (${message.stop_details?.category ?? 'no category'})` };
  if (message.stop_reason === 'max_tokens') return { error: 'ran out of output tokens' };
  const text = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? { output: parsed.data } : { error: `answer didn't match the schema: ${parsed.error.message.slice(0, 200)}` };
  } catch {
    return { error: 'answer was not JSON' };
  }
}

// One request now. Opus 5.5 and Fable 5.2 can decline a request; the server-side fallback
// re-runs a declined request on a fallback model, and the result records which model answered.
async function call(p, schema) {
  const message = await api().beta.messages.create({ ...p, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  return { ...readMessage(message, schema), model: message.model, usage: message.usage, cost: cost(message.model, message.usage, false) };
}

// Many requests in one batch: submit, wait, collect. Results come back keyed by custom_id, in any
// order. (Batches can't use the server-side fallback, so a declined request is recorded as such.)
async function batch(requests, schemaFor, { onStatus } = {}) {
  const created = await api().messages.batches.create({ requests: requests.map((r) => ({ custom_id: r.custom_id, params: r.params })) });
  onStatus?.(`batch ${created.id} submitted with ${requests.length} requests`);
  let b;
  for (;;) {
    b = await api().messages.batches.retrieve(created.id);
    if (b.processing_status === 'ended') break;
    onStatus?.(`batch ${created.id}: ${b.request_counts.processing} processing, ${b.request_counts.succeeded} done`);
    await new Promise((resolve) => setTimeout(resolve, 60_000));
  }
  const out = new Map();
  for await (const r of await api().messages.batches.results(created.id)) {
    const model = requests.find((q) => q.custom_id === r.custom_id)?.params.model;
    if (r.result.type === 'succeeded') {
      const m = r.result.message;
      out.set(r.custom_id, { ...readMessage(m, schemaFor(r.custom_id)), model: m.model, usage: m.usage, cost: cost(m.model, m.usage, true) });
    } else {
      out.set(r.custom_id, { error: r.result.type === 'errored' ? `errored: ${r.result.error?.error?.type ?? 'unknown'}` : r.result.type, model, cost: 0 });
    }
  }
  return { id: created.id, results: out };
}

module.exports = { params, call, batch, cost };
