const fs = require('node:fs');
const path = require('node:path');
const root = process.env.DSH_INSTALL_DIR.replace(/[\\/]node_modules[\\/]@deepseek-ai[\\/]dsh$/, '');
const sa = root + path.sep + 'node_modules';
// Check top-level and scoped for 'three'
const candidates = [];
function find(dir, depth) {
  if (depth > 2) return;
  let entries;
  try { entries = fs.readdirSync(dir); } catch (e) { return; }
  for (const e of entries) {
    if (e === 'three' || e === '@types') { candidates.push(path.join(dir, e)); }
    if (e.startsWith('@')) continue;
  }
}
// Just check common locations
const checks = [
  sa + path.sep + 'three',
  sa + path.sep + '.pnpm',
];
for (const c of checks) {
  if (fs.existsSync(c)) {
    try {
      const list = fs.readdirSync(c).filter(x => x.includes('three')).slice(0, 20);
      console.log(c, '->', list.join(', ') || '(no three entries at top)');
    } catch (e) { console.log(c, 'ERR', e.message); }
  } else {
    console.log(c, 'NOT EXISTS');
  }
}