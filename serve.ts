// Tiny static server for local play: serves game/ on http://localhost:8080
// with correct types for the module scripts. Node 22, standard library only.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = fileURLToPath(new URL('./game/', import.meta.url));
const port = Number(process.env.PORT || 8080);

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || '/', 'http://localhost');
    const requested = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const safePath = normalize(requested).replace(/^(\.\.[/\\])+/, '');
    const body = await readFile(join(gameDir, safePath));
    response.writeHead(200, {
      'content-type': types[extname(safePath)] || 'application/octet-stream',
      'cache-control': 'no-store',
    });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found. Comet Kart lives at /index.html\n');
  }
});

server.listen(port, () => {
  console.log(`Comet Kart at http://localhost:${port}/  (Ctrl+C to stop)`);
});
