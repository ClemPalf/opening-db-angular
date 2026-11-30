import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import axe from 'axe-core';

const output = new URL('../dist/opening-db-angular/browser/', import.meta.url);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const extension = pathname.match(/\.[a-z]+$/)?.[0];
  const hasExtension = extension && Object.hasOwn(contentTypes, extension);
  try {
    const file = new URL(hasExtension ? '.' + pathname : 'index.html', output);
    const data = await readFile(file);
    response.setHeader('Content-Type', contentTypes[hasExtension ? extension : '.html']);
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
});

let browser;
let origin;
before(async () => {
  await readFile(new URL('index.html', output));
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env['CHROME_BIN'] || undefined });
});

after(async () => {
  await browser?.close();
  if (server.listening) await new Promise((resolve) => server.close(resolve));
});

async function checkAxe(page) {
  await page.addScriptTag({ content: axe.source });
  const violations = await page.evaluate(async () => (await window.axe.run()).violations);
  assert.deepEqual(
    violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
    [],
  );
}

async function importPgn(page, name, pgn) {
  await page.getByRole('button', { name: /Import PGN/ }).click();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('PGN', { exact: true }).fill(pgn);
  await page.getByRole('button', { name: 'Import', exact: true }).click();
}

async function play(page, from, to) {
  const origin = page.locator('button[data-square="' + from + '"]');
  await origin.focus();
  await origin.press('Enter');
  const destination = page.locator('button[data-square="' + to + '"]');
  await destination.focus();
  await destination.press('Enter');
}

test('slide pieces on adjacent moves and respect reduced motion', async () => {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  try {
    await page.addInitScript(() => {
      const animate = HTMLElement.prototype.animate;
      window.pieceSlides = [];
      HTMLElement.prototype.animate = function (frames, options) {
        const animation = animate.call(this, frames, options);
        const square = this.closest('[data-square]')?.dataset.square;
        if (square && this instanceof HTMLImageElement) {
          window.pieceSlides.push([
            square,
            animation.effect.getKeyframes()[0].transform,
            animation.effect.getTiming().duration,
          ]);
        }
        return animation;
      };
    });

    await page.goto(origin + '/study');
    const next = page.getByRole('button', { name: 'Next move' });
    const previous = page.getByRole('button', { name: 'Previous move' });
    await next.click();
    await page.locator('[data-square="e4"] img').waitFor();
    await previous.click();
    await page.locator('[data-square="e2"] img').waitFor();
    await page.getByRole('button', { name: 'Flip board' }).click();
    await next.click();
    await page.locator('[data-square="e4"] img').waitFor();
    assert.deepEqual(await page.evaluate(() => window.pieceSlides), [
      ['e4', 'translate(0%, 200%)', 150],
      ['e2', 'translate(0%, -200%)', 150],
      ['e4', 'translate(0%, -200%)', 150],
    ]);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await previous.click();
    await page.locator('[data-square="e2"] img').waitFor();
    assert.equal(await page.evaluate(() => window.pieceSlides.length), 3);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(origin);
    await importPgn(
      page,
      'Castling',
      '[SetUp "1"]\n[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]\n\n1. O-O O-O-O *',
    );
    await page.getByRole('link', { name: /Castling/ }).click();
    await page.getByRole('button', { name: 'Go to end of line' }).click();
    await page.locator('[data-square="c8"] img').waitFor();
    assert.deepEqual(await page.evaluate(() => window.pieceSlides), []);

    await previous.click();
    await page.locator('[data-square="e8"] img').waitFor();
    assert.deepEqual(await page.evaluate(() => window.pieceSlides), [
      ['e8', 'translate(-200%, 0%)', 150],
      ['a8', 'translate(300%, 0%)', 150],
    ]);
    await page.getByRole('button', { name: 'Go to start' }).click();
    await page.locator('[data-square="e1"]').dragTo(page.locator('[data-square="g1"]'));
    await page.locator('[data-square="f1"] img').waitFor();
    assert.deepEqual((await page.evaluate(() => window.pieceSlides)).slice(-2), [
      ['h1', 'translate(-200%, 0%)', 150],
      ['f1', 'translate(200%, 0%)', 150],
    ]);
  } finally {
    await page.close();
  }
});

test('edit, draw, export and reimport a repertoire on desktop', async () => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  try {
    await page.goto(origin);
    await checkAxe(page);
    await importPgn(page, 'White study', '1. e5 *');
    await page.getByRole('alert').waitFor();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await importPgn(page, 'White study', '1. e4 e5 (1... c5 {Sicilian}) *');
    await page.getByRole('link', { name: /White study/ }).click();

    const divider = page.getByRole('separator');
    await divider.press('ArrowRight');
    await page.getByRole('separator').and(page.locator('[aria-valuenow="57"]')).waitFor();
    await play(page, 'd2', 'd4');
    await page.getByRole('button', { name: 'Save move', exact: true }).click();
    await page.getByRole('heading', { name: 'End of line' }).waitFor();
    await page.getByRole('button', { name: 'Draw on board', pressed: false }).press('Enter');
    await page.getByRole('button', { name: 'Draw on board', pressed: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.hasAttribute('data-square'));
    const pawn = page.getByRole('button', { name: 'd4, white pawn', exact: true });
    await pawn.press('Enter');
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /d4, white pawn, arrow to d5/ }).waitFor();
    await page.locator('button[data-square="d5"]').click({ button: 'right' });
    await page.getByRole('button', { name: /d5, empty, circled/ }).waitFor();
    await checkAxe(page);
    await page.getByRole('button', { name: 'Draw on board' }).click();

    await page.reload();
    await page.getByRole('button', { name: /1\. d4/ }).click();
    await page.getByRole('button', { name: /d4, white pawn, arrow to d5/ }).waitFor();
    await page.getByRole('link', { name: 'Back to repertoires' }).click();
    await page.getByRole('button', { name: 'Repertoire options for White study' }).click();
    await page.getByRole('button', { name: 'Export PGN' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download PGN' }).click();
    const pgn = await readFile(await (await download).path(), 'utf8');
    assert.match(pgn, /\[%cal Gd4d5\]/);
    assert.match(pgn, /\[%csl Gd5\]/);
    await page.getByRole('button', { name: 'Close' }).click();
    await importPgn(page, 'Round trip', pgn);
    await page.getByRole('link', { name: /Round trip/ }).click();
    await page.getByRole('button', { name: /1\. d4/ }).click();
    await page.getByRole('button', { name: /d4, white pawn, arrow to d5/ }).waitFor();
  } finally {
    await page.close();
  }
});

test('analyze a position and review an opening deviation on narrow dark layout', async () => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: 'dark',
    locale: 'en-US',
  });
  try {
    await page.goto(origin);
    await importPgn(page, 'White review', '1. e4 *');
    await page.getByRole('link', { name: /White review/ }).click();
    assert.equal(await page.getByRole('separator').isVisible(), false);
    await page.getByText('Position analysis', { exact: true }).click();
    await page.getByLabel('Game sample (PGN)').fill('1. e4 *\n\n1. e4 *\n\n1. d4 *');
    await page.getByRole('button', { name: 'Use game sample' }).click();
    await page.getByRole('button', { name: /e4.*66\.7%/ }).waitFor();
    await page.getByRole('button', { name: 'Analyze position' }).click();
    await page.getByText('3 suggestions', { exact: true }).waitFor({ timeout: 15_000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await checkAxe(page);
    await page.getByRole('button', { name: /e4.*66\.7%/ }).click();
    await page.getByText('No sample games have a move from this position.').waitFor();
    await page.getByRole('button', { name: 'e4, white pawn', exact: true }).waitFor();

    await page.getByRole('link', { name: 'Back to repertoires' }).click();
    await page.getByRole('link', { name: 'Review opening mistakes' }).click();
    await page
      .getByLabel('Repertoire', { exact: true })
      .selectOption({ label: 'White review · white' });
    await page.getByLabel('Game PGN').fill('1. d4 *');
    await page.getByRole('button', { name: 'Compare opening' }).click();
    await page.getByRole('link', { name: 'Review this move' }).click();
    await page.getByRole('button', { name: 'Hint' }).click();
    await play(page, 'e2', 'e4');
    await page.getByRole('button', { name: 'Continue' }).press('Space');
    await page.getByRole('heading', { name: 'Session complete' }).waitFor();
    await checkAxe(page);
    await page.getByRole('link', { name: 'Back', exact: true }).click();
    await page.reload();
    await page.getByText('Review (0 due)', { exact: true }).waitFor();
  } finally {
    await page.close();
  }
});
