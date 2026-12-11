import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Selection } from '../src/input/Selection.js';

describe('Selection', () => {
  it('adds a first tile freely', () => {
    const s = new Selection();
    assert.equal(s.add({ q: 0, r: 0 }), true);
    assert.equal(s.length, 1);
  });

  it('only adds contiguous neighbors', () => {
    const s = new Selection();
    s.add({ q: 0, r: 0 });
    assert.equal(s.add({ q: 1, r: 0 }), true); // neighbor
    assert.equal(s.add({ q: 5, r: 5 }), false); // not neighbor
  });

  it('rejects repeated tiles', () => {
    const s = new Selection();
    s.add({ q: 0, r: 0 });
    s.add({ q: 1, r: 0 });
    assert.equal(s.add({ q: 0, r: 0 }), false);
  });

  it('enforces max length', () => {
    const s = new Selection({ minLength: 2, maxLength: 2 });
    s.add({ q: 0, r: 0 });
    s.add({ q: 1, r: 0 });
    assert.equal(s.add({ q: 1, r: -1 }), false);
  });

  it('supports drag-back', () => {
    const s = new Selection();
    s.add({ q: 0, r: 0 });
    s.add({ q: 1, r: 0 });
    assert.equal(s.tryBacktrack({ q: 0, r: 0 }), true);
    assert.equal(s.length, 1);
  });

  it('reports valid length', () => {
    const s = new Selection({ minLength: 2, maxLength: 4 });
    s.add({ q: 0, r: 0 });
    assert.equal(s.hasValidLength(), false);
    s.add({ q: 1, r: 0 });
    assert.equal(s.hasValidLength(), true);
  });
});
