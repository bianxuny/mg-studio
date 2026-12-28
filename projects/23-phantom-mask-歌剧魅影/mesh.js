// Mesh support for the mask: load an OBJ or a GLB, then draw it flat on the iso ground.
//
// The series is plain Canvas 2D, so there is no texture and no per-pixel shading here.
// A mesh is drawn the way a flat illustration would draw it:
//   · every face is filled with one of a handful of flat tones, chosen by how square-on
//     it sits to the light — quantised normals, so the surface steps instead of grading
//   · faces turned away from the camera are dropped, the rest are painted far to near
//   · the silhouette (the edges between a kept face and a dropped one) is stroked as one
//     hairline, which is what makes a 3k-triangle scan read as line art
//
// No gradients, no materials, no specular. Depth is the only thing that changes a tone.

const TAU = Math.PI * 2;

// -- parsing ---------------------------------------------------------------

/** OBJ text → { pos: Float32Array, idx: Uint32Array } — positions only, faces triangulated. */
export function parseOBJ(text) {
  const vs = [], idx = [];
  for (const line of text.split('\n')) {
    const s = line.trim();
    if (!s || s[0] === '#') continue;
    if (s.startsWith('v ')) {
      const p = s.split(/\s+/);
      vs.push(+p[1], +p[2], +p[3]);
    } else if (s.startsWith('f ')) {
      const f = s.slice(2).trim().split(/\s+/).map(t => {
        const i = parseInt(t, 10);
        return i < 0 ? vs.length / 3 + i : i - 1;
      });
      for (let k = 2; k < f.length; k++) idx.push(f[0], f[k - 1], f[k]);
    }
  }
  return { pos: new Float32Array(vs), idx: new Uint32Array(idx) };
}

const GLB_MAGIC = 0x46546c67;      // 'glTF'
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const TYPE_N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

/** Read one accessor as a typed array over the binary chunk. */
function accessor(gltf, bin, i) {
  const acc = gltf.accessors[i];
  const bv = gltf.bufferViews[acc.bufferView];
  const T = COMP[acc.componentType];
  const n = TYPE_N[acc.type];
  const stride = bv.byteStride || 0;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  if (!stride || stride === n * T.BYTES_PER_ELEMENT) {
    return new T(bin, base, acc.count * n);
  }
  // interleaved: gather
  const out = new T(acc.count * n);
  const src = new DataView(bin, 0);
  const off = { 5126: src.getFloat32, 5123: src.getUint16, 5125: src.getUint32, 5121: src.getUint8 }[acc.componentType];
  for (let k = 0; k < acc.count; k++) {
    for (let c = 0; c < n; c++) {
      const at = base + k * stride + c * T.BYTES_PER_ELEMENT;
      out[k * n + c] = off.call(src, at, true);
    }
  }
  return out;
}

function mat4Mul(a, b) {
  const o = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k];
    o[i * 4 + j] = s;
  }
  return o;
}

function nodeMatrix(n) {
  if (n.matrix) return n.matrix.slice();
  const [tx, ty, tz] = n.translation || [0, 0, 0];
  const [x, y, z, w] = n.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = n.scale || [1, 1, 1];
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

/** GLB buffer → { pos, idx }, with node transforms applied. */
export function parseGLB(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== GLB_MAGIC) throw new Error('not a GLB');
  let off = 12, json = null, bin = null;
  while (off < dv.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    const start = off + 8;
    if (type === CHUNK_JSON) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, start, len)));
    else if (type === CHUNK_BIN) bin = buf.slice(start, start + len);
    off = start + len;
  }
  if (!json || !bin) throw new Error('GLB is missing its JSON or BIN chunk');

  // walk the default scene and collect every mesh primitive, with its world matrix
  const pos = [], idx = [];
  let vbase = 0;
  const walk = (ni, parent) => {
    const n = json.nodes[ni];
    const m = mat4Mul(parent, nodeMatrix(n));
    if (n.mesh !== undefined) {
      for (const prim of json.meshes[n.mesh].primitives) {
        const P = accessor(json, bin, prim.attributes.POSITION);
        const I = prim.indices !== undefined ? accessor(json, bin, prim.indices) : null;
        const count = P.length / 3;
        for (let k = 0; k < count; k++) {
          const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
          pos.push(
            m[0] * x + m[4] * y + m[8] * z + m[12],
            m[1] * x + m[5] * y + m[9] * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14],
          );
        }
        if (I) for (let k = 0; k < I.length; k++) idx.push(I[k] + vbase);
        else for (let k = 0; k < count; k++) idx.push(k + vbase);
        vbase += count;
      }
    }
    for (const c of n.children || []) walk(c, m);
  };
  const scene = json.scenes[json.scene || 0];
  const roots = (scene && scene.nodes) || json.nodes.map((_, i) => i);
  for (const ni of roots) walk(ni, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  return { pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

/** Load either format from a URL, by extension. */
export async function loadMesh(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (/\.glb$/i.test(url)) return parseGLB(await res.arrayBuffer());
  return parseOBJ(await res.text());
}

/** Axis-aligned bounds, in model units. */
export function bounds({ pos }) {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) {
    if (pos[i + k] < mn[k]) mn[k] = pos[i + k];
    if (pos[i + k] > mx[k]) mx[k] = pos[i + k];
  }
  return {
    mn, mx,
    size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]],
    center: [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2],
  };
}

/** Centre the mesh and shrink it so its longest axis spans 2 units (half-extent 1). */
export function normalize(mesh) {
  const b = bounds(mesh);
  const s = 2 / (Math.max(b.size[0], b.size[1], b.size[2]) || 1);
  const p = new Float32Array(mesh.pos.length);
  for (let i = 0; i < mesh.pos.length; i += 3) {
    p[i] = (mesh.pos[i] - b.center[0]) * s;
    p[i + 1] = (mesh.pos[i + 1] - b.center[1]) * s;
    p[i + 2] = (mesh.pos[i + 2] - b.center[2]) * s;
  }
  return { pos: p, idx: mesh.idx, size: b.size, fitted: s };
}

// -- drawing ---------------------------------------------------------------

// The iso camera looks down (1,1,1): that is the direction the projection collapses.
const VX = 1 / Math.sqrt(3), VY = VX, VZ = VX;

// Low sun, upper left, and raking: the more it comes from the side, the more the form
// shows in a flat fill — a light straight down the nose would leave the face one tone.
const LX = -0.72, LY = 0.52, LZ = 0.46;

// Flat ramp: near-white where the face turns to the light, warm grey where it turns away.
// Six steps, no gradient between them.
const TONE = ['#FFFFFF', '#FDFAF2', '#F8F1E2', '#F0E6D0', '#E4D5B8', '#D2BE99'];

/**
 * @param {CanvasRenderingContext2D} c
 * @param {{pos: Float32Array, idx: Uint32Array}} mesh
 * @param {object} o
 *   iso      core/iso's projectPoint
 *   pos      world position [X, Y, Z]
 *   scale    world units per model unit
 *   rot      [rx, ry, rz] in radians
 *   tone     ramp override
 *   outline  stroke colour of the silhouette, or null
 */
export function drawMesh(c, mesh, o) {
  const { iso, pos = [0, 0, 0], scale = 1, rot = [0, 0, 0], tone = TONE, outline = '#B4A98B' } = o;
  const P = mesh.pos, I = mesh.idx, nv = P.length / 3, nf = I.length / 3;

  // model → world: rotation (Y, then X, then Z), uniform scale, translate
  const [rx, ry, rz] = rot;
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const W = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    let t;
    t = y * cy - z * sy; z = y * sy + z * cy; y = t;          // about Y
    t = y * cx - z * sx; z = y * sx + z * cx; y = t;          // about X
    t = x * cz - y * sz; y = x * sz + y * cz; x = t;          // about Z
    W[i * 3] = pos[0] + x * scale;
    W[i * 3 + 1] = pos[1] + y * scale;
    W[i * 3 + 2] = pos[2] + z * scale;
  }

  // project once
  const S = new Float32Array(nv * 3);            // screen x, screen y, depth
  for (let i = 0; i < nv; i++) {
    const q = iso(W[i * 3], W[i * 3 + 1], W[i * 3 + 2]);
    S[i * 3] = q[0]; S[i * 3 + 1] = q[1]; S[i * 3 + 2] = q[2];
  }

  // keep the faces turned toward the camera; bucket each by its quantised tone
  const K = tone.length - 1;
  const keep = [];
  const edgeSeen = new Map();
  for (let f = 0; f < nf; f++) {
    const a = I[f * 3], b = I[f * 3 + 1], d = I[f * 3 + 2];
    const ax = W[a * 3], ay = W[a * 3 + 1], az = W[a * 3 + 2];
    const e1x = W[b * 3] - ax, e1y = W[b * 3 + 1] - ay, e1z = W[b * 3 + 2] - az;
    const e2x = W[d * 3] - ax, e2y = W[d * 3 + 1] - ay, e2z = W[d * 3 + 2] - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz);
    // a sliver with no area has no usable normal — it would flicker between front and
    // back and drag garbage into the silhouette, so it never counts at all
    if (len < 1e-12) continue;
    nx /= len; ny /= len; nz /= len;
    const facing = nx * VX + ny * VY + nz * VZ;
    const front = facing > 0;
    // remember silhouette edges: edges that sit between a front face and a back one
    for (const [p, q] of [[a, b], [b, d], [d, a]]) {
      const key = p < q ? p * 100000 + q : q * 100000 + p;
      const e = edgeSeen.get(key);
      if (e === undefined) edgeSeen.set(key, { p, q, front });
      else if (e.front !== front) e.sil = true;
    }
    if (!front) continue;
    // how square-on the face sits to the light: 1 = facing it, 0 = edge-on, −1 = away
    const lit = nx * LX + ny * LY + nz * LZ;
    const t = Math.min(K, Math.max(0, Math.round((1 - lit) * 0.5 * K)));
    keep.push({ a, b, d, z: (S[a * 3 + 2] + S[b * 3 + 2] + S[d * 3 + 2]) / 3, t });
  }
  keep.sort((x, y) => x.z - y.z);                // far first

  c.save();
  c.lineJoin = 'round';
  for (const f of keep) {
    c.beginPath();
    c.moveTo(S[f.a * 3], S[f.a * 3 + 1]);
    c.lineTo(S[f.b * 3], S[f.b * 3 + 1]);
    c.lineTo(S[f.d * 3], S[f.d * 3 + 1]);
    c.closePath();
    c.fillStyle = tone[f.t];
    c.fill();
  }

  // the outline. A modelled shell hands back its rim rings directly, so the silhouette
  // is one clean hairline; a raw scan has to be sifted for the front/back boundary.
  if (outline) {
    const p = new Path2D();
    if (mesh.contours && mesh.contours.length) {
      for (const ring of mesh.contours) {
        for (let k = 0; k < ring.length; k++) {
          const v = ring[k];
          if (k) p.lineTo(S[v * 3], S[v * 3 + 1]); else p.moveTo(S[v * 3], S[v * 3 + 1]);
        }
        p.closePath();
      }
    } else {
      for (const e of edgeSeen.values()) {
        if (!e.sil) continue;
        p.moveTo(S[e.p * 3], S[e.p * 3 + 1]);
        p.lineTo(S[e.q * 3], S[e.q * 3 + 1]);
      }
    }
    c.strokeStyle = outline; c.lineWidth = 1.3; c.stroke(p);
  }
  c.restore();

  return { verts: nv, faces: keep.length };
}

export const MESH_TONES = TONE;
