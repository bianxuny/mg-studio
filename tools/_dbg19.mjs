import { ribMesh } from '../projects/19-bone-bloom-骨骼开花/ribcage.js';
const gs = ribMesh();
const by = {};
for (const g of gs) by[g.name] = (by[g.name] || 0) + g.tris.length;
console.log('groups', gs.length, by, 'total tris', Object.values(by).reduce((a, b) => a + b, 0));
const b = [Infinity, Infinity, -Infinity, -Infinity];
for (const g of gs) for (const t of g.tris) for (const q of t) {
  b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[2]); b[3] = Math.max(b[3], q[1]);
}
console.log('world bbox x', b[0].toFixed(1), b[2].toFixed(1), 'y', b[1].toFixed(1), b[3].toFixed(1));
