// Renderer draws the hex board, tiles, and the current selection path
// with AAA-quality visuals: gradients, glow, particles, and shimmer.
//
// Pointy-top hexagons. Keeps rendering purely a function of model state
// plus a small amount of transient visual state (particles, flashes).

import { coordKey } from '../model/coords.js';
import { themePalette } from '../color/palette.js';

export class Renderer {
  constructor(canvas, board, palette = themePalette) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.board = board;
    this.size = board.grid.size;
    this.isSquare = board.grid.topology === 'square';
    this.palette = palette;
    this._reducedMotionQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    // Transient visual systems.
    this.particles = [];
    this.floaters = []; // floating score/combo text
    this.ripples = [];
    this._shake = { mag: 0, until: 0 };
    this._time = 0;
    this._pulse = new Map(); // tileId -> spawn time for pop-in
  }

  paletteFor(value) {
    return this.palette.tileStyle(value);
  }

  // ---- Effects API (called by Game) ----
  _prefersReducedMotion() {
    return Boolean(this._reducedMotionQuery?.matches);
  }

  addShake(mag = 8, ms = 220) {
    if (this._prefersReducedMotion()) return;
    this._shake = { mag, until: this._time + ms };
  }

  spawnBurst(x, y, color, count = 18, power = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (1.2 + Math.random() * 3.2) * power;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1,
        life: 1,
        decay: 0.012 + Math.random() * 0.02,
        size: 2 + Math.random() * 3.5,
        color,
      });
    }
  }

  spawnFloater(x, y, text, color = this.palette.get('warning'), big = false) {
    this.floaters.push({
      x,
      y,
      vy: -0.7,
      life: 1,
      decay: 0.014,
      text,
      color,
      big,
    });
  }

  spawnRipple(x, y, color) {
    this.ripples.push({ x, y, r: this.size * 0.4, life: 1, color });
  }

  markPop(tileId) {
    this._pulse.set(tileId, this._time);
  }

  hasActiveEffects() {
    return this.particles.length > 0 || this.floaters.length > 0 || this.ripples.length > 0;
  }

  // Compute the 6 corner points of a pointy-top hex centered at (cx, cy).
  _hexPath(cx, cy, size = this.size) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30);
      pts.push({
        x: cx + size * Math.cos(angle),
        y: cy + size * Math.sin(angle),
      });
    }
    return pts;
  }

  _traceHex(cx, cy, size) {
    const pts = this._hexPath(cx, cy, size);
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 6; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  _traceSquare(cx, cy, size) {
    const ctx = this.ctx;
    const half = size * 0.86;
    const r = Math.min(half * 0.35, size * 0.28);
    const x = cx - half;
    const y = cy - half;
    const w = half * 2;
    const h = half * 2;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  _traceCell(cx, cy, size) {
    if (this.isSquare) {
      this._traceSquare(cx, cy, size);
    } else {
      this._traceHex(cx, cy, size);
    }
  }

  _drawBackground() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const pal = this.palette;

    const g = ctx.createRadialGradient(w / 2, h * 0.35, 40, w / 2, h / 2, Math.max(w, h) * 0.8);
    g.addColorStop(0, pal.get('surface1'));
    g.addColorStop(0.55, pal.tinted('canvas', { dL: pal.isLight ? -0.02 : 0.03 }));
    g.addColorStop(1, pal.get('canvas'));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle animated vignette shimmer (disabled when reduced motion is preferred).
    if (this._prefersReducedMotion()) return;
    const t = this._time * 0.0015;
    const shimmerKeys = ['brand', 'accent', 'accentAlt'];
    ctx.save();
    ctx.globalAlpha = pal.isLight ? 0.08 : 0.07;
    for (let i = 0; i < 3; i++) {
      const cx = w / 2 + Math.cos(t + i * 2.1) * w * 0.25;
      const cy = h / 2 + Math.sin(t * 0.8 + i * 1.7) * h * 0.25;
      const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, w * 0.4);
      rg.addColorStop(0, pal.get(shimmerKeys[i]));
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }

  _drawCellSocket(cx, cy) {
    const ctx = this.ctx;
    const pal = this.palette;
    // Recessed empty-cell socket for depth.
    this._traceCell(cx, cy, this.size * 0.96);
    ctx.fillStyle = pal.isLight ? pal.get('surface2', 0.45) : 'rgba(0,0,0,0.28)';
    ctx.fill();
    this._traceCell(cx, cy, this.size * 0.96);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = pal.get('border', pal.isLight ? 0.28 : 0.16);
    ctx.stroke();
  }

  _drawTile(
    cx,
    cy,
    value,
    selected,
    scale = 1,
    tileId = null,
    special = null,
    lockRemainingMs = 0
  ) {
    const ctx = this.ctx;
    const pal = this.paletteFor(value);
    const theme = this.palette;
    const size = this.size * scale;

    // Pop-in animation.
    let popScale = 1;
    if (tileId && this._pulse.has(tileId)) {
      const age = this._time - this._pulse.get(tileId);
      if (age < 260) {
        const p = age / 260;
        popScale = 0.5 + 0.5 * (1 - Math.pow(1 - p, 3)) + Math.sin(p * Math.PI) * 0.12;
      } else {
        this._pulse.delete(tileId);
      }
    }
    const s = size * popScale;

    ctx.save();

    // Glow halo.
    ctx.shadowColor = selected ? theme.get('selected') : pal.glow;
    ctx.shadowBlur = selected ? 24 : 12;

    // Body gradient (glossy gem).
    const grad = ctx.createLinearGradient(cx, cy - s, cx, cy + s);
    if (selected) {
      grad.addColorStop(0, theme.get('selected'));
      grad.addColorStop(0.45, pal.glow);
      grad.addColorStop(1, pal.base);
    } else {
      grad.addColorStop(0, pal.glow);
      grad.addColorStop(0.55, pal.base);
      grad.addColorStop(1, pal.shade);
    }

    this._traceCell(cx, cy, s * 0.92);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowBlur = 0;

    // Inner top highlight (glass reflection).
    ctx.save();
    this._traceCell(cx, cy, s * 0.92);
    ctx.clip();
    const hi = ctx.createLinearGradient(cx, cy - s, cx, cy);
    hi.addColorStop(0, theme.isLight ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.45)');
    hi.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hi;
    this._traceCell(cx, cy - s * 0.18, s * 0.7);
    ctx.fill();
    ctx.restore();

    // Rim.
    this._traceCell(cx, cy, s * 0.92);
    ctx.lineWidth = selected ? 3.5 : 2;
    ctx.strokeStyle = selected ? theme.get('selected') : pal.rim;
    ctx.stroke();

    // Value text: canvas ink contrasts >= 4.5:1 against every solved tile in both dark and light themes.
    ctx.font = `800 ${Math.round(this.size * 0.86)}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.isLight ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.25)';
    ctx.fillText(String(value), cx, cy + 1.5);
    ctx.fillStyle = theme.get('canvas');
    ctx.fillText(String(value), cx, cy);

    // Stone / Frost lock overlay for multiplayer attack tiles.
    if (special === 'stone') {
      const thawingSoon = lockRemainingMs > 0 && lockRemainingMs < 3000;
      const pulse = thawingSoon ? 0.55 + 0.45 * Math.sin(this._time * 0.018) : 1;
      const lockColor = thawingSoon ? theme.get('warning') : theme.get('danger');

      ctx.save();
      this._traceCell(cx, cy, s * 0.92);
      ctx.clip();

      // Frosted / stony veil so value remains legible for planning.
      ctx.fillStyle = theme.get('surface2', 0.56);
      ctx.fillRect(cx - s, cy - s, s * 2, s * 2);

      // Diagonal frost/crack lines.
      ctx.strokeStyle = theme.get('text', 0.35);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - s * 0.75, cy - s * 0.3);
      ctx.lineTo(cx - s * 0.15, cy + s * 0.05);
      ctx.lineTo(cx + s * 0.55, cy - s * 0.45);
      ctx.moveTo(cx - s * 0.2, cy + s * 0.55);
      ctx.lineTo(cx + s * 0.35, cy + s * 0.12);
      ctx.lineTo(cx + s * 0.75, cy + s * 0.42);
      ctx.stroke();
      ctx.restore();

      // Cracked warning/danger rim.
      ctx.save();
      this._traceCell(cx, cy, s * 0.92);
      ctx.lineWidth = 3;
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = lockColor;
      ctx.stroke();

      // Small padlock glyph at bottom-right of tile.
      const lx = cx + s * 0.36;
      const ly = cy + s * 0.34;
      const bw = Math.max(7, s * 0.34);
      const bh = Math.max(6, s * 0.28);
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = lockColor;
      ctx.lineWidth = Math.max(1.5, s * 0.075);
      ctx.beginPath();
      ctx.arc(lx, ly - bh * 0.45, bw * 0.32, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = lockColor;
      ctx.fillRect(lx - bw / 2, ly - bh * 0.45, bw, bh);
      ctx.restore();
    }

    ctx.restore();
  }

  _updateEffects(dt) {
    this._time += dt;
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.12; // gravity
      p.vx *= 0.98;
      p.life -= p.decay;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const f of this.floaters) {
      f.y += f.vy;
      f.vy *= 0.98;
      f.life -= f.decay;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    for (const r of this.ripples) {
      r.r += 3.5;
      r.life -= 0.05;
    }
    this.ripples = this.ripples.filter((r) => r.life > 0);
  }

  _drawParticles() {
    const ctx = this.ctx;
    ctx.save();
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawRipples() {
    const ctx = this.ctx;
    ctx.save();
    for (const r of this.ripples) {
      ctx.globalAlpha = Math.max(0, r.life) * 0.5;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * r.life;
      this._traceCell(r.x, r.y, r.r);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawFloaters() {
    const ctx = this.ctx;
    ctx.save();
    for (const f of this.floaters) {
      ctx.globalAlpha = Math.max(0, f.life);
      const scale = f.big ? 1.4 + (1 - f.life) * 0.4 : 1;
      ctx.font = `900 ${Math.round(this.size * (f.big ? 1.1 : 0.75) * scale)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = this.palette.get('canvas', 0.85);
      ctx.strokeText(f.text, f.x, f.y);
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  // selectionCoords: array of {q,r} in order (may be empty).
  // offsets: optional Map of tileId -> { x, y } absolute pixel center.
  render(selectionCoords = [], offsets = null, dt = 16) {
    const ctx = this.ctx;
    this._updateEffects(dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this._drawBackground();

    // Screen shake.
    if (this._time < this._shake.until) {
      const s = this._shake.mag * ((this._shake.until - this._time) / 220);
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    const selectedSet = new Set(selectionCoords.map(coordKey));

    // Draw empty sockets first for depth.
    for (const cell of this.board.grid.allCells()) {
      const { x, y } = this.board.grid.toPixel(cell);
      this._drawCellSocket(x, y);
    }

    this._drawRipples();

    // Draw selection glow-line UNDER selected tiles.
    if (!offsets && selectionCoords.length > 1) {
      const first = this.board.getTile(selectionCoords[0]);
      const pal = first ? this.paletteFor(first.value) : { glow: this.palette.get('selected') };
      ctx.save();
      ctx.beginPath();
      selectionCoords.forEach((coord, i) => {
        const { x, y } = this.board.grid.toPixel(coord);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = this.palette.get('selected');
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 20;
      ctx.lineWidth = 8 + Math.sin(this._time * 0.02) * 1.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.restore();
    }

    // Draw tiles.
    const now = performance.now();
    this.board.forEachTile((tile) => {
      let { x, y } = this.board.grid.toPixel(tile.coord);
      if (offsets && offsets.has(tile.id)) {
        const o = offsets.get(tile.id);
        x = o.x;
        y = o.y;
      }
      const selected = selectedSet.has(coordKey(tile.coord));
      const scale = selected ? 1.08 + Math.sin(this._time * 0.015) * 0.03 : 1;
      const lockRemainingMs =
        tile.special === 'stone' && tile.lockUntil > 0 ? Math.max(0, tile.lockUntil - now) : 0;
      this._drawTile(x, y, tile.value, selected, scale, tile.id, tile.special, lockRemainingMs);
    });

    this._drawParticles();
    this._drawFloaters();
  }
}
