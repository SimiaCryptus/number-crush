import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { RuleEngine } from '../src/rules/RuleEngine.js';
import { sumEquals } from '../src/rules/rules/sumEquals.js';

const t = (value) => ({ value });

describe('sumEquals rule', () => {
  it('validates a correct sum', () => {
    const engine = new RuleEngine(sumEquals(10));
    assert.equal(engine.evaluate([t(4), t(6)]).valid, true);
    assert.equal(engine.evaluate([t(3), t(3), t(4)]).valid, true);
  });

  it('rejects an incorrect sum', () => {
    const engine = new RuleEngine(sumEquals(10));
    assert.equal(engine.evaluate([t(4), t(5)]).valid, false);
  });

  it('rejects an empty selection', () => {
    const engine = new RuleEngine(sumEquals(10));
    assert.equal(engine.evaluate([]).valid, false);
  });

  it('exposes a description', () => {
    const engine = new RuleEngine(sumEquals(12));
    assert.ok(engine.description.includes('12'));
  });
});
