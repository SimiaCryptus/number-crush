import { expect, test } from "@playwright/test";
import {
  demoClick,
  demoDragPath,
  demoSelect,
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
    "Number Crush ships with ten built-in mathematical rules. Each one turns the same hexagonal grid into a completely different puzzle.",
  productSetup:
    "Let us switch the constraint rule to Product equals target. Notice the target value automatically updates to twelve.",
  productPlay:
    "Now we trace adjacent tiles whose product equals twelve — such as three times four or two times six — to clear them from the board.",
  ascendingSetup:
    "Returning to settings, let us pick Values strictly ascending. Target-less rules automatically hide the Target Value field.",
  ascendingPlay:
    "With strictly ascending active, any connected chain whose numbers rise at every step clears cleanly.",
  factorSetup:
    "Finally, let us try Tiles share a common factor greater than one, rewarding players who spot shared divisors like twos, threes, or fives.",
  factorPlay:
    "Trace neighboring multiples that share a common divisor to clear the cluster and keep the score climbing.",
  outro:
    "From sums and products to sequences and shared factors, Number Crush lets you pick the math challenge you want.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "02-arithmetic-rules",
    title: "Episode 2 — Constraint Rules Explorer",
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

test("Episode 2: Switching between Product, Strictly Ascending, and Shared Factor rules", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 2",
    title: "Constraint Rules Explorer",
    subtitle: "Switch between Product = 12, Strictly Ascending, and Shared Factor puzzles.",
    commands: ["Product = 12", "Ascending", "Shared Factor"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#config-menu")).toBeVisible();
  await narrator.say(page, NARRATION.intro);

  // 1. Product equals 12
  await narrator.speakDuring(page, NARRATION.productSetup, async () => {
    await demoSelect(page, page.locator("#cfg-rule"), "productEquals", paced, 400);
    await expect(page.locator("#cfg-target")).toHaveValue("12");
    await demoClick(page, page.locator("#config-form button[type='submit']"), paced, 400);
    await waitForGameReady(page);
  });
  await expect(page.locator("#rule-desc")).toContainText("12");

  const productPath = await findValidPath(page, { fallbackValues: [3, 4] });
  expect(productPath.length).toBeGreaterThanOrEqual(2);
  await narrator.speakDuring(page, NARRATION.productPlay, async () => {
    await demoDragPath(page, productPath, paced, { holdBeforeReleaseMs: paced ? 450 : 0 });
    await waitForBoardIdle(page);
  });
  expect(Number(await page.locator("#score").textContent())).toBeGreaterThan(0);
  await demo.capture(page, "rule-product", "Product equals 12 rule active with a cleared match.");

  // 2. Strictly ascending (target-less rule)
  await narrator.speakDuring(page, NARRATION.ascendingSetup, async () => {
    await demoClick(page, page.locator("#restart-btn"), paced, 350);
    await expect(page.locator("#config-menu")).toBeVisible();
    await demoSelect(page, page.locator("#cfg-rule"), "ascending", paced, 400);
    await expect(page.locator("#cfg-target-field")).toBeHidden();
    await demoClick(page, page.locator("#config-form button[type='submit']"), paced, 400);
    await waitForGameReady(page);
  });

  const ascPath = await findValidPath(page, {
    minLen: 3,
    preferLonger: true,
    fallbackValues: [2, 5, 8],
  });
  expect(ascPath.length).toBeGreaterThanOrEqual(3);
  await narrator.speakDuring(page, NARRATION.ascendingPlay, async () => {
    await demoDragPath(page, ascPath, paced, { holdBeforeReleaseMs: paced ? 450 : 0 });
    await waitForBoardIdle(page);
  });
  expect(Number(await page.locator("#score").textContent())).toBeGreaterThan(0);
  await demo.capture(page, "rule-ascending", "Strictly ascending rule with a multi-tile chain cleared.");

  // 3. Shared common factor (> 1)
  await narrator.speakDuring(page, NARRATION.factorSetup, async () => {
    await demoClick(page, page.locator("#restart-btn"), paced, 350);
    await expect(page.locator("#config-menu")).toBeVisible();
    await demoSelect(page, page.locator("#cfg-rule"), "sharedFactor", paced, 400);
    await demoClick(page, page.locator("#config-form button[type='submit']"), paced, 400);
    await waitForGameReady(page);
  });

  const factorPath = await findValidPath(page, {
    minLen: 3,
    preferLonger: true,
    fallbackValues: [2, 4, 6],
  });
  expect(factorPath.length).toBeGreaterThanOrEqual(2);
  await narrator.speakDuring(page, NARRATION.factorPlay, async () => {
    await demoDragPath(page, factorPath, paced, { holdBeforeReleaseMs: paced ? 450 : 0 });
    await waitForBoardIdle(page);
  });
  expect(Number(await page.locator("#score").textContent())).toBeGreaterThan(0);
  await demo.capture(page, "rule-shared-factor", "Shared common factor rule active and scored.");

  await narrator.say(page, NARRATION.outro);
  await showOutroSplash(page, narrator);
});
