'use strict';
// Fables Lab in the browser: a starter made by tools/new-lab-game.js shows the strip and the name
// ideas, carries noindex, plays its set in order to an end screen with Play again, Share and Give
// feedback, keeps progress under its stable id, and builds the feedback message without a single
// network request. A Young Learners experiment shares from a grown-ups' corner, with nothing
// personal in the result.
const { test, expect } = require('@playwright/test');
const { default: AxeBuilder } = require('@axe-core/playwright');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { pathToFileURL } = require('node:url');

let dir;
let page0;
let kidsPage;
test.beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'lab-visual-'));
  const make = (name, folder) => execFileSync('node', [join(__dirname, '..', '..', 'tools', 'new-lab-game.js'), name, name, 'Testy', 'Sampler', '--out', join(dir, folder)], { stdio: 'pipe' });
  make('TryFables', 'try');
  make('KidTryFables', 'kids');
  // The second as a Young Learners experiment: stars for playing.
  const g = join(dir, 'kids', 'game.js');
  writeFileSync(g, readFileSync(g, 'utf8').replace('maxAttempts: 2,', 'maxAttempts: 2,\n      effort: true,'));
  page0 = `${pathToFileURL(join(dir, 'try', 'index.html')).href}?date=2026-12-10`;
  kidsPage = `${pathToFileURL(join(dir, 'kids', 'index.html')).href}?date=2026-12-10`;
});
test.afterAll(() => rmSync(dir, { recursive: true, force: true }));

// Blocks and counts every request that would leave the device.
async function offline(context) {
  const sent = [];
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file:') || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    sent.push(url);
    return route.abort();
  });
  return sent;
}

// Answers every part (the first choice still open, so some right and some wrong) until the end
// screen. The page redraws after each answer, so each step waits for it to settle.
async function playAll(page) {
  await page.getByRole('button', { name: 'Got it' }).click({ timeout: 2000 }).catch(() => {});
  const again = page.getByRole('button', { name: 'Play again' });
  for (let i = 0; i < 40 && !(await again.isVisible()); i++) {
    const next = page.getByRole('button', { name: /^Next/ });
    if (await next.first().isVisible().catch(() => false)) await next.first().click({ timeout: 2000 }).catch(() => {});
    else await page.locator('.fables-choice:not([disabled])').first().click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  await expect(again).toBeVisible();
}

test('the strip, the name ideas and noindex; the example game has neither', async ({ page }) => {
  await page.goto(page0);
  await expect(page.locator('.fables-lab-strip')).toHaveText('Fables Lab experiment: puzzles may change or reset.');
  await expect(page.locator('h1')).toContainText('TryFables? Testy? Sampler?');
  await expect(page.locator('.fables-working-names')).toHaveText('Working names');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await page.goto(pathToFileURL(join(__dirname, '..', '..', 'example', 'index.html')).href);
  await expect(page.locator('.fables-lab-strip')).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test('the set plays in order to Play again, Share and Give feedback; progress is under the stable id', async ({ page, context }) => {
  const sent = await offline(context);
  await page.goto(page0);
  await page.evaluate(() => localStorage.clear());
  await page.goto(page0);
  await playAll(page);
  await expect(page.locator('.fables-share')).toBeVisible();
  await expect(page.locator('.fables-streak')).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('fables:lab-try:records') ?? '{}')).length)).toBe(5);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.locator('.fables-choice').first()).toBeVisible();
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('fables:lab-try:records') ?? '{}')).length)).toBe(0);
  expect(sent).toEqual([]);
});

test('Give feedback builds the message from local results and the taps, copies it, and sends nothing', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const sent = await offline(context);
  await page.goto(page0);
  await page.evaluate(() => localStorage.clear());
  await page.goto(page0);
  await playAll(page);
  await page.getByRole('button', { name: 'Give feedback' }).click();
  const dialog = page.getByRole('dialog', { name: 'Give feedback' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Send it to the person who invited you');
  await dialog.getByRole('button', { name: 'Keep it', exact: true }).click();
  await dialog.getByRole('button', { name: 'Testy', exact: true }).click();
  await dialog.getByLabel('Anything else?').fill('Too short.');
  const message = dialog.locator('.fables-lab-message');
  await expect(message).toHaveText(/^Fables Lab: TryFables\? Testy\? Sampler\? Keep it\. Name: Testy\. Played 5 puzzles, \d solved\. Comment: Too short\.$/);
  await dialog.getByRole('button', { name: 'Remove my results' }).click();
  await expect(message).not.toContainText('Played');
  await dialog.getByRole('button', { name: 'Copy', exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await message.innerText());
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual([]);
});

test('a Young Learners experiment shares from a grown-ups\' corner, with only the game and its stars', async ({ page, context }) => {
  const sent = await offline(context);
  await page.goto(kidsPage);
  await page.evaluate(() => localStorage.clear());
  await page.goto(kidsPage);
  await playAll(page);
  const corner = page.getByRole('region', { name: 'For grown-ups' });
  await expect(corner.locator('.fables-share')).toBeVisible();
  const text = await corner.locator('.fables-share-text').innerText();
  expect(text).toContain('KidTryFables · Testy · Sampler');
  expect(text).toContain('⭐⭐⭐⭐⭐');
  expect(sent).toEqual([]);
});
