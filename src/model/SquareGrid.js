// SquareGrid defines a bounded rectangular grid of orthogonal square cells
// for Classic Mode. Uses { q: col, r: row } coordinates so Board, Tile,
// Selection, and gravity logic share the exact same key format as HexGrid.

import { keyOf } from './coords.js';

export const SQUARE_DIRECTIONS = [
  { q: +1, r: 0 },
  { q: -1, r: 0 },
  { q: 0, r: +1 },
  { q: 0, r: -1 },
];

export class SquareGrid {
  constructor({ cols, rows, size }) {
    this.topology = 'square';
    this.cols = cols;
    this.rows = rows;
    this.size = size; // tile half-radius reference matching HexGrid scale
    this.step = size * 1.82; // center-to-center pitch in px

    this.cells = [];
    this._cellSet = new Set();
    this._offsetX = 0;
    this._offsetY = 0;

    this._build();
  }

  _build() {
    for (let r = 0; r < this.rows; r++) {
      for (let q = 0; q < this.cols; q++) {
        this.cells.push({ q, r });
        this._cellSet.add(keyOf(q, r));
      }
    }
  }

  has(coord) {
    return this._cellSet.has(keyOf(coord.q, coord.r));
  }

  areNeighbors(a, b) {
    return Math.abs(a.q - b.q) + Math.abs(a.r - b.r) === 1;
  }

  columnOf(coord) {
    return coord.q;
  }

  columns() {
    const map = new Map();
    for (const cell of this.cells) {
      const col = this.columnOf(cell);
      if (!map.has(col)) map.set(col, []);
      map.get(col).push(cell);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.r - b.r);
    }
    return map;
  }

  neighbors(coord) {
    return SQUARE_DIRECTIONS.map((d) => ({ q: coord.q + d.q, r: coord.r + d.r })).filter((n) =>
      this.has(n)
    );
  }

  allCells() {
    return this.cells;
  }

  rowStep() {
    return this.step;
  }

  pixelBounds() {
    const pad = this.size * 0.6;
    return {
      width: this.cols * this.step + pad * 2,
      height: this.rows * this.step + pad * 2,
    };
  }

  layout(canvasWidth, canvasHeight) {
    const gridW = (this.cols - 1) * this.step;
    const gridH = (this.rows - 1) * this.step;
    this._offsetX = (canvasWidth - gridW) / 2;
    this._offsetY = (canvasHeight - gridH) / 2;
  }

  toPixel(coord) {
    return {
      x: this._offsetX + coord.q * this.step,
      y: this._offsetY + coord.r * this.step,
    };
  }

  pixelToCoord(canvasX, canvasY) {
    const q = Math.round((canvasX - this._offsetX) / this.step);
    const r = Math.round((canvasY - this._offsetY) / this.step);
    const coord = { q, r };
    if (!this.has(coord)) return null;
    const center = this.toPixel(coord);
    const half = this.step * 0.5;
    if (Math.abs(canvasX - center.x) > half || Math.abs(canvasY - center.y) > half) {
      return null;
    }
    return coord;
  }
}
