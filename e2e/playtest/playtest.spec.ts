import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  startStaticServer,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import { DEMO_ROOT, harness, showIntroSplash, showOutroSplash } from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to the Number Crush difficulty calibration report. A fair Playwright bot scans only visible hex tile numbers and drags chains using real pointer gestures.",
  grade3:
    "At Grade 3, small positive numbers summing to 6 on a compact 6 by 6 grid let an average player chain clears rapidly.",
  normal:
    "At Grade 10 Normal, an 8 by 9 hex board summing to 10 with a 2.6 second combo window balances pace and mental arithmetic.",
  insane:
    "At Insane difficulty, negative numbers, a target sum of 16, straight-line constraints, and hidden running totals demand deliberate scanning.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface VisibleCell {
  q: number;
  r: number;
  value: number | null;
  locked: boolean;
  x: number;
  y: number;
  neighbors: Array<{ q: number; r: number }>;
}

interface NumberCrushVisibleState {
  ready: boolean;
  animating: boolean;
  topology: string;
  rule: {
    id: string;
    target: number;
    minSelection: number;
    maxSelection: number;
    straightLine: boolean;
  };
  cells: VisibleCell[];
}

function cellKey(c: { q: number; r: number }): string {
  return `${c.q},${c.r}`;
}

/**
 * Human-like bounded local search over visible hex tiles.
 * Scans starting from a random subset of cells (bounded by lookahead/scan budget)
 * to find a contiguous path summing to `rule.target`.
 */
function findHumanSumPath(
  state: NumberCrushVisibleState,
  rng: () => number,
  mistakeRate: number,
): { path: VisibleCell[]; isMistake: boolean; nodesScanned: number } | null {
  const byKey = new Map<string, VisibleCell>();
  for (const c of state.cells) {
    if (c.value !== null && !c.locked) {
      byKey.set(cellKey(c), c);
    }
  }
  const available = [...byKey.values()];
  if (available.length < state.rule.minSelection) return null;

  // Shuffle scan order deterministically
  for (let i = available.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [available[i], available[j]] = [available[j], available[i]];
  }

  // Occasional human miscalculation: drag an invalid adjacent pair
  if (rng() < mistakeRate) {
    for (const start of available) {
      for (const nb of start.neighbors) {
        const next = byKey.get(cellKey(nb));
        if (!next || next.value === null || start.value === null) continue;
        if (start.value + next.value !== state.rule.target) {
          return { path: [start, next], isMistake: true, nodesScanned: 2 };
        }
      }
    }
  }

  const { target, minSelection, maxSelection, straightLine } = state.rule;
  let nodesScanned = 0;
  let found: VisibleCell[] | null = null;
  const maxNodes = 900;

  function dfs(
    path: VisibleCell[],
    sum: number,
    visited: Set<string>,
    dir: { q: number; r: number } | null,
  ) {
    if (found || nodesScanned >= maxNodes) return;
    nodesScanned += 1;

    if (path.length >= minSelection && sum === target) {
      found = path.slice();
      return;
    }
    if (path.length >= maxSelection) return;

    const last = path[path.length - 1];
    for (const nb of last.neighbors) {
      const nk = cellKey(nb);
      if (visited.has(nk)) continue;
      const cell = byKey.get(nk);
      if (!cell || cell.value === null) continue;
      const step = { q: cell.q - last.q, r: cell.r - last.r };
      if (straightLine && dir && (step.q !== dir.q || step.r !== dir.r)) {
        continue;
      }
      visited.add(nk);
      path.push(cell);
      dfs(path, sum + cell.value, visited, dir ?? step);
      path.pop();
      visited.delete(nk);
      if (found) return;
    }
  }

  for (const start of available) {
    if (found || nodesScanned >= maxNodes) break;
    const visited = new Set<string>([cellKey(start)]);
    dfs([start], start.value ?? 0, visited, null);
  }

  if (!found) return null;
  return { path: found, isMistake: false, nodesScanned };
}

async function dragHexPath(page: Page, pathCells: VisibleCell[]): Promise<void> {
  if (pathCells.length === 0) return;
  const first = pathCells[0];
  await page.mouse.move(first.x, first.y);
  await page.mouse.down({ button: "left" });
  for (let i = 1; i < pathCells.length; i += 1) {
    const next = pathCells[i];
    await page.mouse.move(next.x, next.y, { steps: 3 });
  }
  await page.mouse.up({ button: "left" });
}

async function runNumberCrushTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
    extraParams: { autostart: 1 },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const pt = (window as any).__cognotikPlaytest;
    return Boolean(pt && pt.getPhase() === "playing" && pt.getVisibleState()?.ready);
  });
  await page.waitForTimeout(160);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  let mistakes = 0;

  while (true) {
    const snap = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
        visible: pt.getVisibleState() as NumberCrushVisibleState,
      };
    });
    if (!snap) break;

    if (!snap.visible.animating) {
      const move = findHumanSumPath(snap.visible, rng, profile.mistakeRate);
      if (move) {
        // Human mental arithmetic scan time scales with nodes scanned, path length & negative/straight constraints
        const hasNeg = move.path.some((c) => (c.value ?? 0) < 0);
        const thinkMs = Math.min(
          950,
          Math.round(
            profile.thinkMs * (0.65 + 0.25 * move.path.length) +
              Math.min(350, move.nodesScanned * 0.6) +
              (snap.visible.rule.straightLine ? 180 : 0) +
              (hasNeg ? 140 : 0),
          ),
        );
        await page.waitForTimeout(thinkMs);
        await dragHexPath(page, move.path);
        if (move.isMistake) {
          mistakes += 1;
        }
        await page.waitForTimeout(120);
      } else {
        // No valid move found on board; click New Board cleanly via real button
        const newBoardBtn = page.locator("#btn-new-board");
        if (await newBoardBtn.isVisible().catch(() => false)) {
          await newBoardBtn.click();
          await page.waitForTimeout(200);
        }
      }
    } else {
      await page.waitForTimeout(80);
    }

    if (!capturedMid && options?.captureMid && watchdog.elapsedMs() >= Math.min(3500, maxMs * 0.45)) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${snap.metrics.score}:${snap.metrics.moves}:${mistakes}`;
    const status = watchdog.tick(fp);
    if (status !== "ok") {
      outcome = status;
      break;
    }
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "number-crush",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "hex",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? 0,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("Number Crush — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "Number Crush — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "Number Crush — Difficulty Playtest & Calibration Report",
      projectName: "Number Crush",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "Number Crush",
        subtitle: "Fair Simulated Player · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runNumberCrushTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live fair-bot hex clearing at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runNumberCrushTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "number-crush",
        gameTitle: "Number Crush",
        archetype: "Hex Arithmetic / Endless Score",
        scoringMode: "endless-score",
        notes: [
          `Fair pointer-driven bot (average profile: ${SKILL_PROFILES.average.thinkMs}ms base scan time, ${Math.round(SKILL_PROFILES.average.mistakeRate * 100)}% miscalculation rate).`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
