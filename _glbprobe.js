// Inspect GLB: list animations, meshes, and scene structure.
const fs = require('node:fs');
function parseGlb(p) {
  const buf = fs.readFileSync(p);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const magic = dv.getUint32(0, true);
  const version = dv.getUint32(4, true);
  const length = dv.getUint32(8, true);
  let json = null;
  let off = 12;
  while (off < length) {
    const chunkLen = dv.getUint32(off, true);
    const chunkType = dv.getUint32(off + 4, true);
    const data = buf.slice(off + 8, off + 8 + chunkLen);
    if (chunkType === 0x4e4f534a) { // 'JSON'
      json = JSON.parse(data.toString('utf8'));
    }
    off += 8 + chunkLen;
  }
  return { magic, version, length, gltf: json };
}
for (const f of process.argv.slice(2)) {
  const r = parseGlb(f);
  const g = r.gltf;
  console.log('===', f, 'len', r.length);
  if (!g) { console.log('  no json'); continue; }
  console.log('  asset:', JSON.stringify(g.asset));
  if (g.animations) {
    console.log('  animations (' + g.animations.length + '):');
    for (const a of g.animations) console.log('    -', a.name || '(unnamed)');
  } else console.log('  animations: none');
  console.log('  meshes:', (g.meshes || []).length, 'nodes:', (g.nodes || []).length, 'skins:', (g.skins || []).length, 'materials:', (g.materials || []).length);
  console.log('  scenes:', (g.scenes || []).map(s => s.name || '(unnamed)').join(', '));
  // accessor min/max to estimate size for largest mesh
}