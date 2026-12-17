// Maintenance helper (not a build step): rewrites the file list inside sw.js so the app works offline.
// Run with: node tools/precache.mjs
import { createHash } from 'node:crypto';
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
// the offline pack list (Settings › Use it offline): coach voices and the camera tracker, which otherwise
// download a piece at a time the first time they are used
{
  const vdir = join(root, 'assets/voice'), voices = {};
  for (const id of readdirSync(vdir).filter((d) => statSync(join(vdir, d)).isDirectory()).sort()) {
    const mp3 = readdirSync(join(vdir, id)).filter((f) => f.endsWith('.mp3'));
    voices[id] = { n: mp3.length, mb: Math.round(mp3.reduce((a, f) => a + statSync(join(vdir, id, f)).size, 0) / 1e5) / 10 };
  }
  const mdir = join(root, 'vendor/mediapipe'), tf = [];
  const mwalk = (p) => { if (statSync(p).isDirectory()) { for (const f of readdirSync(p)) mwalk(join(p, f)); return; } if (/\.(mjs|js|wasm|task)$/.test(p)) tf.push(relative(root, p).split('\\').join('/')); };
  mwalk(mdir); tf.sort();
  const tracker = { files: tf, mb: Math.round(tf.reduce((a, f) => a + statSync(join(root, f)).size, 0) / 1e5) / 10 };
  writeFileSync(join(root, 'assets/offline.json'), JSON.stringify({ voices, tracker }) + '\n');
}
const include = ['index.html', 'manifest.webmanifest', 'css', 'js', 'data', 'vendor', 'icons', 'assets'];
const files = [];
const walk = (p) => {
  if (/vendor[\\/]mediapipe/.test(p)) return; // the pose tracker (30 MB) loads only when camera tracking is switched on
  if (statSync(p).isDirectory()) { for (const f of readdirSync(p)) walk(join(p, f)); return; }
  if (/\.(html|css|js|json|webmanifest|png|svg|txt|md)$/.test(p)) files.push(relative(root, p).split('\\').join('/'));
};
for (const i of include) walk(join(root, i));
files.sort();
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const list = 'const FILES = [\n  \'./\',\n' + files.map((f) => `  './${f}',`).join('\n') + '\n];';
// Repair only bytes belonging to the installed version, even during a rollout.
// The root and index.html are two entry URLs for the same document.
const hashes = ['index.html', ...files].map(file =>
  'sha256-' + createHash('sha256').update(readFileSync(join(root, file))).digest('base64'));
const repair = 'const REPAIR_HASHES = [\n' + hashes.map(hash => `  '${hash}',`).join('\n') + '\n];';
const ver = readFileSync(join(root, 'js/core/version.js'), 'utf8').match(/VERSION = '([^']+)'/)[1];
const out = sw.replace(/const REPAIR_HASHES = \[[\s\S]*?\];/, repair).replace(/const FILES = \[[\s\S]*?\];/, list).replace(/const VERSION = '[^']*';/, `const VERSION = '${ver}';`);
writeFileSync(join(root, 'sw.js'), out);
console.log(`sw.js: ${ver}, ${files.length} files`);
