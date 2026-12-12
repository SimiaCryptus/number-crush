// Game orchestrates the model, rules, input, scoring and rendering.
//
// For Milestones 0-3 this covers:
//  - static board render
//  - selection & input
//  - rule evaluation (sum equals) with clear-on-success feedback
//
// Gravity/refill (Milestone 4) is not yet wired; cleared tiles are simply
// removed and re-filled in place with fresh values so play can continue.

import { Board } from '../model/Board.js';
import { Tile } from '../model/Tile.js';
import { RuleEngine } from '../rules/RuleEngine.js';
import { sumEquals } from '../rules/rules/sumEquals.js';
import { Selection } from '../input/Selection.js';
import { InputController } from '../input/InputController.js';
import { ScoreManager } from './ScoreManager.js';
import { Renderer } from '../render/Renderer.js';
import { themePalette } from '../color/palette.js';
import { coordKey } from '../model/coords.js';
import { createSeededRng } from '../model/rng.js';

export class Game {
  constructor(canvas, config = {}) {
    console.log('[Game] Initializing with config:', config);
    this.canvas = canvas;

    const {
      cols = 8,
      rows = 9,
      size = 28,
      valueRange = [1, 9],
      rule = sumEquals(10),
      minSelection = 2,
      maxSelection = 4,
      straightLine = false,
      suppressZero = false,
      classic = false,
      topology = classic ? 'square' : 'hex',
      rng = Math.random,
      audio = null,
      onScoreChange = null,
      onClear = null,
      multiplayer = false,
      comboWindowMs = 2600,
      showRunningTotal = true,
      showTargetHint = false,
    } = config;

    this.audio = audio;
    this.classic = Boolean(classic);
    this.topology = topology;
    this.suppressZero = suppressZero;
    this.onScoreChange = onScoreChange;
    this.onClear = onClear;
    this.multiplayer = Boolean(multiplayer);
    this.comboWindowMs = Number.isFinite(comboWindowMs) && comboWindowMs > 0 ? comboWindowMs : 2600;
    this.showRunningTotal = showRunningTotal !== false;
    this.showTargetHint = Boolean(showTargetHint);
    this._frozen = false;
    this._clears = 0;
    this._maxCombo = 0;
    this._attackRng = createSeededRng((Date.now() ^ 0x5bf03635) >>> 0);
    this.board = new Board({ cols, rows, size, valueRange, rng, suppressZero, topology });

    // Size the canvas to comfortably fit the configured grid.
    const bounds = this.board.grid.pixelBounds ? this.board.grid.pixelBounds() : null;
    if (bounds) {
      canvas.width = Math.ceil(bounds.width);
      canvas.height = Math.ceil(bounds.height);
    }
    this.board.grid.layout(canvas.width, canvas.height);

    this.rules = new RuleEngine(rule);
    this.selection = new Selection({
      minLength: minSelection,
      maxLength: maxSelection,
      straightLine,
      areNeighborsFn: (a, b) => this.board.grid.areNeighbors(a, b),
    });
    this.score = new ScoreManager();
    this.renderer = new Renderer(canvas, this.board);

    this.input = new InputController(canvas, this.board, {
      onStart: (coord) => this._onStart(coord),
      onMove: (coord) => this._onMove(coord),
      onEnd: () => this._onEnd(),
      onCancel: () => this.cancelSelection(),
    });

    // DOM hooks (optional).
    this.scoreEl = document.getElementById('score');
    this.ruleDescEl = document.getElementById('rule-desc');
    this.indicatorEl = document.getElementById('indicator');
    this.comboEl = document.getElementById('combo');

    if (this.ruleDescEl) this.ruleDescEl.textContent = this.rules.description;

    this._flashUntil = 0;
    this._flashCoords = [];
    // Animation state for gravity/refill.
    this._animating = false;
    this._anim = null; // { start, duration, moves: [{tile, from:{x,y}, to:{x,y}}] }
    this._rafId = 0;
    // Combo tracking + continuous render loop.
    this._combo = 0;
    this._comboUntil = 0;
    this._comboRemainingMs = 0;
    this._paused = false;
    this._loopRafId = 0;
    this._lastFrame = performance.now();
    this._loop = this._loop.bind(this);
    this._running = true;
    if (this.scoreEl) this.scoreEl.textContent = '0';
    if (this.comboEl) this.comboEl.textContent = '×1';
    this._showIndicator('\u00a0', '');
    this._loopRafId = requestAnimationFrame(this._loop);

    this._draw();
  }

  isPaused() {
    return this._paused;
  }

  applyDifficultyPacing({ comboWindowMs, showRunningTotal, showTargetHint } = {}) {
    if (Number.isFinite(comboWindowMs) && comboWindowMs > 0) {
      this.comboWindowMs = comboWindowMs;
    }
    if (typeof showRunningTotal === 'boolean') {
      this.showRunningTotal = showRunningTotal;
    }
    if (typeof showTargetHint === 'boolean') {
      this.showTargetHint = showTargetHint;
    }
    this._updateIndicator();
  }

  isFrozen() {
    return this._frozen;
  }

  setFrozen(frozen) {
    this._frozen = Boolean(frozen);
    if (this._frozen) {
      this.cancelSelection();
    }
  }

  getLockedCount() {
    let locked = 0;
    this.board.forEachTile((tile) => {
      if (tile.special === 'stone') locked += 1;
    });
    return locked;
  }

  getStats() {
    return {
      score: this.score.score,
      combo: this._combo,
      clears: this._clears,
      maxCombo: this._maxCombo,
      locked: this.getLockedCount(),
    };
  }

  applyLockAttack(count, senderName = 'Rival') {
    const requested = Math.max(0, Math.floor(Number(count) || 0));
    if (requested <= 0 || !this._running) {
      return { lockedApplied: 0, extended: 0, totalLocked: this.getLockedCount() };
    }

    const now = performance.now();
    const lockDurationMs = 12000;
    const maxLocked = Math.max(1, Math.floor(this.board.tiles.size * 0.4));
    const selectedKeys = new Set(this.selection.coords.map(coordKey));

    const lockedTiles = [];
    const unlockedCandidates = [];
    const unlockedSelectedFallback = [];

    this.board.forEachTile((tile) => {
      if (tile.special === 'stone') {
        lockedTiles.push(tile);
      } else if (selectedKeys.has(coordKey(tile.coord))) {
        unlockedSelectedFallback.push(tile);
      } else {
        unlockedCandidates.push(tile);
      }
    });

    const pool = unlockedCandidates.length > 0 ? unlockedCandidates : unlockedSelectedFallback;
    const availableSlots = Math.max(0, maxLocked - lockedTiles.length);
    const toLock = Math.min(requested, availableSlots, pool.length);

    let lockedApplied = 0;
    for (let i = 0; i < toLock; i++) {
      const idx = Math.floor(this._attackRng() * pool.length);
      const [tile] = pool.splice(idx, 1);
      if (!tile) break;
      tile.special = 'stone';
      tile.lockUntil = now + lockDurationMs;
      lockedTiles.push(tile);
      lockedApplied += 1;

      const p = this.board.grid.toPixel(tile.coord);
      this.renderer.markPop(tile.id);
      this.renderer.spawnBurst(p.x, p.y, themePalette.get('danger'), 12, 0.9);
      this.renderer.spawnRipple(p.x, p.y, themePalette.get('danger'));
      this.renderer.spawnFloater(p.x, p.y - 6, 'LOCKED!', themePalette.get('danger'), false);
    }

    // Any excess locks beyond the 40% board cap extend existing locks by +2s.
    let extended = 0;
    const overflow = requested - lockedApplied;
    if (overflow > 0 && lockedTiles.length > 0) {
      const maxCapUntil = now + 16000;
      for (const tile of lockedTiles) {
        tile.lockUntil = Math.min(maxCapUntil, Math.max(now, tile.lockUntil) + overflow * 2000);
      }
      extended = overflow;
    }

    if (lockedApplied > 0 || extended > 0) {
      // Cancel selection if a selected tile got locked.
      if (
        !this.selection.isEmpty() &&
        this.selection.coords.some((c) => this.board.getTile(c)?.special === 'stone')
      ) {
        this.cancelSelection();
      }
      this.renderer.addShake(8, 220);
      this.audio?.sfx.playReject();
      const label =
        lockedApplied > 0
          ? `${senderName} locked ${lockedApplied} tile${lockedApplied > 1 ? 's' : ''}!`
          : `${senderName} reinforced locks!`;
      this._showIndicator(label, 'invalid');
      this._draw();
    }

    return { lockedApplied, extended, totalLocked: lockedTiles.length };
  }

  pause() {
    if (!this._running || this._paused) return;
    this._paused = true;
    const now = performance.now();
    this._comboRemainingMs = this._combo > 0 ? Math.max(0, this._comboUntil - now) : 0;
    this.cancelSelection();
    if (this._loopRafId) {
      cancelAnimationFrame(this._loopRafId);
      this._loopRafId = 0;
    }
  }

  resume() {
    if (!this._running || !this._paused) return;
    this._paused = false;
    const now = performance.now();
    if (this._combo > 0 && this._comboRemainingMs > 0) {
      this._comboUntil = now + this._comboRemainingMs;
    }
    this._comboRemainingMs = 0;
    this._lastFrame = now;
    this._loopRafId = requestAnimationFrame(this._loop);
  }

  cancelSelection() {
    if (!this.selection.isEmpty()) {
      this.selection.clear();
      this._updateIndicator();
      this._draw();
    }
  }

  // Continuous render loop keeps particles/glow alive every frame.
  _loop(now) {
    if (!this._running || this._paused) return;
    const dt = Math.min(48, now - this._lastFrame);
    this._lastFrame = now;
    // Expire stale combos in the HUD.
    if (this._combo > 0 && now >= this._comboUntil) {
      this._combo = 0;
      if (this.comboEl) this.comboEl.textContent = '×1';
    }
    // Auto-thaw expired stone locks (12s max duration).
    this.board.forEachTile((tile) => {
      if (tile.special === 'stone' && tile.lockUntil > 0 && now >= tile.lockUntil) {
        tile.special = null;
        tile.lockUntil = 0;
        const p = this.board.grid.toPixel(tile.coord);
        this.renderer.spawnRipple(p.x, p.y, themePalette.get('warning'));
      }
    });
    if (this.audio) {
      const remainingMs = Math.max(0, this._comboUntil - now);
      const comboPressure =
        this._combo > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / this.comboWindowMs)) : 0;
      this.audio.update(dt / 1000, {
        combo: this._combo,
        selectionLen: this.selection.length,
        comboPressure,
      });
    }
    if (!this._animating) {
      this.renderer.render(this.selection.coords, null, dt);
    }
    this._loopRafId = requestAnimationFrame(this._loop);
  }

  _xNorm(coord) {
    if (!coord || !this.canvas.width) return 0.5;
    const p = this.board.grid.toPixel(coord);
    return Math.max(0, Math.min(1, p.x / this.canvas.width));
  }

  _selectionTiles() {
    return this.selection.coords.map((c) => this.board.getTile(c)).filter(Boolean);
  }

  _onStart(coord) {
    if (this._animating || this._paused || this._frozen) return;
    const tile = this.board.getTile(coord);
    if (!tile) return;
    if (tile.special === 'stone') {
      this._showIndicator('Locked! Clear an adjacent tile', 'invalid');
      this.audio?.sfx.playReject();
      return;
    }
    console.log('[Game] Selection start at coord:', coord);
    this.selection.clear();
    this.selection.add(coord);
    this.audio?.sfx.playTileSelect({ stepIndex: 0, xNorm: this._xNorm(coord) });
    this._updateIndicator();
    this._draw();
  }

  _onMove(coord) {
    if (this._animating || this._paused || this._frozen) return;
    const tile = this.board.getTile(coord);
    if (!tile || tile.special === 'stone') return;
    // Allow drag-back to remove the last tile.
    if (this.selection.tryBacktrack(coord)) {
      console.log('[Game] Backtracked to coord:', coord);
      this.audio?.sfx.playTileBacktrack({
        stepIndex: Math.max(0, this.selection.length - 1),
        xNorm: this._xNorm(coord),
      });
      this._updateIndicator();
      this._draw();
      return;
    }
    if (this.selection.add(coord)) {
      console.log('[Game] Added coord to selection:', coord, '- length:', this.selection.length);
      this.audio?.sfx.playTileSelect({
        stepIndex: this.selection.length - 1,
        xNorm: this._xNorm(coord),
      });
      this._updateIndicator();
      this._draw();
    }
  }

  _onEnd() {
    if (this._animating || this._paused || this._frozen) return;
    const tiles = this._selectionTiles();
    const longEnough = this.selection.hasValidLength();
    const result = longEnough ? this.rules.evaluate(tiles) : { valid: false };
    console.log(
      '[Game] Selection end - coords:',
      this.selection.coords,
      'longEnough:',
      longEnough,
      'valid:',
      result.valid
    );

    if (result.valid) {
      this._resolveClear(this.selection.coords.slice());
    } else if (!this.selection.isEmpty()) {
      this._rejectFeedback();
    }

    this.selection.clear();
    this._updateIndicator();
    this._draw();
  }

  _resolveClear(coords) {
    // Combo builds when clears chain quickly.
    const now = performance.now();
    if (now < this._comboUntil) this._combo += 1;
    else this._combo = 1;
    this._comboUntil = now + this.comboWindowMs;
    const multiplier = this._combo;
    this._clears += 1;
    if (multiplier > this._maxCombo) this._maxCombo = multiplier;

    // Shatter any adjacent 'stone' locked tiles (+5 bonus pts each).
    const clearedKeys = new Set(coords.map(coordKey));
    const shatteredSet = new Set();
    let shatteredLocks = 0;
    for (const coord of coords) {
      for (const nCoord of this.board.neighborCoords(coord)) {
        const nKey = coordKey(nCoord);
        if (clearedKeys.has(nKey) || shatteredSet.has(nKey)) continue;
        const nTile = this.board.getTile(nCoord);
        if (nTile && nTile.special === 'stone') {
          shatteredSet.add(nKey);
          nTile.special = null;
          nTile.lockUntil = 0;
          shatteredLocks += 1;
          const np = this.board.grid.toPixel(nCoord);
          this.renderer.spawnBurst(np.x, np.y, themePalette.get('success'), 12, 1.0);
          this.renderer.spawnRipple(np.x, np.y, themePalette.get('warning'));
          this.renderer.spawnFloater(
            np.x,
            np.y - 6,
            '+5 UNLOCK!',
            themePalette.get('success'),
            false
          );
        }
      }
    }
    const shatterBonus = shatteredLocks * 5;

    const base = this.score.scoreClear(coords.length);
    const gained = base * multiplier + shatterBonus;
    this.score.score += gained - base;
    console.log(
      '[Game] Clear resolved - cleared',
      coords.length,
      'tiles, gained',
      gained,
      'points, total score:',
      this.score.score
    );
    if (this.scoreEl) this.scoreEl.textContent = String(this.score.score);
    this.onScoreChange?.(this.score.score);
    this.onClear?.({
      count: coords.length,
      combo: multiplier,
      gained,
      score: this.score.score,
      clears: this._clears,
      maxCombo: this._maxCombo,
      locked: this.getLockedCount(),
      shatteredLocks,
    });
    if (this.scoreEl) {
      this.scoreEl.classList.remove('bump');
      // Force reflow to restart the animation.
      void this.scoreEl.offsetWidth;
      this.scoreEl.classList.add('bump');
    }
    if (this.comboEl) this.comboEl.textContent = `×${multiplier}`;
    this._showIndicator(
      multiplier > 1 ? `+${gained}  ×${multiplier} COMBO!` : `+${gained}`,
      'valid'
    );

    // Juicy feedback: particles, ripples, floating text, screen shake.
    const grid = this.board.grid;
    let cx = 0;
    let cy = 0;
    for (const coord of coords) {
      const p = grid.toPixel(coord);
      cx += p.x;
      cy += p.y;
      const tile = this.board.getTile(coord);
      const pal = this.renderer.paletteFor(tile ? tile.value : 0);
      this.renderer.spawnBurst(p.x, p.y, pal.base, 16, 1 + multiplier * 0.25);
      this.renderer.spawnBurst(p.x, p.y, themePalette.get('selected'), 6, 0.8);
      this.renderer.spawnRipple(p.x, p.y, pal.glow);
    }
    cx /= coords.length;
    cy /= coords.length;
    this.audio?.sfx.playClear({
      count: coords.length,
      combo: multiplier,
      xNorm: this.canvas.width ? cx / this.canvas.width : 0.5,
    });
    this.renderer.spawnFloater(cx, cy - 6, `+${gained}`, themePalette.get('warning'), true);
    if (multiplier > 1) {
      this.renderer.spawnFloater(
        cx,
        cy - this.board.grid.size * 1.4,
        `${multiplier}x COMBO`,
        themePalette.get('accent'),
        true
      );
    }
    this.renderer.addShake(4 + Math.min(14, coords.length * 2 + multiplier * 2), 260);
    // Milestone 4: remove cleared tiles, let tiles above fall, then refill
    // the vacated top cells with fresh tiles — all animated.
    this._applyGravityAndRefill(coords);
  }
  // Remove cleared coords, collapse each column downward, and spawn new
  // tiles at the top. Builds an animation describing every tile's motion.
  _applyGravityAndRefill(clearedCoords) {
    const grid = this.board.grid;
    // Remove cleared tiles from the model.
    for (const coord of clearedCoords) {
      this.board.tiles.delete(coordKey(coord));
    }
    const moves = []; // { tile, from:{x,y}, to:{x,y} }
    const columns = grid.columns();
    for (const cells of columns.values()) {
      // cells sorted top-to-bottom (ascending row). Collect survivors and
      // drop them into the lowest slots; empties at the top get new tiles.
      const survivors = cells.map((cell) => this.board.getTile(cell)).filter(Boolean);
      const emptyCount = cells.length - survivors.length;

      cells.forEach((cell, i) => {
        const key = coordKey(cell);
        const to = grid.toPixel(cell);

        if (i < emptyCount) {
          // Fresh tile spawned above the column, falling into place.
          const tile = new Tile(this.board.nextValue(), cell);
          const rowStep = grid.rowStep ? grid.rowStep() : grid.size * Math.sqrt(3);
          const rise = rowStep * (emptyCount - i);
          moves.push({
            tile,
            from: { x: to.x, y: to.y - rise },
            to,
          });
          this.renderer.markPop(tile.id);
          this.board.tiles.set(key, tile);
        } else {
          // Surviving tile shifts down (or stays put).
          const tile = survivors[i - emptyCount];
          const from = grid.toPixel(tile.coord);
          if (from.x !== to.x || from.y !== to.y) {
            moves.push({ tile, from, to });
          }
          tile.coord = { q: cell.q, r: cell.r };
          this.board.tiles.set(key, tile);
        }
      });
    }
    if (moves.length === 0) {
      this._draw();
      return;
    }
    this._startAnimation(moves);
  }
  _startAnimation(moves) {
    this._cancelAnimation();
    this._animating = true;
    this._anim = {
      start: performance.now(),
      duration: 260,
      moves,
    };
    const step = (now) => {
      const a = this._anim;
      if (!a) return;
      const raw = Math.min(1, (now - a.start) / a.duration);
      // Bouncy ease-out (slight overshoot) for a satisfying landing.
      const t =
        raw < 1
          ? 1 -
            Math.pow(2, -10 * raw) * Math.cos((raw * 10 - 0.75) * ((2 * Math.PI) / 3)) * 0.35 -
            Math.pow(1 - raw, 3) * 0.65 +
            Math.pow(1 - raw, 3) * 0.65
          : 1;
      const ease = 1 - Math.pow(1 - raw, 3);
      const offsets = new Map();
      for (const m of a.moves) {
        offsets.set(m.tile.id, {
          x: m.from.x + (m.to.x - m.from.x) * ease,
          y: m.from.y + (m.to.y - m.from.y) * ease,
        });
      }
      const dt = Math.min(48, now - this._lastFrame);
      this._lastFrame = now;
      this.renderer.render(this.selection.coords, offsets, dt);
      if (raw < 1) {
        this._rafId = requestAnimationFrame(step);
      } else {
        this._animating = false;
        this._anim = null;
        this._rafId = 0;
        // Little landing sparkle burst.
        for (const m of a.moves) {
          this.renderer.spawnBurst(m.to.x, m.to.y, themePalette.get('selected'), 3, 0.5);
        }
        if (a.moves.length > 0) {
          this.audio?.sfx.playTileLand();
        }
        this._draw();
      }
    };
    this._rafId = requestAnimationFrame(step);
  }
  _cancelAnimation() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = 0;
    this._anim = null;
    this._animating = false;
  }

  _randomValue() {
    return this.board.nextValue();
  }

  _rejectFeedback() {
    console.log('[Game] Selection rejected - no match');
    this._showIndicator('No match', 'invalid');
    this.audio?.sfx.playReject();
    this.renderer.addShake(6, 180);
    for (const coord of this.selection.coords) {
      const p = this.board.grid.toPixel(coord);
      this.renderer.spawnBurst(p.x, p.y, themePalette.get('danger'), 8, 0.7);
    }
  }

  _updateIndicator() {
    const tiles = this._selectionTiles();
    if (tiles.length === 0) {
      this._showIndicator('\u00a0', '');
      return;
    }
    if (!this.showRunningTotal) {
      this._showIndicator(`${tiles.length} tile${tiles.length === 1 ? '' : 's'} selected`, '');
      return;
    }
    const sum = tiles.reduce((a, t) => a + t.value, 0);
    const rule = this.rules.rule;
    if (this.showTargetHint && rule?.id === 'sumEquals' && Number.isFinite(rule.target)) {
      const diff = rule.target - sum;
      if (diff === 0 && this.selection.hasValidLength()) {
        this._showIndicator(`Sum: ${sum} / ${rule.target} ✓`, 'valid');
      } else if (diff > 0) {
        this._showIndicator(`Sum: ${sum} / ${rule.target} (need +${diff})`, '');
      } else {
        this._showIndicator(`Sum: ${sum} / ${rule.target}`, '');
      }
      return;
    }
    this._showIndicator(`Sum: ${sum}`, '');
  }

  _showIndicator(text, cls) {
    if (!this.indicatorEl) return;
    this.indicatorEl.textContent = text;
    this.indicatorEl.className = cls || '';
  }

  _draw() {
    const now = performance.now();
    const dt = Math.min(48, now - this._lastFrame);
    this._lastFrame = now;
    this.renderer.render(this.selection.coords, null, dt);
  }

  destroy() {
    this._running = false;
    this._paused = false;
    if (this._loopRafId) {
      cancelAnimationFrame(this._loopRafId);
      this._loopRafId = 0;
    }
    this._cancelAnimation();
    this.input.destroy();
  }
}
