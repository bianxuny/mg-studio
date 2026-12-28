// A reed's plume — the fluff at the very top of the stem, drawn in unit space:
// the mass sits between (0, 0) and (0, -1), tip up. There is no axis in it: what
// gets pulled into the clock is the feather alone, the two-sided barbs that make
// the soft head of the spike, not the stiff stem under them.
function lcg(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

const CACHE = new Map();

export function plume(v) {
  if (CACHE.has(v)) return CACHE.get(v);
  const r = lcg(7919 + v * 104729);

  // the line the barbs hang off — invisible, only there to give them a curve
  const bend = (r() - 0.5) * 0.20;
  const cx = bend * 0.42, cy = -0.52;
  const X = t => 2 * (1 - t) * t * cx + t * t * bend;
  const Y = t => 2 * (1 - t) * t * cy - t * t;

  // Barbs both sides, sweeping out and up toward the tip; widest just above the
  // base and tapering in. Nothing joins them down the middle.
  const barbs = new Path2D();
  const N = 26;
  for (let i = 0; i < N; i++) {
    const t = 0.05 + 0.93 * (i / (N - 1));
    const sx = X(t), sy = Y(t);
    const wide = 0.55 + 0.50 * (1 - t);
    for (const s of [-1, 1]) {
      const bl = (0.200 + r() * 0.125) * wide;
      barbs.moveTo(sx, sy);
      barbs.quadraticCurveTo(sx + s * bl * 0.40, sy - bl * 0.32, sx + s * bl, sy - bl * (0.40 + r() * 0.30));
    }
  }

  CACHE.set(v, barbs);
  return barbs;
}
