import { expect, test } from "@playwright/test";
import {
  demoClick,
  demoDragPath,
  findExtraNeighbor,
  findInvalidPath,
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
  setup:
    "Welcome to Number Crush, a hexagonal arithmetic puzzle. We start on the Game Setup screen with the default rule: connect adjacent tiles that sum to ten.",
  launch:
    "Click Start Game to generate the eight-by-nine hex board, complete with glowing OKLCH tile palettes and live score HUD.",
  firstClear:
    "Drag across neighboring hex tiles to trace a chain. The live indicator tracks your running sum, and releasing a match bursts the tiles and drops fresh ones down.",
  backtrack:
    "Changed your mind mid-drag? Slide back onto the previous tile to undo the last step before releasing.",
  combo:
    "Chain two clears within the combo window to build a multiplier. Watch the HUD bump from times one to times two and times three with extra particle bursts.",
  reject:
    "If a selection misses the target sum, the board shakes and sparks red so you get immediate feedback without losing your board.",
  outro:
    "That is the core loop of Number Crush: trace, clear, cascade, and chain combos across the hex grid.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "01-basics-and-combos",
    title: "Episode 1 — Hex Board Basics & Combos",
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

test("Episode 1: Hex board basics, backtracking, and combo chains", async ({ page }) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 1",
    title: "Hex Board Basics & Combos",
    subtitle: "Trace adjacent hex chains that sum to 10, backtrack mid-drag, and stack combo multipliers.",
    commands: ["Sum = 10", "Drag & Backtrack", "Combo ×3"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#config-menu")).toBeVisible();
  await narrator.say(page, NARRATION.setup);
  await demo.capture(page, "setup-menu", "Game Setup screen configured for Sum equals 10.");

  await narrator.speakDuring(page, NARRATION.launch, async () => {
    await demoClick(page, page.locator("#config-form button[type='submit']"), paced, 450);
    await expect(page.locator("#game-area")).toBeVisible();
    await waitForGameReady(page);
  });
  await demo.capture(page, "initial-board", "Fresh 8×9 hexagonal board with Score and Combo HUD.");

  // First clear
  const firstPath = await findValidPath(page, { fallbackValues: [4, 6] });
  expect(firstPath.length).toBeGreaterThanOrEqual(2);
  await narrator.speakDuring(page, NARRATION.firstClear, async () => {
    await demoDragPath(page, firstPath, paced, { holdBeforeReleaseMs: paced ? 480 : 0 });
    await waitForBoardIdle(page);
  });
  const scoreAfterFirst = Number(await page.locator("#score").textContent());
  expect(scoreAfterFirst).toBeGreaterThan(0);
  await demo.capture(page, "first-clear", `First valid clear resolved (Score: ${scoreAfterFirst}).`);

  // Backtrack demonstration + clear
  const secondPath = await findValidPath(page, { fallbackValues: [3, 7] });
  expect(secondPath.length).toBeGreaterThanOrEqual(2);
  const detour = await findExtraNeighbor(
    page,
    secondPath[secondPath.length - 1],
    secondPath,
  );
  await narrator.speakDuring(page, NARRATION.backtrack, async () => {
    await demoDragPath(page, secondPath, paced, {
      backtrackVia: detour,
      holdBeforeReleaseMs: paced ? 360 : 0,
    });
    await waitForBoardIdle(page);
  });

  // Rapid combo chain (2 quick clears inside the 2.6s combo window)
  let peakCombo = "";
  await narrator.speakDuring(page, NARRATION.combo, async () => {
    const comboPath1 = await findValidPath(page, { maxLen: 2, fallbackValues: [5, 5] });
    expect(comboPath1.length).toBeGreaterThanOrEqual(2);
    await demoDragPath(page, comboPath1, paced, {
      glideSteps: paced ? 4 : 2,
      preClickMs: 50,
      holdBeforeReleaseMs: paced ? 80 : 0,
      postDelayMs: paced ? 60 : 0,
      stepMs: 0,
    });
    await waitForBoardIdle(page);

    const comboPath2 = await findValidPath(page, { maxLen: 2, fallbackValues: [2, 8] });
    expect(comboPath2.length).toBeGreaterThanOrEqual(2);
    await demoDragPath(page, comboPath2, paced, {
      glideSteps: paced ? 4 : 2,
      preClickMs: 50,
      holdBeforeReleaseMs: paced ? 80 : 0,
      postDelayMs: paced ? 80 : 0,
      stepMs: 0,
    });
    await waitForBoardIdle(page);

    peakCombo = (await page.locator("#combo").textContent()) ?? "";
    await demo.capture(page, "combo-chain", `Stacked combo multiplier active (${peakCombo}).`);
  });
  expect(peakCombo).toMatch(/×[2-9]/);

  // Invalid selection rejection feedback
  const scoreBeforeReject = Number(await page.locator("#score").textContent());
  const badPath = await findInvalidPath(page);
  expect(badPath.length).toBe(2);
  await narrator.speakDuring(page, NARRATION.reject, async () => {
    await demoDragPath(page, badPath, paced, {
      holdBeforeReleaseMs: paced ? 300 : 0,
      postDelayMs: paced ? 450 : 0,
    });
  });
  expect(Number(await page.locator("#score").textContent())).toBe(scoreBeforeReject);
  await demo.capture(page, "invalid-reject", "Invalid selection is rejected with red burst particles and shake.");

  await narrator.say(page, NARRATION.outro);
  await showOutroSplash(page, narrator);
});
