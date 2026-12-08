import { expect, test } from "@playwright/test";
import {
  demoClick,
  demoDragPath,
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
    "Number Crush pairs perceptual OKLCH themes from ThemeCAD with a procedural Tartlet soundtrack that reacts live to your play.",
  startBoard:
    "Let us launch a game in the default Synthwave theme, then explore how switching palettes repaints both the interface and every canvas hex tile.",
  blueprint:
    "Open the Theme picker and select Blueprint for a crisp technical dark palette with gold accents.",
  matcha:
    "Prefer a bright workspace? Matcha switches cleanly to a high-contrast light scheme while keeping every digit legible.",
  highContrast:
    "And High Contrast maximizes luminance separation for accessibility alongside digit-driven gameplay.",
  synthDrawer:
    "Next, open the Synth drawer to inspect the live Tartlet adaptive soundtrack player, whose parameters morph with your selection length and combo streaks.",
  playWithSynth:
    "You can also toggle Sound on or off at any time from the top bar, or clear hex chains right alongside the live synth readout.",
  outro:
    "Accessible OKLCH palettes and procedural Web Audio make Number Crush crisp to read and satisfying to play in any environment.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "04-themes-and-synth-audio",
    title: "Episode 4 — Perceptual Themes & Adaptive Soundtrack",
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

test("Episode 4: Live OKLCH theme switching and Tartlet adaptive synth drawer", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 4",
    title: "Themes & Adaptive Soundtrack",
    subtitle: "Switch OKLCH dark and light themes live and inspect the procedural Tartlet synth drawer.",
    commands: ["8 OKLCH Themes", "High Contrast", "Tartlet Synth"],
  });

  await page.goto(appUrl);
  await expect(page.locator("#config-menu")).toBeVisible();
  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.startBoard, async () => {
    await demoClick(page, page.locator("#config-form button[type='submit']"), paced, 400);
    await expect(page.locator("#game-area")).toBeVisible();
    await waitForGameReady(page);
  });
  await demo.capture(page, "theme-synthwave", "Active board rendered in the default Synthwave theme.");

  // Helper to pick a theme from the dropdown
  const selectTheme = async (themeId: string) => {
    await demoClick(page, page.locator(".theme-trigger"), paced, 260);
    await demoClick(page, page.locator(`.theme-option[data-theme-id="${themeId}"]`), paced, 380);
    await expect(page.locator("html")).toHaveAttribute("data-theme", themeId);
  };

  await narrator.speakDuring(page, NARRATION.blueprint, async () => {
    await selectTheme("hydroZone");
  });
  await demo.capture(page, "theme-blueprint", "Live switch to the Hydro Zone dark OKLCH palette.");

  await narrator.speakDuring(page, NARRATION.matcha, async () => {
    await selectTheme("powerUp");
  });
  await demo.capture(page, "theme-matcha", "Live switch to the Power Up light OKLCH palette.");

  await narrator.speakDuring(page, NARRATION.highContrast, async () => {
    await selectTheme("hardcoreMode");
  });
  await demo.capture(page, "theme-high-contrast", "High Contrast theme for maximum luminance separation.");

  // Open Synth drawer
  await narrator.speakDuring(page, NARRATION.synthDrawer, async () => {
    await demoClick(page, page.locator("#btn-audio-drawer"), paced, 400);
    await expect(page.locator("#audio-drawer")).toBeVisible();
    await expect(page.locator("#btn-audio-drawer")).toHaveAttribute("aria-expanded", "true");
  });
  await demo.capture(page, "synth-drawer-open", "Tartlet Adaptive Soundtrack drawer expanded above the board.");

  // Toggle mute/unmute and play a clear with synth visible
  await narrator.speakDuring(page, NARRATION.playWithSynth, async () => {
    await demoClick(page, page.locator("#btn-mute"), paced, 320);
    await expect(page.locator("#btn-mute")).toHaveAttribute("aria-pressed", "true");
    await demoClick(page, page.locator("#btn-mute"), paced, 320);
    await expect(page.locator("#btn-mute")).toHaveAttribute("aria-pressed", "false");

    const matchPath = await findValidPath(page, { fallbackValues: [4, 6] });
    expect(matchPath.length).toBeGreaterThanOrEqual(2);
    await demoDragPath(page, matchPath, paced, { holdBeforeReleaseMs: paced ? 380 : 0 });
    await waitForBoardIdle(page);
  });
  expect(Number(await page.locator("#score").textContent())).toBeGreaterThan(0);
  await demo.capture(page, "synth-and-clear", "Cleared hex chain while the Tartlet synth drawer is open.");

  await narrator.say(page, NARRATION.outro);
  await showOutroSplash(page, narrator);
});
