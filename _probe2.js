const fs = require('node:fs');
const path = require('node:path');
const root = process.env.DSH_INSTALL_DIR.replace(/[\\/]node_modules[\\/]@deepseek-ai[\\/]dsh$/, '');
const sa = root + path.sep + 'node_modules' + path.sep + '@deepseek-ai';
const results = [];
function searchFile(fp, term) {
  try {
    const st = fs.statSync(fp);
    if (st.size > 1024 * 1024) return false;
    const text = fs.readFileSync(fp, 'utf8');
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes(term)) {
        results.push(fp + ':' + (i + 1) + ': ' + lines[i].trim().slice(0, 220));
        if (results.length >= 30) return true;
      }
    }
  } catch (e) {}
  return false;
}
function scanDir(dir, depth) {
  if (depth > 6 || results.length >= 30) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of entries) {
    if (results.length >= 30) return;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue;
      scanDir(p, depth + 1);
    } else if (/\.(ts|tsx)$/.test(e.name)) {
      if (searchFile(p, "name: 'main'")) return;
    }
  }
}
scanDir(sa + path.sep + 'dsh-client-ui-layout', 0);
console.log(results.join('\n') || 'NO MATCH');