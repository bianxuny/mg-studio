// The mask geometry, rebuilt from the reference views of the Sketchfab scan.
//
// This is a modelled shell, not the scan itself: the silhouette and the landmarks are
// read off the viewer screenshots, then the form is built as a height field running
// over that outline. It is a two-sided sheet with a real thickness — a front surface,
// a back surface offset behind it, and a rim joining the two along every boundary —
// so it holds up when it turns away from the camera.
//
// Coordinates here are the mask's own: x across (−1 outer edge, +1 nose side), y down
// (−1 the top of the brow, +1 the point of the jaw), z out of the face.

// -- the outline, traced from the reference ---------------------------------
// Clockwise from the top of the dome. The mask covers one half of a face: a long
// outer edge down the cheek, a nick over the temple, the brow, the side of the nose
// running out to the tip, under the wing, and a broad point at the jaw.
const OUTLINE = [
  [0.595, -0.116], [0.598, -0.093], [0.605, -0.070], [0.618, -0.045],
  [0.624, -0.020], [0.637, 0.007], [0.648, 0.035], [0.657, 0.065],
  [0.670, 0.098], [0.829, 0.179], [0.829, 0.219], [0.796, 0.247],
  [0.765, 0.276], [0.829, 0.353], [0.859, 0.423], [0.715, 0.392],
  [0.709, 0.444], [0.650, 0.461], [0.583, 0.469], [0.533, 0.490],
  [0.475, 0.502], [0.421, 0.518], [0.366, 0.531], [0.311, 0.546],
  [0.263, 0.571], [0.212, 0.600], [0.160, 0.631], [0.105, 0.668],
  [0.047, 0.718], [-0.017, 0.784], [-0.092, 0.916], [-0.185, 1.000],
  [-0.274, 0.975], [-0.354, 0.925], [-0.430, 0.884], [-0.489, 0.817],
  [-0.551, 0.772], [-0.603, 0.722], [-0.654, 0.678], [-0.700, 0.635],
  [-0.748, 0.599], [-0.783, 0.553], [-0.815, 0.510], [-0.850, 0.473],
  [-0.890, 0.442], [-0.914, 0.401], [-0.918, 0.352], [-0.954, 0.324],
  [-0.963, 0.282], [-0.973, 0.244], [-0.973, 0.204], [-0.971, 0.166],
  [-0.964, 0.128], [-0.963, 0.095], [-0.967, 0.063], [-0.973, 0.033],
  [-0.976, 0.002], [-0.976, -0.028], [-0.976, -0.058], [-0.989, -0.086],
  [-0.992, -0.116], [-0.996, -0.146], [-0.997, -0.176], [-0.999, -0.206],
  [-1.000, -0.237], [-1.000, -0.269], [-1.000, -0.302], [-0.989, -0.333],
  [-0.987, -0.367], [-0.974, -0.399], [-0.960, -0.431], [-0.954, -0.468],
  [-0.931, -0.500], [-0.915, -0.535], [-0.890, -0.568], [-0.865, -0.602],
  [-0.836, -0.636], [-0.812, -0.676], [-0.776, -0.709], [-0.736, -0.740],
  [-0.696, -0.775], [-0.646, -0.800], [-0.598, -0.832], [-0.545, -0.858],
  [-0.490, -0.888], [-0.430, -0.911], [-0.367, -0.929], [-0.302, -0.950],
  [-0.233, -0.962], [-0.164, -0.979], [-0.092, -0.988], [-0.019, -0.992],
  [0.054, -0.991], [0.128, -0.991], [0.204, -0.993], [0.284, -1.000],
  [0.364, -0.999], [0.443, -0.994], [0.527, -0.991], [0.611, -0.985],
  [0.696, -0.975], [0.777, -0.958], [0.868, -0.948], [0.951, -0.926],
  [1.000, -0.879], [0.987, -0.795], [0.970, -0.718], [0.961, -0.653],
  [0.951, -0.593], [0.938, -0.537], [0.907, -0.479], [0.861, -0.422],
  [0.697, -0.337], [0.690, -0.305], [0.648, -0.267], [0.618, -0.236],
  [0.605, -0.209], [0.589, -0.184], [0.588, -0.161], [0.588, -0.138],
];

// the eye: a low almond, just above the middle and a little left of centre
const EYE = { x: -0.092, y: -0.116, a: 0.383, b: 0.080, tilt: -0.087 };

// -- helpers ---------------------------------------------------------------
const gauss = (u, su) => Math.exp(-(u * u) / (2 * su * su));
const gauss2 = (u, v, su, sv) => Math.exp(-(u * u) / (2 * su * su) - (v * v) / (2 * sv * sv));
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = v => { const k = clamp01(v); return k * k * (3 - 2 * k); };

// how far a ray from the eye reaches before it meets the outline
function rayHit(cx, cy, dx, dy) {
  let best = 0;
  for (let i = 0; i < OUTLINE.length; i++) {
    const p = OUTLINE[i], q = OUTLINE[(i + 1) % OUTLINE.length];
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((p[0] - cx) * ey - (p[1] - cy) * ex) / den;
    const s = ((p[0] - cx) * dy - (p[1] - cy) * dx) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9 && t > best) best = t;
  }
  return best || 1;
}

// -- the form --------------------------------------------------------------
// z is how far the surface stands out of the face. A shallow dome plus a handful of
// landmarks — brow ridge, eye socket, the nose, the cheek — so the shape stays easy
// to retune without touching the mesh.
function height(x, y) {
  // the shell: a cap that is deepest over the cheekbone, thinning to every edge
  let z = 0.30 * Math.sqrt(clamp01(1 - ((x + 0.02) / 1.14) ** 2 - ((y + 0.02) / 1.30) ** 2));

  // brow: a raised band sweeping across above the eye, stronger at the inner end
  z += 0.105 * gauss(y + 0.30, 0.10) * gauss(x - 0.05, 0.68);
  // the socket the eye sits in, and the hollow under the cheekbone
  z -= 0.105 * gauss2(x + 0.09, y + 0.12, 0.27, 0.13);
  z -= 0.055 * gauss2(x + 0.36, y - 0.34, 0.24, 0.22);

  // the nose: a ridge that grows toward the tip, then turns under at the wing
  z += 0.115 * gauss(x - 0.72, 0.16) * gauss(y - 0.05, 0.30);
  z += 0.150 * gauss2(x - 0.90, y - 0.35, 0.13, 0.10);            // the tip
  z -= 0.045 * gauss2(x - 0.80, y - 0.47, 0.10, 0.07);            // under the wing

  // the jaw rolls under toward the chin
  z *= 1 - 0.26 * smooth((y - 0.52) / 0.48);
  return z;
}

// -- the mesh --------------------------------------------------------------
/**
 * Build the mask as one indexed mesh: front sheet, back sheet, and the rims between.
 * @param {{rings?: number, segs?: number, thick?: number}} o
 */
export function buildMask(o = {}) {
  const RINGS = o.rings ?? 26;
  const SEGS = o.segs ?? 96;
  const THICK = o.thick ?? 0.055;

  const cx = EYE.x, cy = EYE.y;
  const ct = Math.cos(EYE.tilt), st = Math.sin(EYE.tilt);

  const ringPoint = (i, k) => {
    const th = (i / SEGS) * Math.PI * 2;
    const dx = Math.cos(th), dy = Math.sin(th);
    const ex = EYE.a * dx, ey = EYE.b * dy;
    const ax = cx + ex * ct - ey * st, ay = cy + ex * st + ey * ct;
    const t = rayHit(cx, cy, dx, dy);
    const bx = cx + dx * t, by = cy + dy * t;
    return [ax + (bx - ax) * k, ay + (by - ay) * k];
  };

  const pos = [], idx = [];
  const N = (RINGS + 1) * SEGS;

  // -- the front sheet --
  for (let j = 0; j <= RINGS; j++) {
    const k = j / RINGS;
    for (let i = 0; i < SEGS; i++) {
      const [x, y] = ringPoint(i, k);
      const z = height(x, y) * (1 - 0.34 * smooth((k - 0.84) / 0.16));   // the rim curls back
      pos.push(x, -y, z);
    }
  }
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < SEGS; i++) {
    const a = j * SEGS + i, b = j * SEGS + (i + 1) % SEGS;
    const c = (j + 1) * SEGS + (i + 1) % SEGS, d = (j + 1) * SEGS + i;
    idx.push(a, d, b, b, d, c);
  }

  // -- the back sheet, pushed behind along z and wound the other way --
  const backBase = pos.length / 3;
  for (let v = 0; v < N; v++) {
    pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2] - THICK);
  }
  for (let j = 0; j < RINGS; j++) for (let i = 0; i < SEGS; i++) {
    const a = backBase + j * SEGS + i, b = backBase + j * SEGS + (i + 1) % SEGS;
    const c = backBase + (j + 1) * SEGS + (i + 1) % SEGS, d = backBase + (j + 1) * SEGS + i;
    idx.push(a, b, d, b, c, d);
  }

  // -- the rims: the outer edge and the eye --
  const strip = (front, back, flip) => {
    for (let i = 0; i < SEGS; i++) {
      const i2 = (i + 1) % SEGS;
      const f0 = front(i), f1 = front(i2), b0 = back(i), b1 = back(i2);
      if (flip) idx.push(f0, b0, f1, f1, b0, b1);
      else idx.push(f0, f1, b0, f1, b1, b0);
    }
  };
  strip(i => RINGS * SEGS + i, i => backBase + RINGS * SEGS + i, true);
  strip(i => i, i => backBase + i, false);

  // The silhouette is the rim itself, so it is handed back as explicit rings: stroking
  // the traced outline gives one clean hairline, where a silhouette derived from the
  // mesh would break into dashes along every rim quad.
  const outer = [], eyeRing = [];
  for (let i = 0; i < SEGS; i++) { outer.push(RINGS * SEGS + i); eyeRing.push(i); }

  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), contours: [outer, eyeRing] };
}

export const MASK_OUTLINE = OUTLINE;
export const MASK_EYE = EYE;
