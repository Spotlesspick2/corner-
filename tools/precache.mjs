// Maintenance helper (not a build step): rewrites the file list inside sw.js so the app works offline.
// Run with: node tools/precache.mjs
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const include = ['index.html', 'manifest.webmanifest', 'css', 'js', 'data', 'vendor', 'icons', 'assets'];
const files = [];
const walk = (p) => {
  if (/vendor[\\/]mediapipe/.test(p)) return; // the pose tracker (20 MB) loads only when camera tracking is switched on
  if (statSync(p).isDirectory()) { for (const f of readdirSync(p)) walk(join(p, f)); return; }
  if (/\.(html|css|js|json|webmanifest|png|svg|txt|md)$/.test(p)) files.push(relative(root, p).split('\\').join('/'));
};
for (const i of include) walk(join(root, i));
files.sort();
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const list = 'const FILES = [\n  \'./\',\n' + files.map((f) => `  './${f}',`).join('\n') + '\n];';
const ver = readFileSync(join(root, 'js/core/version.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];
const out = sw.replace(/const FILES = \[[\s\S]*?\];/, list).replace(/const VERSION = '[^']*';/, `const VERSION = '${ver}';`);
writeFileSync(join(root, 'sw.js'), out);
console.log(`sw.js: ${ver}, ${files.length} files`);
