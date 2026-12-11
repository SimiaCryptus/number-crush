import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HexGrid } from '../src/model/HexGrid.js';
import { areNeighbors, neighbors } from '../src/model/coords.js';

describe('coords', () => {
  it('computes 6 neighbors', () => {
    const ns = neighbors({ q: 0, r: 0 });
    assert.equal(ns.length, 6);
  });

  it('detects adjacency', () => {
    assert.equal(areNeighbors({ q: 0, r: 0 }, { q: 1, r: 0 }), true);
    assert.equal(areNeighbors({ q: 0, r: 0 }, { q: 2, r: 0 }), false);
    assert.equal(areNeighbors({ q: 0, r: 0 }, { q: 0, r: 0 }), false);
  });
});

describe('HexGrid', () => {
  it('builds the expected number of cells', () => {
    const grid = new HexGrid({ cols: 5, rows: 4, size: 20 });
    assert.equal(grid.allCells().length, 20);
  });

  it('reports in-bounds membership', () => {
    const grid = new HexGrid({ cols: 3, rows: 3, size: 20 });
    const cell = grid.allCells()[0];
    assert.equal(grid.has(cell), true);
    assert.equal(grid.has({ q: 999, r: 999 }), false);
  });

  it('returns only in-bounds neighbors', () => {
    const grid = new HexGrid({ cols: 3, rows: 3, size: 20 });
    const corner = grid.allCells()[0];
    const ns = grid.neighbors(corner);
    assert.ok(ns.length < 6);
    for (const n of ns) {
      assert.equal(grid.has(n), true);
    }
  });
});
