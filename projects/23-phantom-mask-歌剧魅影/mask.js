// The mask — a white half-mask standing upright in the air above the iso ground.
//
// It is a real 3D slab: the silhouette lives in the mask's own plane, which is tilted
// back a little from vertical and stands on the ground's isometric axes. Two copies of
// the same outline — the front at the near face, the back pushed along the plane's
// normal — give it a thickness, and the band that opens between them is what makes it
// read as an object rather than a cut-out. No shading, no gradients: the depth is
// carried entirely by that band of two contours.
//
// Local coordinates: x = across the mask, y = toward the chin, one unit = half-width.

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;

const INK = '#A89B7C';        // front contour
const BACK = '#FBF6E9';       // the far face — a whisper off white, so the band shows
const RIM = '#C9BD9E';        // far edge / inner wall
const HAIR = '#D3C9AE';       // the lines describing the form
const HOLE = '#9E9174';       // the near edge of the eye

// -- the silhouette --------------------------------------------------------
// Wide across the brow, hugging the nose on the inner side, and cut off along the jaw
// in a broad curve — that last one is what keeps it from reading as a leaf.
function outline() {
  const p = new Path2D();
  p.moveTo(0.02, -0.96);
  p.bezierCurveTo(-0.38, -1.02, -0.78, -0.88, -0.93, -0.54);     // over the top to the temple
  p.bezierCurveTo(-1.05, -0.18, -1.01, 0.24, -0.87, 0.45);       // outer cheek
  p.bezierCurveTo(-0.73, 0.67, -0.45, 0.79, -0.22, 0.71);        // jaw
  p.bezierCurveTo(-0.10, 0.66, -0.03, 0.54, 0.00, 0.42);         // round the bottom corner
  p.bezierCurveTo(0.02, 0.26, 0.04, 0.08, 0.04, -0.06);          // up the cheek side
  p.bezierCurveTo(0.04, -0.36, 0.03, -0.70, 0.02, -0.96);        // up the bridge
  p.closePath();
  return p;
}

function eye() {
  const p = new Path2D();
  p.moveTo(-0.60, -0.50);
  p.bezierCurveTo(-0.48, -0.67, -0.22, -0.69, -0.09, -0.54);
  p.bezierCurveTo(-0.03, -0.46, -0.11, -0.40, -0.25, -0.39);
  p.bezierCurveTo(-0.42, -0.38, -0.54, -0.42, -0.60, -0.50);
  p.closePath();
  return p;
}

function detail() {
  const p = new Path2D();
  p.moveTo(-0.68, -0.60);
  p.bezierCurveTo(-0.46, -0.77, -0.20, -0.79, -0.02, -0.70);     // brow ridge
  // the nose: a ridge line just inside the edge, and the wing turning into the cheek
  p.moveTo(-0.02, -0.62);
  p.bezierCurveTo(-0.04, -0.30, -0.06, -0.04, -0.04, 0.10);
  p.moveTo(-0.04, 0.12);
  p.bezierCurveTo(-0.16, 0.16, -0.28, 0.20, -0.38, 0.26);
  p.moveTo(-0.50, -0.26);
  p.bezierCurveTo(-0.33, -0.19, -0.16, -0.20, -0.02, -0.28);     // under the eye
  p.moveTo(-0.82, 0.10);
  p.bezierCurveTo(-0.72, 0.36, -0.58, 0.52, -0.44, 0.60);        // cheek hollow
  return p;
}

let P = null;
function paths() {
  if (!P) P = { out: outline(), eye: eye(), det: detail() };
  return P;
}

// -- the 3D frame the mask lives in ---------------------------------------
// A mask plane tilted `tilt` degrees back from vertical, stood on the ground's axes.
// Everything is affine, so each basis vector is projected once and folded into a
// DOMMatrix — the paths are then baked in screen space and every stroke keeps its
// honest pixel width.
function frame(iso, u, { tilt, yaw }) {
  const b = tilt * D2R, y = yaw * D2R;
  const S = Math.SQRT1_2;
  const e1 = [S, 0, -S];                       // in-plane horizontal, along the screen x
  const d = [S, 0, S];                         // horizontal, pointing at the viewer
  const up = [-d[0] * Math.sin(b), Math.cos(b), -d[2] * Math.sin(b)];
  const down = [-up[0], -up[1], -up[2]];       // local +y, toward the chin
  const nm = [d[0] * Math.cos(b), Math.sin(b), d[2] * Math.cos(b)];   // plane normal

  const rot = (v, yy) => ({                       // rotate v toward nm about `up`
    x: v[0] * Math.cos(yy) + nm[0] * Math.sin(yy),
    y: v[1] * Math.cos(yy) + nm[1] * Math.sin(yy),
    z: v[2] * Math.cos(yy) + nm[2] * Math.sin(yy),
  });
  const A = y ? rot(e1, y) : { x: e1[0], y: 0, z: e1[2] };
  const N = y ? {
    x: -e1[0] * Math.sin(y) + nm[0] * Math.cos(y),
    y: nm[1] * Math.cos(y),
    z: -e1[2] * Math.sin(y) + nm[2] * Math.cos(y),
  } : { x: nm[0], y: nm[1], z: nm[2] };
  return { A, B: { x: down[0], y: down[1], z: down[2] }, N };
}

/**
 * @param {CanvasRenderingContext2D} c
 * @param {Function} iso   core/iso projectPoint
 * @param {number} u       design unit in px
 * @param {object} o       { pos:[X,Y,Z], R, tilt, yaw, thick }
 */
export function drawMask(c, iso, u, o) {
  const { pos, R, tilt = 20, yaw = 0, thick = 5.5 } = o;
  const { out, eye, det } = paths();
  const f = frame(iso, u, { tilt, yaw });
  const PR = 0.95;                       // the silhouette is drawn wide; this is its true proportion

  const base = iso(pos[0], pos[1], pos[2]);
  const b0 = iso(0, 0, 0);
  const vec = (v, k = R) => { const q = iso(v.x * k, v.y * k, v.z * k); return [q[0] - b0[0], q[1] - b0[1]]; };
  const A = vec(f.A), B = vec(f.B, R * PR), N = vec(f.N, 1);   // the normal is per world unit

  // one matrix per depth: front (0), back (−thick)
  const mat = depth => new DOMMatrix([
    A[0], A[1], B[0], B[1], base[0] + N[0] * depth, base[1] + N[1] * depth,
  ]);
  const mk = (p, m) => { const q = new Path2D(); q.addPath(p, m); return q; };

  const front = mat(0), back = mat(-thick);
  const outF = mk(out, front), eyeF = mk(eye, front);
  const outB = mk(out, back), eyeB = mk(eye, back);
  const detF = mk(det, front);

  // the shadow: one soft pool on the ground beneath it — handled further down

  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';

  // -- shadow: one soft pool of shade on the ground directly under it, nudged a little
  //    away from the light. A floating thing needs the contact, not a drawn shadow.
  //    The pool is a circle of the mask's own footprint, projected onto the ground.
  const gx = iso(pos[0], 0, pos[2]);
  const er = R * 0.66 * 1.2247 * u;               // world radius -> screen px on the iso plane
  c.save();
  c.filter = 'blur(22px)';
  c.fillStyle = 'rgba(146,130,98,0.20)';
  c.beginPath();
  c.ellipse(gx[0] + R * 0.18 * u, gx[1] + R * 0.06 * u, er, er * 0.5774, 0, 0, TAU);
  c.fill();
  c.filter = 'none';
  c.restore();

  // -- the far face: filled, outlined in the light rim colour --
  const bodyB = new Path2D(); bodyB.addPath(outB); bodyB.addPath(eyeB);
  c.fillStyle = BACK; c.fill(bodyB, 'evenodd');
  c.strokeStyle = RIM; c.lineWidth = 1.1;
  c.stroke(outB); c.stroke(eyeB);

  // -- the near face --
  const bodyF = new Path2D(); bodyF.addPath(outF); bodyF.addPath(eyeF);
  c.fillStyle = '#FFFFFF'; c.fill(bodyF, 'evenodd');
  c.strokeStyle = HAIR; c.lineWidth = 1.0; c.stroke(detF);
  c.strokeStyle = INK; c.lineWidth = 1.5; c.stroke(outF);
  c.strokeStyle = HOLE; c.lineWidth = 1.25; c.stroke(eyeF);

  c.restore();
}

export const MASK_SQUASH = 0.5774;
