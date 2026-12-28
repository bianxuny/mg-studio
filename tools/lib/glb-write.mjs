// Minimal glTF 2.0 binary (.glb) writer — build-time only.
//
// Why a writer at all: the project's geometry is generated, not downloaded, but it should
// still leave the pipeline as a real, inspectable 3D asset. A .glb opens in Blender,
// in any glTF viewer, and — most importantly — can later be swapped for a scanned model
// without touching a line of renderer code.
//
// Layout: 12-byte header, JSON chunk (space padded), BIN chunk (zero padded).

const GLB_MAGIC = 0x46546c67;   // 'glTF'
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const pad4 = n => (4 - (n % 4)) % 4;

/**
 * @param {Array<{name: string, pos: Float32Array, idx: Uint32Array}>} parts
 * @param {{generator?: string}} opts
 * @returns {Uint8Array}
 */
export function writeGLB(parts, { generator = 'MG Studio build-ribcage' } = {}) {
  const views = [];          // { offset, length }
  const blobs = [];
  let off = 0;

  const addView = (typed) => {
    const bytes = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    if (off % 4) { const p = pad4(off); blobs.push(new Uint8Array(p)); off += p; }
    const view = { offset: off, length: bytes.byteLength };
    blobs.push(bytes); off += bytes.byteLength;
    views.push(view);
    return views.length - 1;
  };

  const accessors = [];
  const meshes = [];
  const nodes = [];

  for (const part of parts) {
    const { pos, idx } = part;
    const nv = pos.length / 3;

    // POSITION needs min/max in the glTF spec
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = pos[i + k];
        if (v < mn[k]) mn[k] = v;
        if (v > mx[k]) mx[k] = v;
      }
    }

    const vView = addView(pos);
    accessors.push({
      bufferView: vView, componentType: 5126, count: nv, type: 'VEC3', min: mn, max: mx,
    });
    const posAcc = accessors.length - 1;

    const iView = addView(idx);
    accessors.push({ bufferView: iView, componentType: 5125, count: idx.length, type: 'SCALAR' });
    const idxAcc = accessors.length - 1;

    meshes.push({ name: part.name, primitives: [{ attributes: { POSITION: posAcc }, indices: idxAcc, mode: 4 }] });
    nodes.push({ name: part.name, mesh: meshes.length - 1 });
  }

  const bin = new Uint8Array(off + pad4(off));
  let w = 0;
  for (const b of blobs) { bin.set(b, w); w += b.byteLength; }

  const json = {
    asset: { version: '2.0', generator },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    accessors,
    bufferViews: views.map(v => ({ buffer: 0, byteOffset: v.offset, byteLength: v.length })),
    buffers: [{ byteLength: bin.byteLength }],
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonPad = pad4(jsonBytes.byteLength);
  const jsonLen = jsonBytes.byteLength + jsonPad;

  const total = 12 + 8 + jsonLen + 8 + bin.byteLength;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);

  dv.setUint32(0, GLB_MAGIC, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);

  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, CHUNK_JSON, true);
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.byteLength, 20 + jsonLen);   // JSON pads with spaces

  const binStart = 20 + jsonLen;
  dv.setUint32(binStart, bin.byteLength, true);
  dv.setUint32(binStart + 4, CHUNK_BIN, true);
  out.set(bin, binStart + 8);

  return out;
}
