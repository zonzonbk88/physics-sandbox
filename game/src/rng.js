// Small deterministic RNG (mulberry32) so demo scenes and screenshot stages
// replay exactly from a seed, while live play uses a random seed.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic pick from an array with a seeded random. */
export function pick(random, arr) {
  return arr[Math.floor(random() * arr.length)];
}
