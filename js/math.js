// Deterministic seeded PRNG, fast 2D noise/FBM, and math helpers for Grand Theft Island

window.GTA = window.GTA || {};

GTA.Math = (function () {
  const TWO_PI = Math.PI * 2;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= TWO_PI;
    while (a < -Math.PI) a += TWO_PI;
    return a;
  }

  function lerpAngle(a, b, t) {
    const diff = wrapAngle(b - a);
    return a + diff * t;
  }

  function dist2D(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    return Math.sqrt(dx * dx + dz * dz);
  }

  function distSq2D(x1, z1, x2, z2) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    return dx * dx + dz * dz;
  }

  // Fast 32-bit hash for integer coordinates
  function hash2i(ix, iz, seed = 1337) {
    let h = (ix * 374761393 + iz * 668265263 + seed * 1442695041) | 0;
    h = ((h ^ (h >>> 13)) * 1274126177) | 0;
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  function hash1i(i, seed = 1337) {
    let h = (i * 747796405 + seed * 2891336453) | 0;
    h = ((h ^ (h >>> 16)) * 2246822519) | 0;
    h = ((h ^ (h >>> 13)) * 3266489917) | 0;
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  function createRNG(seed) {
    let s = (seed | 0) || 1;
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Fast smooth 2D value noise (0..1)
  function noise2D(x, z, seed = 42) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const ux = fx * fx * (3 - 2 * fx);
    const uz = fz * fz * (3 - 2 * fz);

    const a = hash2i(ix, iz, seed);
    const b = hash2i(ix + 1, iz, seed);
    const c = hash2i(ix, iz + 1, seed);
    const d = hash2i(ix + 1, iz + 1, seed);

    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }

  function fbm2D(x, z, octaves = 4, seed = 42) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      val += amp * noise2D(x * freq, z * freq, seed + i * 97);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return val / norm;
  }

  function ridgedFbm2D(x, z, octaves = 4, seed = 99) {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = noise2D(x * freq, z * freq, seed + i * 131);
      const ridge = 1 - Math.abs(n * 2 - 1);
      val += amp * ridge * ridge;
      norm += amp;
      amp *= 0.5;
      freq *= 2.1;
    }
    return val / norm;
  }

  function damp(a, b, lambda, dt) {
    return lerp(a, b, 1 - Math.exp(-lambda * dt));
  }

  return {
    clamp,
    lerp,
    smoothstep,
    wrapAngle,
    lerpAngle,
    dist2D,
    distSq2D,
    hash2i,
    hash1i,
    createRNG,
    noise2D,
    fbm2D,
    ridgedFbm2D,
    damp
  };
})();
