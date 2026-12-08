import { expect, test } from "@playwright/test";
import {
  demoClick,
  demoDragPath,
  demoSetNumber,
  findValidPath,
  installDemoCursor,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  waitForBoardIdle,
  waitForGameReady,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Beyond rules, Number Crush lets you reshape the board geometry, tile value range, and selection constraints.",
  configure:
    "Let us build a compact six-by-seven board with larger tiles, a target sum of five, and negative numbers down to minus five.",
  toggles:
    "We also enable Enforce straight-line selections so chains must stay collinear, and Suppress zero-valued tiles to keep every tile meaningful.",
  launch:
    "Start the game to see the larger hex tiles populated with signed positive and negative values.",
  negClear:
    "Now we can combine a positive tile with a negative tile along a straight axial line to hit our target sum of five.",
  secondClear:
    "Every straight-line clear collapses the columns cleanly and refills with new signed non-zero tiles.",
  outro:
    "Custom dimensions, signed integers, and straight-line mode let you dial in everything from casual warmups to tactical brainteasers.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "03-custom-board-and-constraints",
    title: "Episode 3 — Custom Boards, Straight Lines & Negatives",
    narrationLines: Object.values(NARRATION),
  });
});

test.beforeEach(({}, testInfo) => {
  ep?.demo.startSection(testInfo.title);
});

test.afterEach(async ({ page }, testInfo) => {
  const video = page.video();
  if (video) {
    rawVideoPath = await video.path();
  }
  passed = testInfo.status === "passed";
  ep?.demo.endSection(passed ? "passed" : "failed", testInfo.duration);
});

test.afterAll(async () => {
  await ep?.stopAll(passed, rawVideoPath);
});

test("Episode 3: Custom grid size, negative tiles, suppress zero, and straight-line mode", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 3",
    title: "Custom Boards & Straight Lines",
    subtitle: "Configure negative tiles, zero suppression, custom board sizes, and straight-line hex chains.",
    commands: ["6×7 Grid", "Values -5..9", "Straight Line"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#config-menu")).toBeVisible();
  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.configure, async () => {
    await demoSetNumber(page, "#cfg-target", "5", paced);
    await demoSetNumber(page, "#cfg-cols", "6", paced);
    await demoSetNumber(page, "#cfg-rows", "7", paced);
    await demoSetNumber(page, "#cfg-size", "36", paced);
    await demoSetNumber(page, "#cfg-val-min", "-5", paced);
  });

  await narrator.speakDuring(page, NARRATION.toggles, async () => {
    await demoClick(page, page.locator("#cfg-straight-line"), paced, 300);
    await demoClick(page, page.locator("#cfg-suppress-zero"), paced, 300);
  });
  await expect(page.locator("#cfg-straight-line")).toBeChecked();
  await expect(page.locator("#cfg-suppress-zero")).toBeChecked();
  await demo.capture(
    page,
    "custom-config",
    "Custom 6×7 board with target 5, negative values (-5..9), straight-line mode, and zero suppression.",
  );

  await narrator.speakDuring(page, NARRATION.launch, async () => {
    await demoClick(page, page.locator("#config-form button[type='submit']"), paced, 450);
    await expect(page.locator("#game-area")).toBeVisible();
    await waitForGameReady(page);
  });

  // Verify no zero-valued tiles exist on the board.
  const hasZero = await page.evaluate(() => {
    const g = (window as any).__numberCrush;
    return Array.from(g.board.tiles.values()).some((t: any) => t.value === 0);
  });
  expect(hasZero).toBe(false);
  await demo.capture(page, "signed-hex-board", "Compact 6×7 hex board with signed non-zero tiles.");

  // Straight-line clear involving a negative tile
  const negPath = await findValidPath(page, {
    requireNegative: true,
    fallbackValues: [8, -3],
  });
  expect(negPath.length).toBeGreaterThanOrEqual(2);
  await narrator.speakDuring(page, NARRATION.negClear, async () => {
    await demoDragPath(page, negPath, paced, { holdBeforeReleaseMs: paced ? 480 : 0 });
    await waitForBoardIdle(page);
  });
  const score1 = Number(await page.locator("#score").textContent());
  expect(score1).toBeGreaterThan(0);
  await demo.capture(page, "negative-clear", `Cleared a signed straight-line sum of 5 (Score: ${score1}).`);

  // Second straight-line clear
  const secondPath = await findValidPath(page, { fallbackValues: [7, -2] });
  expect(secondPath.length).toBeGreaterThanOrEqual(2);
  await narrator.speakDuring(page, NARRATION.secondClear, async () => {
    await demoDragPath(page, secondPath, paced, { holdBeforeReleaseMs: paced ? 400 : 0 });
    await waitForBoardIdle(page);
  });
  const score2 = Number(await page.locator("#score").textContent());
  expect(score2).toBeGreaterThan(score1);
  await demo.capture(page, "straight-line-cascade", `Columns refilled after second straight-line clear (Score: ${score2}).`);

  await narrator.say(page, NARRATION.outro);
  await showOutroSplash(page, narrator);
});
