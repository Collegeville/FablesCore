// The player view, exactly as the game renders it: each puzzle is opened in the game's own page
// (index.html, from the local clone) in headless Chrome, before any answer is given. The view is
// the puzzle's title and the visible text of its puzzle area (prompt, code, table, choices), plus
// a picture of that area when it shows anything visual (a chart, figure, diagram, formula or
// drawing). The game's How to play text, which a player sees on the first visit and under Help,
// comes along as the game's own context (conventions such as "real numbers unless stated" live
// there). Nothing hidden until after answering (the explanation) is included.
'use strict';
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');

let chromium;
function browserType() {
  chromium ??= require('playwright').chromium;
  return chromium;
}

const VISUAL = 'svg, img, canvas, figure, math, .katex, video';

async function launch() {
  // On this Mac: the installed Chrome. In GitHub Actions: Playwright's own Chromium.
  const channel = process.env.REVIEW_CHROME_CHANNEL ?? (process.env.CI ? undefined : 'chrome');
  return browserType().launch(channel ? { channel } : {});
}

function urlFor(dir, open) {
  const u = pathToFileURL(join(dir, 'index.html'));
  u.searchParams.set('date', open.date);
  u.searchParams.set('p', open.p);
  if (open.t) u.searchParams.set('t', open.t);
  return u.href;
}

// The game's How to play text, from a fresh page.
async function helpText(browser, dir) {
  const context = await browser.newContext({ viewport: { width: 420, height: 1200 } });
  const page = await context.newPage();
  try {
    await page.goto(pathToFileURL(join(dir, 'index.html')).href);
    await page.waitForSelector('.fables-intro, .fables-puzzle', { timeout: 8000 }).catch(() => {});
    // The card's text without its button and its "This is always under Help" note.
    return (await page.locator('.fables-intro').first().evaluate((el) => {
      el.querySelectorAll('button, .fables-intro-note').forEach((n) => n.remove());
      return el.innerText;
    }, null, { timeout: 2000 }).catch(() => '')).replace(/\n{3,}/g, '\n\n').trim();
  } finally {
    await context.close();
  }
}

// Render many puzzles of one game, a few pages at a time. Returns a Map from puzzle id to view.
async function renderGame(browser, dir, items, { concurrency = 4, onProgress } = {}) {
  const views = new Map();
  let next = 0;
  let done = 0;
  async function worker() {
    // Each worker has its own browser profile, so one puzzle's saved progress never reaches another.
    const context = await browser.newContext({ viewport: { width: 420, height: 1400 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    while (next < items.length) {
      const item = items[next++];
      try {
        views.set(item.id, await renderOne(page, dir, item));
      } catch (err) {
        views.set(item.id, { error: String(err.message ?? err).slice(0, 300) });
        await page.evaluate(() => localStorage.clear()).catch(() => {});
      }
      done += 1;
      onProgress?.(done, items.length);
    }
    await context.close();
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return views;
}

async function renderOne(page, dir, item) {
  await page.goto(urlFor(dir, item.open));
  await page.waitForSelector('.fables-puzzle', { timeout: 10000 });
  if (item.open.earlier?.length) {
    // A later part of a day: record the earlier parts as finished in the game's own storage
    // (fables:<game id>:records), then open the day again at this part.
    await page.evaluate(({ open }) => {
      const schemaKey = Object.keys(localStorage).find((k) => /^fables:[^:]+:schema$/.test(k));
      if (!schemaKey) throw new Error('no game storage found');
      const prefix = schemaKey.slice(0, -'schema'.length);
      const records = JSON.parse(localStorage.getItem(`${prefix}records`) ?? '{}');
      for (const e of open.earlier) {
        records[e.id] = { id: e.id, serial: open.serial, track: 'daily', date: open.date, onTime: true, solved: true, attempts: 1, maxAttempts: 2, at: new Date().toISOString(), set: open.set, part: e.part, parts: open.parts };
      }
      localStorage.setItem(`${prefix}records`, JSON.stringify(records));
    }, { open: item.open });
    await page.goto(urlFor(dir, item.open));
    await page.waitForSelector('.fables-puzzle', { timeout: 10000 });
    const kicker = await page.locator('.fables-kicker').first().innerText().catch(() => '');
    if (!new RegExp(`\\d${item.open.t}\\b`).test(kicker)) {
      throw new Error(`opened "${kicker}", not part ${item.open.t}`);
    }
  }
  const intro = page.getByRole('button', { name: 'Got it' });
  if (await intro.count()) await intro.first().click().catch(() => {});
  // The kids games open on a "Who is playing?" welcome: choose the first level, as a new player
  // would (the answer key reviewed is that level's).
  const kid = page.getByRole('button', { name: /Early reader/ });
  if (await kid.count()) {
    await kid.first().click().catch(() => {});
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(150);
  const area = page.locator('.fables-puzzle').first();
  const title = (await page.locator('.fables-puzzle-head h2').first().innerText({ timeout: 500 }).catch(() => '')).trim();
  const visual = await area.locator(VISUAL).count();
  let image = null;
  // What the picture shows, as markup: stable from run to run, unlike the screenshot's pixels, so
  // it (not the picture) goes into the content hash that decides whether a puzzle changed.
  const visualMarkup = visual > 0 ? await area.locator(VISUAL).evaluateAll((els) => els.map((e) => e.outerHTML).join('')) : '';
  if (visual > 0) {
    const png = await area.screenshot({ animations: 'disabled' });
    image = png.toString('base64');
  }
  // Text, read after the picture is taken (the page is thrown away): a drawing becomes a marker
  // (the picture carries it, and its labels would read as stray text), each table becomes one line
  // per row with cells separated by |, and each button reads on one line, a choice's letter joined
  // to its text ("A. 7").
  const raw = await area.evaluate((el) => {
    for (const svg of el.querySelectorAll('svg, canvas, img')) {
      const label = svg.getAttribute('aria-label') || svg.getAttribute('alt');
      const marker = document.createElement('span');
      marker.textContent = ` [picture${label ? `: ${label}` : ''}] `;
      svg.replaceWith(marker);
    }
    for (const button of el.querySelectorAll('button')) {
      button.textContent = button.innerText.replace(/\s+/g, ' ').trim().replace(/^([A-H]) (?=\S)/, '$1. ');
    }
    for (const t of el.querySelectorAll('table')) {
      const rows = [...t.rows].map((r) => [...r.cells].map((c) => c.innerText.replace(/\s+/g, ' ').trim()).join(' | '));
      const pre = document.createElement('pre');
      pre.textContent = `${t.caption ? `${t.caption.innerText.trim()}\n` : ''}${rows.join('\n')}`;
      t.replaceWith(pre);
    }
    return el.innerText;
  });
  const text = raw.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error('the puzzle area rendered empty');
  await page.evaluate(() => localStorage.clear()); // the next puzzle starts as a new player
  return { title, text, image, visualMarkup };
}

module.exports = { launch, helpText, renderGame, urlFor };
