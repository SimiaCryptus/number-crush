import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import type { Page } from "@playwright/test";
import { DemoReport } from "../demoReport";
import { DemoNarrator } from "../narrator";
import { createSplashHelpers } from "./splash";
import { demoClick, demoSelect, demoType, installDemoCursor } from "./uiMotion";

export { demoClick, demoSelect, demoType, installDemoCursor };

const PROJECT_NAME = "Number Crush";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
export const DEMO_ROOT = path.join(REPO_ROOT, "demo");
export const SERIES_DIR = path.join(DEMO_ROOT, "series");
const TOKENS_CSS_PATH = path.join(REPO_ROOT, "tokens.css");

const splash = createSplashHelpers({
  brandLabel: "Number Crush · Hex Arithmetic Puzzle",
  repoUrl: "https://games.cognotik.com/games/number-crush/index.html",
  installCmd: "npm run dev",
  tokensCssPath: TOKENS_CSS_PATH,
});

export const { showIntroSplash, showOutroSplash } = splash;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".tartlet": "text/plain; charset=utf-8",
};

interface LocalServer {
  url: string;
  stop: () => Promise<void>;
}

async function startNumberCrushServer(): Promise<LocalServer> {
  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? "/";
    const pathname = decodeURIComponent(rawUrl.split("?")[0] || "/");

    // Stub top-level site chrome assets so demo runs stay self-contained without 404 noise.
    if (pathname === "/js/game-bar.js") {
      res.writeHead(200, {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end("");
      return;
    }
    if (pathname === "/app.webmanifest") {
      res.writeHead(200, {
        "Content-Type": "application/manifest+json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end("{}");
      return;
    }

    const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const filePath = path.resolve(REPO_ROOT, rel);
    if (!filePath.startsWith(REPO_ROOT)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }

    if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    });
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind local Number Crush server");
  }
  const url = `http://127.0.0.1:${addr.port}/`;
  return {
    url,
    stop: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export interface EpisodeContext {
  slug: string;
  title: string;
  appUrl: string;
  demo: DemoReport;
  narrator: DemoNarrator;
  stopAll: (passed: boolean, rawVideoPath?: string) => Promise<void>;
}

export async function setupEpisode(options: {
  slug: string;
  title: string;
  narrationLines: readonly string[];
}): Promise<EpisodeContext> {
  const episodeDir = path.join(SERIES_DIR, options.slug);
  const demo = new DemoReport({
    demoDir: episodeDir,
    demoRoot: DEMO_ROOT,
    title: options.title,
    projectName: PROJECT_NAME,
    tokensCssPath: TOKENS_CSS_PATH,
  });
  const narrator = new DemoNarrator();

  demo.init();
  await narrator.prerender(options.narrationLines);

  if (process.env.DEMO_THEME?.trim()) {
    demo.setTheme(process.env.DEMO_THEME.trim());
  } else {
    demo.setTheme("synthwave");
  }

  const server = await startNumberCrushServer();

  return {
    slug: options.slug,
    title: options.title,
    appUrl: server.url,
    demo,
    narrator,
    stopAll: async (passed: boolean, rawVideoPath?: string) => {
      try {
        if (passed && narrator.enabled && rawVideoPath) {
          const composed = narrator.composeVideo(
            rawVideoPath,
            demo.demoDir,
            "video",
          );
          demo.setVideo({
            videoRelPath: path.basename(composed.videoPath),
            srtRelPath: path.basename(composed.srtPath),
            vttRelPath: path.basename(composed.vttPath),
            ttsProvider: composed.provider,
            durationSec: composed.durationSec,
            cueCount: composed.cueCount,
          });
        }
      } finally {
        narrator.cleanup();
        demo.write();
        await server.stop();
      }
    },
  };
}

export interface HexPoint {
  q: number;
  r: number;
  value: number;
  x: number;
  y: number;
}

/** Wait until window.__numberCrush is initialized and has rendered a frame. */
export async function waitForGameReady(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = (window as any).__numberCrush;
    return Boolean(g && g.board && g.board.grid && g.rules && g.selection);
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/** Wait until any gravity/refill animation finishes. */
export async function waitForBoardIdle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const g = (window as any).__numberCrush;
    return Boolean(g && !g._animating);
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      ),
  );
}

export interface FindPathOptions {
  minLen?: number;
  maxLen?: number;
  requireNegative?: boolean;
  preferLonger?: boolean;
  /** Optional fallback tile values to seed along a legal path if none is found on a random board. */
  fallbackValues?: number[];
}

/**
 * Searches the live hex board for a contiguous valid path satisfying the
 * active rule and selection constraints (including straightLine mode).
 * Returns viewport client coordinates for every tile in the path.
 */
export async function findValidPath(
  page: Page,
  options: FindPathOptions = {},
): Promise<HexPoint[]> {
  await waitForBoardIdle(page);
  return page.evaluate((opts) => {
    const game = (window as any).__numberCrush;
    if (!game) throw new Error("Game not initialized");
    const { board, rules, selection, canvas } = game;
    const grid = board.grid;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / canvas.width;
    const scaleY = rect.height / canvas.height;

    const minLen = Math.max(selection.minLength, opts.minLen ?? selection.minLength);
    const maxLen = Math.min(selection.maxLength, opts.maxLen ?? selection.maxLength);
    const straightLine = Boolean(selection.straightLine);
    const requireNegative = Boolean(opts.requireNegative);

    const toClient = (coord: { q: number; r: number }) => {
      const p = grid.toPixel(coord);
      const tile = board.getTile(coord);
      return {
        q: coord.q,
        r: coord.r,
        value: tile ? tile.value : 0,
        x: Math.round(rect.left + p.x * scaleX),
        y: Math.round(rect.top + p.y * scaleY),
      };
    };

    const key = (c: { q: number; r: number }) => `${c.q},${c.r}`;
    const cells = grid.allCells();

    const matches: Array<Array<{ q: number; r: number }>> = [];

    function dfs(
      pathCoords: Array<{ q: number; r: number }>,
      visited: Set<string>,
      dir: { q: number; r: number } | null,
    ) {
      if (matches.length >= 24) return;
      if (pathCoords.length >= minLen) {
        const tiles = pathCoords.map((c) => board.getTile(c)).filter(Boolean);
        if (tiles.length === pathCoords.length) {
          const hasNeg = !requireNegative || tiles.some((t: any) => t.value < 0);
          if (hasNeg && rules.evaluate(tiles).valid) {
            matches.push(pathCoords.slice());
            if (!opts.preferLonger && matches.length >= 8) return;
          }
        }
      }
      if (pathCoords.length >= maxLen) return;

      const last = pathCoords[pathCoords.length - 1];
      const nbrs = grid.neighbors(last);
      for (const n of nbrs) {
        const nk = key(n);
        if (visited.has(nk)) continue;
        const step = { q: n.q - last.q, r: n.r - last.r };
        if (straightLine && dir && (step.q !== dir.q || step.r !== dir.r)) {
          continue;
        }
        visited.add(nk);
        pathCoords.push(n);
        dfs(pathCoords, visited, dir ?? step);
        pathCoords.pop();
        visited.delete(nk);
      }
    }

    for (const start of cells) {
      if (matches.length >= 24) break;
      const visited = new Set<string>([key(start)]);
      dfs([start], visited, null);
    }

    if (matches.length > 0) {
      if (opts.preferLonger) {
        matches.sort((a, b) => b.length - a.length);
      }
      return matches[0].map(toClient);
    }

    // Deterministic fallback: if a random board has no legal path for a strict
    // rule (e.g. straight-line + negatives), seed a clean central path with
    // caller-supplied values so the demo never flakes.
    if (opts.fallbackValues && opts.fallbackValues.length >= minLen) {
      const wantLen = opts.fallbackValues.length;
      const directions = [
        { q: 1, r: 0 },
        { q: 0, r: 1 },
        { q: -1, r: 1 },
      ];
      const mid = cells[Math.floor(cells.length / 2)];
      for (const start of [mid, ...cells]) {
        for (const d of directions) {
          const line: Array<{ q: number; r: number }> = [];
          let cur = start;
          for (let i = 0; i < wantLen; i++) {
            if (!grid.has(cur)) break;
            line.push(cur);
            cur = { q: cur.q + d.q, r: cur.r + d.r };
          }
          if (line.length === wantLen) {
            line.forEach((c, idx) => {
              const t = board.getTile(c);
              if (t) t.value = opts.fallbackValues![idx];
            });
            game._draw();
            return line.map(toClient);
          }
        }
      }
    }

    return [];
  }, options);
}

/**
 * Finds a 2-tile adjacent path that is guaranteed to be INVALID under the
 * active rule (useful for demonstrating rejection feedback).
 */
export async function findInvalidPath(page: Page): Promise<HexPoint[]> {
  await waitForBoardIdle(page);
  return page.evaluate(() => {
    const game = (window as any).__numberCrush;
    if (!game) throw new Error("Game not initialized");
    const { board, rules, canvas } = game;
    const grid = board.grid;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width / canvas.width;
    const scaleY = rect.height / canvas.height;

    const toClient = (coord: { q: number; r: number }) => {
      const p = grid.toPixel(coord);
      const tile = board.getTile(coord);
      return {
        q: coord.q,
        r: coord.r,
        value: tile ? tile.value : 0,
        x: Math.round(rect.left + p.x * scaleX),
        y: Math.round(rect.top + p.y * scaleY),
      };
    };

    for (const c of grid.allCells()) {
      const t1 = board.getTile(c);
      if (!t1) continue;
      for (const n of grid.neighbors(c)) {
        const t2 = board.getTile(n);
        if (!t2) continue;
        if (!rules.evaluate([t1, t2]).valid) {
          return [toClient(c), toClient(n)];
        }
      }
    }
    return [];
  });
}

/**
 * Finds an adjacent hex neighbor of `target` that is not in `exclude` — useful
 * for demonstrating drag-back (backtracking) or straight-line blocking.
 */
export async function findExtraNeighbor(
  page: Page,
  from: HexPoint,
  exclude: HexPoint[],
): Promise<HexPoint | null> {
  return page.evaluate(
    ({ fromCoord, excludeCoords }) => {
      const game = (window as any).__numberCrush;
      if (!game) return null;
      const { board, canvas } = game;
      const grid = board.grid;
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width / canvas.width;
      const scaleY = rect.height / canvas.height;
      const exSet = new Set(excludeCoords.map((c) => `${c.q},${c.r}`));

      for (const n of grid.neighbors(fromCoord)) {
        if (exSet.has(`${n.q},${n.r}`)) continue;
        const p = grid.toPixel(n);
        const tile = board.getTile(n);
        return {
          q: n.q,
          r: n.r,
          value: tile ? tile.value : 0,
          x: Math.round(rect.left + p.x * scaleX),
          y: Math.round(rect.top + p.y * scaleY),
        };
      }
      return null;
    },
    { fromCoord: from, excludeCoords: exclude },
  );
}

/**
 * Smoothly drags across a sequence of hex tile coordinates on the canvas,
 * updating the visible demo cursor along the way.
 */
export async function demoDragPath(
  page: Page,
  points: HexPoint[],
  paced: boolean,
  options: {
    holdBeforeReleaseMs?: number;
    postDelayMs?: number;
    stepMs?: number;
    glideSteps?: number;
    preClickMs?: number;
    /** Optional detour tile to visit before the last tile and backtrack from. */
    backtrackVia?: HexPoint | null;
  } = {},
): Promise<void> {
  if (points.length === 0) throw new Error("demoDragPath called with empty path");

  const holdBeforeReleaseMs = options.holdBeforeReleaseMs ?? (paced ? 420 : 0);
  const postDelayMs = options.postDelayMs ?? (paced ? 500 : 0);
  const stepMs = options.stepMs ?? (paced ? 22 : 0);
  const glideSteps = options.glideSteps ?? (paced ? 10 : 2);
  const preClickMs = options.preClickMs ?? 240;

  const glide = async (
    from: { x: number; y: number },
    to: { x: number; y: number },
    steps: number,
  ) => {
    for (let s = 1; s <= steps; s++) {
      const nx = Math.round(from.x + ((to.x - from.x) * s) / steps);
      const ny = Math.round(from.y + ((to.y - from.y) * s) / steps);
      await page.mouse.move(nx, ny);
      if (paced) {
        await page.evaluate(
          ([cx, cy]) => (window as any).__demoCursorMove?.(cx, cy),
          [nx, ny],
        );
        if (stepMs > 0) await page.waitForTimeout(stepMs);
      }
    }
  };

  const first = points[0];
  if (paced) {
    await page.evaluate(
      ([cx, cy]) => (window as any).__demoCursorMove?.(cx, cy),
      [first.x, first.y],
    );
    await page.mouse.move(first.x, first.y, { steps: Math.min(glideSteps, 10) });
    if (preClickMs > 0) await page.waitForTimeout(preClickMs);
    await page.evaluate(
      ([cx, cy]) => (window as any).__demoCursorClick?.(cx, cy),
      [first.x, first.y],
    );
  } else {
    await page.mouse.move(first.x, first.y);
  }

  await page.mouse.down({ button: "left" });
  if (paced && preClickMs > 0) await page.waitForTimeout(Math.min(160, preClickMs));

  let current = first;
  for (let i = 1; i < points.length; i++) {
    const next = points[i];
    await glide(current, next, glideSteps);
    if (paced && preClickMs > 0) await page.waitForTimeout(Math.min(120, preClickMs));
    current = next;
  }

  // Optional backtrack showcase: extend onto an extra neighbor, pause, then drag back.
  if (options.backtrackVia) {
    await glide(current, options.backtrackVia, glideSteps);
    if (paced) await page.waitForTimeout(320);
    await glide(options.backtrackVia, current, glideSteps);
    if (paced) await page.waitForTimeout(260);
  }

  if (holdBeforeReleaseMs > 0) {
    await page.waitForTimeout(holdBeforeReleaseMs);
  }

  await page.mouse.up({ button: "left" });

  if (postDelayMs > 0) {
    await page.waitForTimeout(postDelayMs);
  }
}

/** Sets a numeric input's value cleanly with cursor focus and typing in paced mode. */
export async function demoSetNumber(
  page: Page,
  selector: string,
  value: string,
  paced: boolean,
): Promise<void> {
  const input = page.locator(selector);
  await demoClick(page, input, paced, paced ? 160 : 0);
  if (paced) {
    await input.fill("");
    await demoType(page, input, value, true, 180);
  } else {
    await input.fill(value);
  }
}
