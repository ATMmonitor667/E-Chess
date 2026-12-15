import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { lichessClient } from './puzzles.js';

const assets = new Map([
  ['/', ['public/index.html', 'text/html']],
  ['/app.js', ['public/app.js', 'text/javascript']],
  ['/style.css', ['public/style.css', 'text/css']],
  ['/lab', ['public/lab/index.html', 'text/html']],
  ['/lab/app.js', ['public/lab/app.js', 'text/javascript']],
  ['/lab/engine.js', ['public/lab/engine.js', 'text/javascript']],
  ['/lab/worker.js', ['public/lab/worker.js', 'text/javascript']],
  ['/lab/puzzles.js', ['public/lab/puzzles.js', 'text/javascript']],
  ['/lab/lab.css', ['public/lab/lab.css', 'text/css']],
  ['/chess.js', ['node_modules/chess.js/dist/esm/chess.js', 'text/javascript']],
]);

export function createApp(loadPuzzles = lichessClient()) {
  return createServer(async (req, res) => {
    const json = (status, body, retryAfter) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store',
        ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}) });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'GET') return json(405, { error: 'GET only.' });
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/puzzles') {
      try {
        const puzzles = await loadPuzzles(url.searchParams.get('theme') ?? 'middlegame',
          url.searchParams.get('difficulty') ?? 'harder');
        return json(200, { puzzles });
      } catch (error) {
        return json(error.status || 500, { error: error.status ? error.message : 'Puzzle service error.' }, error.retryAfter);
      }
    }
    if (!assets.has(url.pathname)) return json(404, { error: 'Not found.' });
    const [file, contentType] = assets.get(url.pathname);
    try {
      const body = await readFile(new URL(file, import.meta.url));
      res.writeHead(200, { 'Content-Type': contentType + '; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
      res.end(body);
    } catch {
      json(500, { error: 'Missing app files. Run npm ci.' });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, '127.0.0.1', () => console.log('E-Chess: http://localhost:' + port));
}
