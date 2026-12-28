// glTF 2.0 binary reader — the only 3D dependency the runtime has.
//
// Everything the renderer needs from an asset is:
//   parts: [{ name, pos: Float32Array, idx: Uint32Array }]
// No materials, no textures, no skinning: the series is flat Canvas 2D, so colour comes
// from the project palette and texture would only fight it. Node names are kept because
// they are what animation hooks hang on ("grow the ribs", "flower on rib-R05").
//
// Handles the parts of the spec these assets actually use: multiple meshes/nodes, node
// transform hierarchies, interleaved buffer views, and .gltf + .bin as well as .glb.

const GLB_MAGIC = 0x46546c67;    // 'glTF'
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const TYPE_N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

function readAccessor(gltf, bin, i) {
  const acc = gltf.accessors[i];
  const bv = gltf.bufferViews[acc.bufferView];
  const T = COMP[acc.componentType];
  const n = TYPE_N[acc.type];
  const stride = bv.byteStride || 0;
  const base = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  if (!stride || stride === n * T.BYTES_PER_ELEMENT) return new T(bin, base, acc.count * n);
  const out = new T(acc.count * n);
  const dv = new DataView(bin, 0);
  const get = { 5126: dv.getFloat32, 5123: dv.getUint16, 5125: dv.getUint32, 5121: dv.getUint8, 5122: dv.getInt16 }[acc.componentType];
  for (let k = 0; k < acc.count; k++) {
    for (let c = 0; c < n; c++) out[k * n + c] = get.call(dv, base + k * stride + c * T.BYTES_PER_ELEMENT, true);
  }
  return out;
}

const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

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

/** Walk the scene graph and collect one part per mesh node. */
function collect(gltf, bin) {
  const parts = [];
  const walk = (ni, parent) => {
    const n = gltf.nodes[ni];
    const m = mat4Mul(parent, nodeMatrix(n));
    if (n.mesh !== undefined) {
      const mesh = gltf.meshes[n.mesh];
      const posChunks = [], idxChunks = [];
      let vbase = 0;
      for (let pi = 0; pi < mesh.primitives.length; pi++) {
        const prim = mesh.primitives[pi];
        const P = readAccessor(gltf, bin, prim.attributes.POSITION);
        const I = prim.indices !== undefined ? readAccessor(gltf, bin, prim.indices) : null;
        const count = P.length / 3;
        const out = new Float32Array(count * 3);
        for (let k = 0; k < count; k++) {
          const x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
          out[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12];
          out[k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
          out[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        }
        posChunks.push(out);
        if (I) {
          const oi = new Uint32Array(I.length);
          for (let k = 0; k < I.length; k++) oi[k] = I[k] + vbase;
          idxChunks.push(oi);
        } else {
          const oi = new Uint32Array(count);
          for (let k = 0; k < count; k++) oi[k] = k + vbase;
          idxChunks.push(oi);
        }
        vbase += count;
      }
      // one node with several primitives still reads as one part
      let nv = 0, ni2 = 0;
      for (const p of posChunks) nv += p.length / 3;
      for (const c of idxChunks) ni2 += c.length;
      const pos = new Float32Array(nv * 3), idx = new Uint32Array(ni2);
      let vo = 0, io = 0;
      for (const p of posChunks) { pos.set(p, vo * 3); vo += p.length / 3; }
      for (const c of idxChunks) { idx.set(c, io); io += c.length; }
      parts.push({ name: n.name || mesh.name || `part${parts.length}`, pos, idx });
    }
    for (const c of n.children || []) walk(c, m);
  };
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  const roots = scene?.nodes || (gltf.nodes || []).map((_, i) => i);
  for (const ni of roots) walk(ni, IDENT);
  return parts;
}

/** GLB bytes → parts. */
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
  return collect(json, bin);
}

/** .gltf JSON + its external .bin → parts. */
export async function parseGLTF(json, baseUrl) {
  const bufs = [];
  for (const b of json.buffers || []) {
    if (b.uri?.startsWith('data:')) {
      bufs.push(Uint8Array.from(atob(b.uri.split(',')[1]), c => c.charCodeAt(0)).buffer);
    } else if (b.uri) {
      bufs.push(await (await fetch(new URL(b.uri, baseUrl))).arrayBuffer());
    } else bufs.push(new ArrayBuffer(0));
  }
  // the reader assumes buffer 0; these assets only ever have one
  return collect(json, bufs[0]);
}

/** Load .glb (or .gltf) from a URL and return parts. */
export async function loadGLB(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  if (/\.gltf$/i.test(url)) return parseGLTF(await res.json(), url);
  return parseGLB(await res.arrayBuffer());
}

/** Parts → the older `{ name, tris }` shape, for callers that sample surfaces. */
export function partsToTris(parts) {
  const out = [];
  for (const p of parts) {
    const { pos, idx } = p, tris = [];
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f] * 3, b = idx[f + 1] * 3, c = idx[f + 2] * 3;
      tris.push([[pos[a], pos[a + 1], pos[a + 2]], [pos[b], pos[b + 1], pos[b + 2]], [pos[c], pos[c + 1], pos[c + 2]]]);
    }
    out.push({ name: p.name, tris });
  }
  return out;
}

/** `{ name, tris }` → parts, for generators that still build triangle lists. */
export function partsFromTris(groups) {
  return groups.map(g => {
    const pos = new Float32Array(g.tris.length * 9);
    const idx = new Uint32Array(g.tris.length * 3);
    for (let f = 0; f < g.tris.length; f++) {
      const t = g.tris[f];
      for (let k = 0; k < 3; k++) {
        pos[f * 9 + k * 3] = t[k][0];
        pos[f * 9 + k * 3 + 1] = t[k][1];
        pos[f * 9 + k * 3 + 2] = t[k][2];
        idx[f * 3 + k] = f * 3 + k;
      }
    }
    return { name: g.name, pos, idx };
  });
}
