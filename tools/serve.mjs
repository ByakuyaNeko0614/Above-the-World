// 零依賴靜態伺服器：提供專案根目錄，供開發與煙霧測試使用。
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(join(dirname(fileURLToPath(import.meta.url)), '..'));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const portArg = process.argv.indexOf('--port');
const parsedPort = portArg >= 0 ? Number(process.argv[portArg + 1]) : 5173;
if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
  console.error('無效的通訊埠：', process.argv[portArg + 1]);
  process.exit(1);
}
const port = parsedPort;

const server = createServer(async (req, res) => {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const url = new URL(req.url, 'http://localhost');
    let path;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400, headers);
      res.end('Bad request');
      return;
    }
    if (path === '/src/wiki.html') path = '/wiki.html';
    if (path === '/src/block-editor.html') path = '/src/blockEditor.html';
    if (path.split('/').some((seg) => seg.startsWith('.'))) {
      res.writeHead(403, headers);
      res.end('Forbidden');
      return;
    }
    let file = resolve(join(ROOT, path));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) {
      res.writeHead(403, headers);
      res.end('Forbidden');
      return;
    }
    let info = await stat(file);
    if (info.isDirectory()) {
      file = join(file, 'index.html');
      info = await stat(file);
    }
    if (!info.isFile()) throw Object.assign(new Error('not a file'), { code: 'ENOENT' });
    const data = await readFile(file);
    res.writeHead(200, { ...headers, 'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500, headers);
    res.end(e.code === 'ENOENT' ? 'Not found' : 'Server error');
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Above the World 開發伺服器：http://127.0.0.1:${port}/（打包版） | http://127.0.0.1:${port}/src/index.html（開發版）`));
