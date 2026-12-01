// Serves the built site (tools/build-site.mjs) on a free local port, with
// the headers from its _headers file (the deployed CSP included), so the
// browser tests run the page the way Cloudflare Pages serves it.
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { buildSite } from '../build-site.mjs';
import { sendThrottled } from './throttle.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

// The `/*` block of _headers: every header the site sends on every path.
function siteHeaders(dir) {
  const headers = {};
  let inAll = false;
  for (const line of readFileSync(join(dir, '_headers'), 'utf8').split('\n')) {
    if (!line.startsWith(' ')) inAll = line.trim() === '/*';
    else if (inAll) {
      const at = line.indexOf(':');
      headers[line.slice(0, at).trim()] = line.slice(at + 1).trim();
    }
  }
  return headers;
}

function fileFor(dir, pathname) {
  const path = normalize(join(dir, decodeURIComponent(pathname)));
  if (!path.startsWith(dir)) return null;
  try {
    const stat = statSync(path);
    if (stat.isDirectory()) return fileFor(dir, join(pathname, 'index.html'));
    return path;
  } catch {
    return null;
  }
}

export async function serveSite() {
  const dir = await buildSite(mkdtempSync(join(tmpdir(), 'dial-browser-site-')));
  const headers = siteHeaders(dir);
  let throttle = null; // { match, latency, bytesPerSecond }, see setThrottle
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = fileFor(dir, pathname);
    if (!file) {
      res.writeHead(404, { ...headers, 'Content-Type': 'text/plain' }).end('not found');
      return;
    }
    const type = TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { ...headers, 'Content-Type': type, 'Cache-Control': 'no-store' });
    if (throttle && throttle.match.test(pathname)) sendThrottled(req, res, readFileSync(file), throttle);
    else res.end(readFileSync(file));
  });
  // Port 0: the OS picks a free port.
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin,
    // Slows the paths `match` (a RegExp) matches, or none with null.
    setThrottle(value) {
      throttle = value;
    },
    async close() {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
