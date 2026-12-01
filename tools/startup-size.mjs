// What a cold load of the built root page fetches as code and styles before
// the title card: the page, its stylesheets, its scripts and the
// modules it preloads. Fonts and images are not counted: bundling does not
// change them. Bytes are as sent with Brotli, as Cloudflare Pages serves
// text. Usage: node tools/startup-size.mjs [dist]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const at = (ref) => new URL(ref, 'https://site.invalid/').pathname;

export function startupFiles(out) {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/<(?:link|script)\b[^>]*\b(?:src|href)="(\.[^"]+)"/g)].map((m) => at(m[1]));
  return ['/index.html', ...new Set(refs)];
}

export function startupSize(out) {
  const files = startupFiles(out);
  const bytes = files.reduce((sum, f) => sum + brotliCompressSync(readFileSync(join(out, f))).length, 0);
  return { requests: files.length, bytes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { requests, bytes } = startupSize(resolve(process.argv[2] ?? 'dist'));
  console.log(`${requests} requests, ${Math.round(bytes / 1024)} KB (Brotli)`);
}
