// Bake a mesh into flat bitmaps — project once, then the frame loop is just drawImage.
//
// This is what lets imported assets be dense. A 50k-triangle ribcage costs nothing per
// frame because it is rasterised once at load; only its image moves afterwards. Keeping
// the work here (rather than in each project's scene) means procedural geometry and
// imported glTF take exactly the same path.
//
// The look is the house style: back faces dropped, the rest painted far to near with one
// flat tone per face chosen by how the face meets the camera-up axis, and a thin dark lip
// drawn behind the whole part so it reads as line art at any size.

const CAM = [0.5773502692, 0.5773502692, 0.5773502692];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * @param {Array<{name: string, pos: Float32Array, idx: Uint32Array}>} parts
 * @param {object} o
 *   iso      core/iso projectPoint (x, y, z) → [sx, sy, depth]
 *   tone     [top, slant, side] fill colours
 *   outline  lip colour
 *   kind     tag carried onto the baked item ('bone' | 'lung' | …)
 *   lip      how far the lip is pushed out, in pixels
 * @returns {Array<{kind, canvas, ox, oy, ytop, depth, cx, cy}>} sorted far → near
 */
export function bakeParts(parts, { iso, tone, outline, kind = 'mesh', lip = 1.5, pad = 5 }) {
  const baked = [];

  for (const part of parts) {
    const { pos, idx } = part;
    const nv = pos.length / 3;
    if (!nv || !idx.length) continue;

    // part centroid: the reference point that decides which way a face points outward
    let gx = 0, gy = 0, gz = 0;
    for (let i = 0; i < pos.length; i += 3) { gx += pos[i]; gy += pos[i + 1]; gz += pos[i + 2]; }
    gx /= nv; gy /= nv; gz /= nv;

    // project every vertex once
    const S = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) {
      const q = iso(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      S[i * 3] = q[0]; S[i * 3 + 1] = q[1]; S[i * 3 + 2] = q[2];
    }

    const faces = [];
    let dsum = 0, ytop = -Infinity;
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f], b = idx[f + 1], c = idx[f + 2];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      let nn = crs(sub([pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]], [ax, ay, az]),
        sub([pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]], [ax, ay, az]));
      const len = Math.hypot(nn[0], nn[1], nn[2]);
      if (len < 1e-12) continue;                    // sliver: no usable normal
      nn = [nn[0] / len, nn[1] / len, nn[2] / len];

      const cx = (ax + pos[b * 3] + pos[c * 3]) / 3;
      const cy = (ay + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3;
      const cz = (az + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
      // flip toward outside: a model's winding is not to be trusted
      if (nn[0] * (cx - gx) + nn[1] * (cy - gy) + nn[2] * (cz - gz) < 0) nn = [-nn[0], -nn[1], -nn[2]];

      const k = nn[0] * CAM[0] + nn[1] * CAM[1] + nn[2] * CAM[2];
      if (k <= 0.02) continue;                      // back face

      const pa = [S[a * 3], S[a * 3 + 1], S[a * 3 + 2]];
      const pb = [S[b * 3], S[b * 3 + 1], S[b * 3 + 2]];
      const pc = [S[c * 3], S[c * 3 + 1], S[c * 3 + 2]];
      dsum += (pa[2] + pb[2] + pc[2]) / 3;
      const yt = Math.max(ay, pos[b * 3 + 1], pos[c * 3 + 1]);
      if (yt > ytop) ytop = yt;
      faces.push({
        p: [pa, pb, pc],
        tone: nn[1] > 0.70 ? 0 : nn[1] > 0.10 ? 1 : 2,
        z: (pa[2] + pb[2] + pc[2]) / 3,
      });
    }
    if (!faces.length) continue;

    // bounds
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const { p } of faces) for (const q of p) {
      if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0];
      if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
    }
    x0 = Math.floor(x0 - pad); y0 = Math.floor(y0 - pad);
    const cw = Math.ceil(x1 + pad) - x0, ch = Math.ceil(y1 + pad) - y0;
    if (!(cw > 0 && ch > 0)) continue;

    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const c2 = cv.getContext('2d');
    c2.translate(-x0, -y0);
    c2.lineJoin = 'round';

    // the lip: every face pushed out from its own centre, unioned in the outline colour
    c2.beginPath();
    for (const { p } of faces) {
      const mx = (p[0][0] + p[1][0] + p[2][0]) / 3, my = (p[0][1] + p[1][1] + p[2][1]) / 3;
      for (let i = 0; i < 3; i++) {
        const dx = p[i][0] - mx, dy = p[i][1] - my, l = Math.hypot(dx, dy) || 1;
        const x = p[i][0] + (dx / l) * lip, y = p[i][1] + (dy / l) * lip;
        i ? c2.lineTo(x, y) : c2.moveTo(x, y);
      }
      c2.closePath();
    }
    c2.fillStyle = outline; c2.fill();

    // far to near so nearer faces cover
    faces.sort((u, v) => u.z - v.z);
    for (const { p, tone: t } of faces) {
      c2.beginPath();
      c2.moveTo(p[0][0], p[0][1]);
      c2.lineTo(p[1][0], p[1][1]);
      c2.lineTo(p[2][0], p[2][1]);
      c2.closePath();
      c2.fillStyle = tone[t];
      c2.fill();
    }

    baked.push({
      kind, canvas: cv, ox: x0, oy: y0, ytop, depth: dsum / faces.length,
      cx: x0 + cw / 2, cy: y0 + ch / 2, name: part.name,
    });
  }

  baked.sort((a, b) => a.depth - b.depth);       // far → near
  return baked;
}
