import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const PW = process.env.PLAYWRIGHT_MODULE || '/nvme0n1-disk/code/visualbench/node_modules/playwright';
const { chromium } = require(PW);
const SHOTS = process.env.SHOTS || '';
const BASE_URL = process.env.BASE_URL || '';

function chromePath() {
  const dir = path.join(process.env.HOME, '.cache/ms-playwright');
  if (!existsSync(dir)) return undefined;
  const shells = readdirSync(dir).filter(d => d.startsWith('chromium_headless_shell-')).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]);
  for (const s of shells) {
    const p = path.join(dir, s, 'chrome-headless-shell-linux64/chrome-headless-shell');
    if (existsSync(p)) return p;
  }
  return undefined;
}

let server, base, browser;

before(async () => {
  if (BASE_URL) {
    base = BASE_URL;
  } else {
    const port = 20000 + Math.floor(Math.random() * 20000);
    base = `http://127.0.0.1:${port}`;
    server = spawn(path.join(ROOT, '.venv/bin/uvicorn'), ['main:app', '--host', '127.0.0.1', '--port', String(port)], { cwd: ROOT, stdio: 'ignore' });
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(base + '/robots.txt')).ok) break; } catch {}
      await new Promise(r => setTimeout(r, 250));
    }
  }
  browser = await chromium.launch({ executablePath: chromePath() });
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
});

after(async () => {
  await browser?.close();
  server?.kill();
});

async function open(vp, mobile, seen) {
  const ctx = await browser.newContext({ viewport: vp, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  await ctx.route(/googlesyndication|doubleclick|pagead2|adservice|twohelixes\.com/, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  if (seen) await ctx.addInitScript(() => localStorage.setItem('bmcRulesSeen', '1'));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '/play', { waitUntil: 'load' });
  await page.waitForSelector('.bmc-hud');
  await page.waitForTimeout(600);
  return { ctx, page, errors };
}

const shot = (page, name) => SHOTS ? page.screenshot({ path: path.join(SHOTS, name + '.png') }) : null;

test('mobile 390x844: rules on first visit, focused board, big tap targets, highlights', async () => {
  const { ctx, page, errors } = await open({ width: 390, height: 844 }, true, false);
  assert.ok(await page.isVisible('.bmc-rules'), 'rules shown on first visit');
  await shot(page, 'mobile-rules');
  await page.tap('.bmc-rules-ok');
  assert.equal(await page.$('.bmc-rules'), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('bmcRulesSeen')), '1');
  const m = await page.evaluate(() => {
    const td = document.querySelector('td[data-idx]').getBoundingClientRect();
    const hud = document.querySelector('.bmc-hud').getBoundingClientRect();
    const view = document.querySelector('.bz-view').getBoundingClientRect();
    return { cell: td.width, sw: document.documentElement.scrollWidth, hud: hud.bottom, viewBottom: view.bottom, text: document.querySelector('.bmc-turn').textContent };
  });
  assert.ok(m.cell >= 36, `cell ${m.cell}px >= 36`);
  assert.ok(m.sw <= 390, `no horizontal scroll (${m.sw})`);
  assert.ok(m.viewBottom <= 844, `board view fits viewport height (${m.viewBottom})`);
  assert.match(m.text, /Your turn/);
  const king = await page.evaluate(() => {
    const t = APP.game.board.tiles.find(t => t.playerNum == 1 && t.type === 'king');
    const pawn = APP.game.board.tiles.find(t => t.playerNum == 1 && t.type === 'horse');
    const r = APP.game.board._cells[pawn.yPos * 24 + pawn.xPos].getBoundingClientRect();
    return { kx: t.xPos, x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  assert.ok(king.x > 0 && king.x < 390 && king.y > 0 && king.y < 844, 'own knight on screen after focus');
  await page.touchscreen.tap(king.x, king.y);
  await page.waitForTimeout(150);
  const sel = await page.evaluate(() => ({ selected: !!document.querySelector('.chess-piece--selected'), hl: document.querySelectorAll('td.ws-cell-highlight').length }));
  assert.ok(sel.selected, 'tap selects own piece');
  assert.ok(sel.hl > 0, 'legal moves highlighted');
  await shot(page, 'mobile-selected');
  await page.evaluate(() => APP.game.unselectAll());
  await page.tap('.bz-btn[data-bz=fit]');
  await page.waitForTimeout(200);
  const fitCell = await page.evaluate(() => document.querySelector('td[data-idx]').getBoundingClientRect().width);
  assert.ok(fitCell < 20, 'fit shows whole board');
  await page.touchscreen.tap(100, 400);
  await page.waitForTimeout(200);
  const zoomed = await page.evaluate(() => ({ cell: document.querySelector('td[data-idx]').getBoundingClientRect().width, sel: !!document.querySelector('.chess-piece--selected') }));
  assert.ok(zoomed.cell >= 36, 'tap on zoomed-out board zooms in');
  assert.ok(!zoomed.sel, 'zoom tap does not select');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('desktop 1440x900: move, AI turns, threat warning and capture squares', async () => {
  const { ctx, page, errors } = await open({ width: 1440, height: 900 }, false, true);
  assert.equal(await page.$('.bmc-rules'), null, 'rules not repeated once seen');
  await page.click('.bmc-help');
  assert.ok(await page.isVisible('.bmc-rules'), '? reopens rules');
  await page.click('.bmc-rules-ok');
  const knight = await page.evaluate(() => {
    const t = APP.game.board.tiles.find(t => t.playerNum == 1 && t.type === 'horse');
    return t.yPos * 24 + t.xPos;
  });
  await page.click(`td[data-idx="${knight}"]`);
  const target = await page.evaluate(() => document.querySelector('td.ws-cell-highlight').getAttribute('data-idx'));
  await page.click(`td[data-idx="${target}"]`);
  await page.waitForFunction(() => document.querySelector('.bmc-hud').getAttribute('data-turn') !== '1', null, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelector('.bmc-hud').getAttribute('data-turn') === '1', null, { timeout: 15000 });
  assert.match(await page.textContent('.bmc-turn'), /Your turn/);
  const threat = await page.evaluate(() => {
    const g = APP.game, b = g.board, W = 24;
    const king = b.tiles.find(t => t.playerNum == 1 && t.type === 'king');
    const queen = b.tiles.find(t => t.playerNum == 3 && t.type === 'queen');
    let x = king.xPos + 1;
    while (b.getTile(king.yPos, x).playerNum) x++;
    for (let cx = king.xPos + 1; cx < x; cx++) b.setTile(king.yPos, cx, new g.EmptyTile());
    b.setTile(queen.yPos, queen.xPos, new g.EmptyTile());
    b.setTile(king.yPos, x, queen);
    b.render();
    g.bmcUpdateHud();
    return { attr: document.querySelector('.bmc-hud').getAttribute('data-threat'), kingCell: b._cells[king.yPos * W + king.xPos].classList.contains('bmc-king-threat'), text: document.querySelector('.bmc-turn').textContent, kx: king.xPos, ky: king.yPos, qx: x };
  });
  assert.equal(threat.attr, '1');
  assert.ok(threat.kingCell, 'king cell marked');
  assert.match(threat.text, /king is under attack/);
  await page.evaluate(({ ky, kx }) => document.querySelector(`td[data-idx="${ky * 24 + kx}"]`).scrollIntoView({ block: 'center' }), threat);
  await page.click(`td[data-idx="${threat.ky * 24 + threat.kx}"]`);
  const cap = await page.evaluate(({ ky, qx }) => document.querySelector(`td[data-idx="${ky * 24 + qx}"]`).classList.contains('bmc-capture') || document.querySelectorAll('td.bmc-capture').length, threat);
  assert.ok(cap, 'capture square marked red');
  await shot(page, 'desktop-threat');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('desktop 1440x900: whole board fits window height, jump to king, victory screen and restart', async () => {
  const { ctx, page, errors } = await open({ width: 1440, height: 900 }, false, true);
  const fit = await page.evaluate(() => {
    const v = document.querySelector('.bz-view').getBoundingClientRect();
    return { bottom: v.bottom, cell: document.querySelector('td[data-idx]').getBoundingClientRect().width, scrollY: scrollY };
  });
  assert.ok(fit.bottom <= 900, `board bottom ${fit.bottom} within 900px`);
  assert.ok(fit.cell >= 14, `cell ${fit.cell}px >= 14`);
  await shot(page, 'desktop-fit');
  await page.click('.bmc-king');
  await page.waitForTimeout(250);
  const jump = await page.evaluate(() => {
    const k = APP.game.board.tiles.find(t => t.playerNum == 1 && t.type === 'king');
    const td = APP.game.board._cells[k.yPos * 24 + k.xPos];
    const r = td.getBoundingClientRect(), v = document.querySelector('.bz-view').getBoundingClientRect();
    return { w: r.width, inside: r.left >= v.left && r.right <= v.right && r.top >= v.top && r.bottom <= v.bottom, flash: td.classList.contains('bmc-king-flash') };
  });
  assert.ok(jump.w >= 40, `zoomed to king (${jump.w}px)`);
  assert.ok(jump.inside, 'king fully inside the board view');
  assert.ok(jump.flash, 'king cell flashes');
  await page.click('.bz-btn[data-bz=fit]');
  const pos = await page.evaluate(() => {
    const g = APP.game, b = g.board;
    const king = b.tiles.find(t => t.playerNum == 1 && t.type === 'king');
    const enemy = b.tiles.find(t => t.playerNum == 2 && t.type === 'king');
    for (let y = 0; y < 36; y++) for (let x = 0; x < 24; x++) {
      const t = b.getTile(y, x);
      if (t.playerNum && t.playerNum != 1 && t !== enemy) b.setTile(y, x, new g.EmptyTile());
    }
    b.setTile(enemy.yPos, enemy.xPos, new g.EmptyTile());
    b.setTile(king.yPos, king.xPos + 1, enemy);
    b.render();
    return { k: king.yPos * 24 + king.xPos, e: king.yPos * 24 + king.xPos + 1 };
  });
  await page.click(`td[data-idx="${pos.k}"]`);
  await page.click(`td[data-idx="${pos.e}"]`);
  await page.waitForSelector('.bmc-over', { timeout: 5000 });
  const over = await page.evaluate(() => ({ title: document.querySelector('#bmc-over-title').textContent, txt: document.querySelector('.bmc-over').textContent, hud: document.querySelector('.bmc-turn').textContent }));
  assert.equal(over.title, 'Victory!');
  assert.match(over.txt, /Armies taken1/);
  await page.waitForTimeout(300);
  await shot(page, 'desktop-victory');
  await page.click('.bmc-over-view');
  assert.match(await page.textContent('.bmc-turn'), /Victory/);
  assert.ok(await page.isVisible('.bmc-again'), 'HUD offers Play again after closing overlay');
  await page.click('.bmc-again');
  await page.waitForFunction(() => APP.game && !APP.game.bmcOver && APP.game.board.tiles.some(t => t.playerNum == 3));
  assert.match(await page.textContent('.bmc-turn'), /Your turn/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('mobile 390x844: conquered player gets defeat screen instead of a stuck turn', async () => {
  const { ctx, page, errors } = await open({ width: 390, height: 844 }, true, true);
  const kingBtn = await page.evaluate(() => document.querySelector('.bmc-king').getBoundingClientRect().height);
  assert.ok(kingBtn >= 44, 'king button is a 44px tap target');
  await page.evaluate(() => {
    const g = APP.game, b = g.board;
    for (let y = 0; y < 36; y++) for (let x = 0; x < 24; x++) if (b.getTile(y, x).playerNum == 1) b.setTile(y, x, new g.EmptyTile());
    b.render();
    g.endHandler.nextTurn(0);
  });
  await page.waitForSelector('.bmc-over--lose', { timeout: 5000 });
  assert.equal(await page.textContent('#bmc-over-title'), 'Defeated');
  const turn = await page.evaluate(() => APP.game.players_turn);
  await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => APP.game.players_turn), turn, 'AI stops after game over');
  await shot(page, 'mobile-defeat');
  await page.tap('.bmc-over-again');
  await page.waitForFunction(() => APP.game && !APP.game.bmcOver && APP.game.board.tiles.some(t => t.playerNum == 1 && t.type === 'king'));
  assert.equal(await page.$('.bmc-over'), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});
