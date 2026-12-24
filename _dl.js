const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');

const files = [
  ['https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js', 'vendor/three.min.js'],
  ['https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/loaders/GLTFLoader.js', 'vendor/GLTFLoader.js'],
  ['https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/controls/OrbitControls.js', 'vendor/OrbitControls.js'],
];

let pending = files.length;
for (const [url, rel] of files) {
  const out = path.join(process.cwd(), rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  https.get(url, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400) {
      console.log(rel, 'redirect', res.headers.location);
      res.resume(); pending--; return;
    }
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => {
      const buf = Buffer.concat(chunks);
      fs.writeFileSync(out, buf);
      console.log(rel, 'OK', buf.length, 'bytes');
      pending--;
      if (pending === 0) console.log('ALL DONE');
    });
  }).on('error', (e) => { console.log(rel, 'ERROR', e.message); pending--; });
}