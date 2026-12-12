import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DIFFICULTY_LEVELS } from '../src/difficultySync.js';
import { getDifficultyConfig } from '../src/difficultyConfig.js';
import { Board } from '../src/model/Board.js';
import { createSeededRng } from '../src/model/rng.js';
import { makeRule } from '../src/rules/rules/index.js';
import { Selection } from '../src/input/Selection.js';

function countValidMoves(board, rule, { minSelection, maxSelection, straightLine }) {
  let found = 0;
  const cells = board.grid.allCells();

  function dfs(path) {
    if (path.length >= minSelection) {
      const tiles = path.map((c) => board.getTile(c));
      if (rule.validate(tiles)) {
        found += 1;
        return;
      }
    }
    if (path.length >= maxSelection || found >= 5) return;

    const last = path[path.length - 1];
    for (const next of board.neighborCoords(last)) {
      const sel = new Selection({
        minLength: minSelection,
        maxLength: maxSelection,
        straightLine,
        areNeighborsFn: (a, b) => board.grid.areNeighbors(a, b),
      });
      let ok = true;
      for (const c of path) {
        if (!sel.add(c)) {
          ok = false;
          break;
        }
      }
      if (ok && sel.add(next)) {
        dfs([...path, next]);
        if (found >= 5) return;
      }
    }
  }

  for (const cell of cells) {
    dfs([cell]);
    if (found >= 5) return found;
  }
  return found;
}

describe('difficultyConfig calibration', () => {
  it('produces valid, finite parameters for all 11 canonical levels', () => {
    assert.equal(DIFFICULTY_LEVELS.length, 11);
    for (const lvl of DIFFICULTY_LEVELS) {
      const cfg = getDifficultyConfig(lvl.id);
      assert.equal(cfg.id, lvl.id);
      assert.equal(cfg.rank, lvl.rank);
      assert.ok(Number.isInteger(cfg.cols) && cfg.cols >= 4 && cfg.cols <= 16);
      assert.ok(Number.isInteger(cfg.rows) && cfg.rows >= 4 && cfg.rows <= 16);
      assert.ok(Number.isInteger(cfg.valMin) && cfg.valMin >= -9 && cfg.valMin <= 1);
      assert.ok(Number.isInteger(cfg.valMax) && cfg.valMax >= 1 && cfg.valMax <= 9);
      assert.ok(cfg.valMin < cfg.valMax);
      assert.ok(Number.isInteger(cfg.target) && cfg.target >= 2 && cfg.target <= 20);
      assert.ok(Number.isInteger(cfg.minSelection) && cfg.minSelection >= 2);
      assert.ok(Number.isInteger(cfg.maxSelection) && cfg.maxSelection >= cfg.minSelection);
      assert.ok(Number.isFinite(cfg.comboWindowMs) && cfg.comboWindowMs >= 1000);
      assert.equal(typeof cfg.straightLine, 'boolean');
      assert.equal(typeof cfg.suppressZero, 'boolean');
      assert.equal(typeof cfg.showRunningTotal, 'boolean');
      assert.equal(typeof cfg.showTargetHint, 'boolean');
    }
  });

  it('preserves the exact Normal baseline at grade-10', () => {
    const normal = getDifficultyConfig('grade-10');
    assert.equal(normal.cols, 8);
    assert.equal(normal.rows, 9);
    assert.equal(normal.valMin, 1);
    assert.equal(normal.valMax, 9);
    assert.equal(normal.rule, 'sumEquals');
    assert.equal(normal.target, 10);
    assert.equal(normal.minSelection, 2);
    assert.equal(normal.maxSelection, 4);
    assert.equal(normal.straightLine, false);
    assert.equal(normal.suppressZero, false);
    assert.equal(normal.comboWindowMs, 2600);
    assert.equal(normal.showRunningTotal, true);
    assert.equal(normal.showTargetHint, false);
  });

  it('maintains monotonic progression from grade-3 to insane', () => {
    const configs = DIFFICULTY_LEVELS.map((l) => getDifficultyConfig(l.id));
    const poolSize = (c) => {
      const span = c.valMax - c.valMin + 1;
      return c.suppressZero && c.valMin <= 0 && c.valMax >= 0 ? span - 1 : span;
    };

    for (let i = 1; i < configs.length; i += 1) {
      const prev = configs[i - 1];
      const cur = configs[i];
      assert.ok(cur.cols * cur.rows >= prev.cols * prev.rows, `board area regressed at ${cur.id}`);
      assert.ok(poolSize(cur) >= poolSize(prev), `value pool regressed at ${cur.id}`);
      assert.ok(cur.target >= prev.target, `target regressed at ${cur.id}`);
      assert.ok(cur.minSelection >= prev.minSelection, `minSelection regressed at ${cur.id}`);
      assert.ok(
        cur.comboWindowMs < prev.comboWindowMs,
        `comboWindowMs did not decrease at ${cur.id}`
      );
      assert.ok(
        Number(cur.straightLine) >= Number(prev.straightLine),
        `straightLine regressed at ${cur.id}`
      );
      assert.ok(
        Number(cur.showTargetHint) <= Number(prev.showTargetHint),
        `showTargetHint regressed at ${cur.id}`
      );
      assert.ok(
        Number(cur.showRunningTotal) <= Number(prev.showRunningTotal),
        `showRunningTotal regressed at ${cur.id}`
      );
    }
  });

  it('produces fair, solvable boards across all 11 levels', () => {
    for (const lvl of DIFFICULTY_LEVELS) {
      const cfg = getDifficultyConfig(lvl.id);
      const board = new Board({
        cols: cfg.cols,
        rows: cfg.rows,
        size: 30,
        valueRange: [cfg.valMin, cfg.valMax],
        suppressZero: cfg.suppressZero,
        rng: createSeededRng(42 + lvl.rank),
        topology: 'hex',
      });
      const rule = makeRule(cfg.rule, cfg.target);
      const moves = countValidMoves(board, rule, cfg);
      assert.ok(moves > 0, `expected solvable board at ${lvl.id}, got ${moves} moves`);
    }
  });
});
