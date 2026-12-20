// End-to-end game flows. Run: CHROME=<path> npx playwright test  (server on BASE)
import { test, expect } from "@playwright/test";

test.beforeEach(async ({ context }) => {
  await context.route(/googlesyndication|google-analytics|twohelixes|platform\.twitter/, (r) => r.abort());
});

const cell = (page, y, x) => page.locator(`.gameon-board tr:nth-child(${y + 1}) td:nth-child(${x + 1}) > *`);
const hud = (page) => page.locator(".mm-hud__text");

async function move(page, from, to) {
  await cell(page, ...from).click();
  await expect(cell(page, ...to).locator("xpath=..")).toHaveClass(/ws-cell-highlight/);
  await cell(page, ...to).click();
}

test("1v1 hot-seat: white and black alternate moves", async ({ page }) => {
  await page.goto("/classic1v1");
  await expect(hud(page)).toHaveText("White to move");
  await expect(page.locator(".mm-hud__chip")).toHaveCount(2);
  // white pawn double-step from row 12 (in front of the back rank on row 13)
  await move(page, [12, 6], [10, 6]);
  await expect(hud(page)).toHaveText("Black to move");
  await expect(cell(page, 10, 6)).toHaveClass(/chess-piece--player-1/);
  await move(page, [1, 6], [3, 6]);
  await expect(hud(page)).toHaveText("White to move");
  await expect(cell(page, 3, 6)).toHaveClass(/chess-piece--player-2/);
});

test("1v1: cannot move the opponent's pieces", async ({ page }) => {
  await page.goto("/classic1v1");
  await cell(page, 1, 6).click();
  await expect(page.locator(".ws-cell-highlight")).toHaveCount(0);
  await expect(hud(page)).toHaveText("White to move");
});

test("king and queen glyphs are not swapped", async ({ page }) => {
  await page.goto("/classic1v1");
  // classic back row: R N B Q K B N R starting at x=4 on row 13
  await expect(cell(page, 13, 7)).toHaveText("♛");
  await expect(cell(page, 13, 8)).toHaveText("♚");
  // pawns stand in front of the back rank
  await expect(cell(page, 12, 4)).toHaveText("♟");
  await expect(cell(page, 1, 4)).toHaveText("♟");
});

test("6-player vs AI: five computer armies move and hand the turn back", async ({ page }) => {
  await page.goto("/play");
  await expect(hud(page)).toHaveText(/Your move/);
  await expect(page.locator(".mm-hud__chip")).toHaveCount(6);
  const t0 = Date.now();
  await move(page, [2, 3], [1, 3]);
  await expect(hud(page)).toHaveText(/computer/);
  await expect(hud(page)).toHaveText(/Your move/, { timeout: 60_000 });
  const ms = Date.now() - t0;
  console.log(`AI round (5 computer moves incl. animations): ${ms}ms`);
  // each AI army made exactly one move: total pieces unchanged unless captures; board still has 300 pieces or fewer
  const pieces = await page.locator(".chess-piece").count();
  expect(pieces).toBeLessThanOrEqual(300);
  expect(pieces).toBeGreaterThan(290);
});

test("game over modal offers play again", async ({ page }) => {
  await page.goto("/play");
  await expect(hud(page)).toHaveText(/Your move/);
  await page.evaluate(() => APP.game.endHandler.finish([1]));
  await expect(page.locator(".mm-gameover h2")).toHaveText("Victory!");
  await page.locator(".mm-again-btn").click();
  await expect(page.locator(".mm-gameover")).toBeHidden();
  await expect(hud(page)).toHaveText(/Your move/);
  await expect(page.locator(".chess-piece")).toHaveCount(300);
});

test("deep links render the game server-side", async ({ request }) => {
  for (const p of ["/classic1v1", "/classic1v1/ai", "/play", "/versus/3player"]) {
    expect((await request.get(p)).status(), p).toBe(200);
  }
});

// Build a tiny position on the 1v1 board and ask the AI (black, player 2) for its move.
async function aiMoveIn(page, pieces) {
  return page.evaluate((pieces) => {
    const g = APP.game, b = g.board;
    for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) b.setTile(y, x, new g.EmptyTile());
    for (const [type, player, y, x, dir] of pieces) b.setTile(y, x, new g.MainTile(type, player, false, dir || "up"));
    g.players_turn = 2;
    const [from, to] = g.aiHandler.findMaxScoreMove();
    return { from: [from.yPos, from.xPos, from.type], to: [to.yPos, to.xPos, to.type || null] };
  }, pieces);
}

test("AI does not trade its queen for a defended pawn", async ({ page }) => {
  await page.goto("/classic1v1/ai");
  await expect(hud(page)).toHaveText(/Your move/);
  const mv = await aiMoveIn(page, [
    ["king", 1, 13, 1], ["king", 2, 0, 14, "down"],
    ["queen", 2, 5, 5, "down"],
    ["pawn", 1, 7, 7], ["pawn", 1, 8, 8],   // (8,8) defends (7,7) diagonally
  ]);
  expect(mv.to).not.toEqual([7, 7, "pawn"]);
});

test("AI takes a free piece", async ({ page }) => {
  await page.goto("/classic1v1/ai");
  await expect(hud(page)).toHaveText(/Your move/);
  const mv = await aiMoveIn(page, [
    ["king", 1, 13, 1], ["king", 2, 0, 14, "down"],
    ["castle", 2, 5, 5, "down"],
    ["queen", 1, 5, 10],
  ]);
  expect(mv.to).toEqual([5, 10, "queen"]);
});
