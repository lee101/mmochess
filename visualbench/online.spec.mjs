// Two-player online flow across two isolated browser contexts.
import { test, expect } from "@playwright/test";

const block = (ctx) => ctx.route(/googlesyndication|google-analytics|twohelixes|platform\.twitter/, (r) => r.abort());
const cell = (page, y, x) => page.locator(`.gameon-board tr:nth-child(${y + 1}) td:nth-child(${x + 1}) > *`);
const hud = (page) => page.locator(".mm-hud__text");
const status = (page) => page.locator(".mm-online__status");

async function move(page, from, to) {
  await cell(page, ...from).click();
  await expect(cell(page, ...to).locator("xpath=..")).toHaveClass(/ws-cell-highlight/);
  await cell(page, ...to).click();
}

test("create room, friend joins by link, moves relay both ways, reconnect resyncs", async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  await block(ctxA); await block(ctxB);
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();

  await a.goto("/");
  await a.getByRole("link", { name: "Play a Friend Online", exact: true }).click();
  await expect(a).toHaveURL(/\/online\/[A-Z0-9]{6}$/);
  await expect(status(a)).toContainText("Waiting for your friend");
  await expect(a.locator(".mm-online__link")).toBeVisible();
  const link = await a.locator(".mm-online__link").inputValue();
  await expect(hud(a)).toHaveText("Your move — you are White");

  await b.goto(link);
  await expect(hud(b)).toHaveText("Waiting for White…");
  await expect(status(a)).toContainText("Opponent connected");
  await expect(status(b)).toContainText("Opponent connected");
  await expect(a.locator(".mm-online__link")).toBeHidden();
  await expect(b.locator(".mm-online-board--flipped")).toHaveCount(1);

  // black cannot move on white's turn
  await cell(b, 1, 6).click();
  await expect(b.locator(".ws-cell-highlight")).toHaveCount(0);

  const t0 = Date.now();
  await move(a, [12, 6], [10, 6]);
  await expect(cell(b, 10, 6)).toHaveClass(/chess-piece--player-1/);
  console.log(`move relay A->B visible in ${Date.now() - t0}ms (incl. 400ms animation)`);
  await expect(hud(b)).toHaveText("Your move — you are Black");
  await expect(hud(a)).toHaveText("Waiting for Black…");

  await move(b, [1, 7], [3, 7]);
  await expect(cell(a, 3, 7)).toHaveClass(/chess-piece--player-2/);
  await expect(hud(a)).toHaveText("Your move — you are White");

  // B reloads: same seat via token, board replayed from the server log
  await b.reload();
  await expect(hud(b)).toHaveText("Waiting for White…");
  await expect(cell(b, 10, 6)).toHaveClass(/chess-piece--player-1/);
  await expect(cell(b, 3, 7)).toHaveClass(/chess-piece--player-2/);

  await move(a, [12, 5], [11, 5]);
  await expect(cell(b, 11, 5)).toHaveClass(/chess-piece--player-1/);
  await expect(hud(b)).toHaveText("Your move — you are Black");

  // a third visitor spectates
  const ctxC = await browser.newContext(); await block(ctxC);
  const c = await ctxC.newPage();
  await c.goto(link);
  await expect(status(c)).toContainText("watching");
  await expect(cell(c, 11, 5)).toHaveClass(/chess-piece--player-1/);
  await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
});

test("expired room shows a way out", async ({ page }) => {
  await page.goto("/online/ZZZZZZ");
  await expect(status(page)).toContainText("expired");
  await expect(page.getByRole("link", { name: "Start a new one" })).toBeVisible();
});
