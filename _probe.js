// Reusable ASAR-aware probe: run with ELECTRON_RUN_AS_NODE=1 <DSH_NODE_EXECUTABLE> this.js <cmd> [args]
const fs = require('node:fs');
const path = require('node:path');
const argv = process.argv.slice(2);
const cmd = argv[0];

const root = process.env.DSH_INSTALL_DIR.replace(/[\\/]node_modules[\\/]@deepseek-ai[\\/]dsh$/, '');
const sa = root + path.sep + 'node_modules' + path.sep + '@deepseek-ai';

function walk(dir, out, depth = 0) {
  if (depth > 4) return;
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch (e) { out.push('ERR ' + dir + ': ' + e.message); return; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push('  '.repeat(depth) + e.name + '/');
      walk(p, out, depth + 1);
    } else {
      out.push('  '.repeat(depth) + e.name);
    }
  }
}

if (cmd === 'list') {
  const d = argv[1];
  const out = [];
  walk(sa + path.sep + d, out);
  console.log(out.slice(0, 400).join('\n'));
} else if (cmd === 'grep') {
  // grep <pkgDirOrFile> <term>  — search .js/.ts/.md files under package (bounded)
  const target = argv[1];
  const term = argv[2];
  const results = [];
  function searchFile(fp) {
    try {
      const st = fs.statSync(fp);
      if (st.size > 1024 * 1024) return;
      const text = fs.readFileSync(fp, 'utf8');
      const lines = text.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes(term)) {
          results.push(fp + ':' + (i + 1) + ': ' + lines[i].trim().slice(0, 240));
          if (results.length >= 40) return true;
        }
      }
    } catch (e) {}
    return false;
  }
  function scanDir(dir, depth) {
    if (depth > 5 || results.length >= 40) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (e) { return; }
    for (const e of entries) {
      if (results.length >= 40) return;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue;
        scanDir(p, depth + 1);
      } else if (/\.(js|ts|tsx|mjs|cjs|md|json)$/.test(e.name)) {
        if (searchFile(p)) return;
      }
    }
  }
  let start = target;
  let isFile = false;
  try { isFile = fs.statSync(start).isFile(); } catch (e) {}
  if (isFile) searchFile(start);
  else scanDir(sa + path.sep + target, 0);
  console.log(results.join('\n') || 'NO MATCH');
}