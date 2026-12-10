// Deterministic PRNG (Mulberry32) for seeded multiplayer boards and refills.

function hashSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    const hi = Math.floor(seed / 4294967296) >>> 0;
    const lo = seed >>> 0;
    return (lo ^ Math.imul(hi, 0x9e3779b1)) >>> 0;
  }
  const str = String(seed ?? '0');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function createSeededRng(seed) {
  let state = hashSeed(seed) || 0x9e3779b9;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
