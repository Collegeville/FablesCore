'use strict';
// A choice never lights up before the player points at it (VnVFables issues #18 and #20). Served over http
// (from disk, through page.route), because a browser keeps style sheets private on file:// pages.
const { test, expect } = require('@playwright/test');
const { readFileSync } = require('node:fs');
const { join, extname } = require('node:path');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };
const URL_ = 'http://fables.test/test/visual/sets/index.html?date=2026-11-23';

async function open(page) {
  await page.route('http://fables.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    try {
      return route.fulfill({ body: readFileSync(join(__dirname, '../..', path)), contentType: TYPES[extname(path)] ?? 'text/plain' });
    } catch {
      return route.fulfill({ status: 404, body: '' });
    }
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(URL_);
  await expect(page.locator('.fables-step')).toHaveCount(3);
}
const choice = (page, i) => page.locator('.fables-choice').nth(i);
const border = (page, i) => choice(page, i).evaluate((b) => getComputedStyle(b).borderTopColor);
const answerOf = (page, k) => page.evaluate((i) => window.EXAMPLE_BANK.daily[0].parts[i].answer, k);

test('a new part drawn under a resting mouse shows no highlight until the player points', async ({ page }) => {
  await open(page);
  const plain = await border(page, 0);

  // Where part b will put its first choice: rest the mouse there, then go on by keyboard.
  const spot = await choice(page, 0).boundingBox();
  await choice(page, await answerOf(page, 0)).click();
  await page.mouse.move(spot.x + 20, spot.y + 20);
  await page.getByRole('button', { name: /^Next: part b/ }).press('Enter');
  await expect(page.locator('.fables-kicker')).toHaveText(/^#1b v1 · /);
  const under = await page.locator('.fables-choice').evaluateAll((bs, p) => bs.findIndex((b) => b.contains(document.elementFromPoint(p.x, p.y))), { x: spot.x + 20, y: spot.y + 20 });
  expect(under).toBeGreaterThanOrEqual(0);
  for (const dx of [1, 6, 12, 18]) { // the hand drifting while the player reads
    await page.mouse.move(spot.x + 20 + dx, spot.y + 20);
    expect(await border(page, under), `after drifting ${dx} px`).toBe(plain);
  }

  // Going away and coming back is pointing: it highlights as before, and clicking answers.
  await page.mouse.move(spot.x + 20, spot.y - 60);
  await page.mouse.move(spot.x + 20, spot.y + 20);
  expect(await border(page, under)).not.toBe(plain);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('.fables-pip.hit, .fables-pip.miss')).toHaveCount(1);
});

test('a click without moving the mouse first still answers', async ({ page }) => {
  await open(page);
  const spot = await choice(page, 0).boundingBox();
  await choice(page, await answerOf(page, 0)).click();
  await page.mouse.move(spot.x + 20, spot.y + 20);
  await page.getByRole('button', { name: /^Next: part b/ }).press('Enter');
  await expect(page.locator('.fables-kicker')).toHaveText(/^#1b v1 · /);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator('.fables-pip.hit, .fables-pip.miss')).toHaveCount(1);
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('tapping never turns hover highlights on', async ({ page }) => {
    await open(page);
    await choice(page, await answerOf(page, 0)).tap();
    await page.getByRole('button', { name: /^Next: part b/ }).tap();
    await expect(page.locator('.fables-kicker')).toHaveText(/^#1b v1 · /);
    await expect(page.locator('html')).toHaveClass(/fables-still/);
    await choice(page, 0).tap();
    await expect(page.locator('.fables-pip.hit, .fables-pip.miss')).toHaveCount(1);
    await expect(page.locator('html')).toHaveClass(/fables-still/);
  });
});

test('a choice scrolled under a resting mouse stays plain until the player points', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 420 });
  await open(page);
  await page.addStyleTag({ content: 'main { padding-bottom: 1200px }' });
  const plain = await border(page, 0);
  await page.mouse.move(5, 5);
  await page.mouse.move(60, 200); // a real move, so highlights are on
  await expect(page.locator('html')).not.toHaveClass(/fables-still/);

  const spot = await choice(page, 0).boundingBox();
  await page.evaluate((dy) => window.scrollBy(0, dy), spot.y + spot.height / 2 - 200);
  await expect(page.locator('html')).toHaveClass(/fables-still/);
  const now = await choice(page, 0).boundingBox();
  await page.mouse.move(now.x + 20, 200);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.mouse.move(now.x + 26, 202); // drifting
  expect(await border(page, 0)).toBe(plain);
});
