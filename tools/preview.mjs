// Personal development preview. Serve only the files shipped with the game.
import { createServer } from 'node:http';
import { realpath, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm',
  '.task': 'application/octet-stream', '.md': 'text/plain', '.txt': 'text/plain',
};

export function preview() {
  return createServer(async (req, res) => {
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    const missing = () => res.writeHead(404).end();
    try {
      const path = decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html');
      const type = types[extname(path)];
      if (!type || /\\|\/\./.test(path) ||
          !/^\/(?:(?:assets|css|data|icons|js|vendor)\/|(?:index\.html|manifest\.webmanifest|sw\.js)$)/.test(path)) return missing();
      const file = join(root, path);
      if (await realpath(file) !== file) return missing();
      const info = await stat(file);
      if (!info.isFile()) return missing();
      res.writeHead(200, {
        'Content-Type': type, 'Content-Length': info.size, 'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch {
      missing();
    }
  });
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const host = process.argv.includes('--cloud') ? '0.0.0.0' : '127.0.0.1';
  preview().listen(3000, host, () => console.log(host === '127.0.0.1'
    ? 'Open CORNER at http://127.0.0.1:3000/' : 'CORNER is ready on HTTP preview port 3000.'));
}
