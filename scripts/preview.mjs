import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
const root = resolve('dist/rally-room/browser');
const prefix = '/rally-room/';
const types = {'.css':'text/css', '.js':'application/javascript', '.html':'text/html; charset=utf-8', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json', '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2'};
createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/' || pathname === '/rally-room') return res.writeHead(302,{location:prefix}).end();
  try {
    const file = resolve(root, decodeURIComponent(pathname.slice(prefix.length)) || 'index.html');
    if (!pathname.startsWith(prefix) || !file.startsWith(root + sep)) throw new Error();
    const data = await readFile(file);
    res.writeHead(200, {'Content-Type':types[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-cache'});
    res.end(data);
  } catch { res.writeHead(404).end(); }
}).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173/rally-room/'));
