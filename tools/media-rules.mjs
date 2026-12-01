// Pure rules for tools/mirror-media.mjs: which
// images may be copied, from which URL, under which file name and credit.
// No I/O here, so every rule is unit-tested.
import { isLogoFile } from '../backend/sources/wiki/media.js';
import { DATA_HOSTS } from '../src/year-data/trusted-url.js';
import { CLEARED_LABELS, NOTICES, reviewOf } from './media-licences.mjs';

// Licences that allow copying with credit, ported ones too ("CC BY 2.5 ar",
// "CC BY-SA 3.0 igo"), plus the labels and reviewed files in
// media-licences.mjs. Anything else is never mirrored: an APOD picture
// with a third-party copyright and no licence stays text only.
const CLEARED = /^(?:public domain|pd|cc0(?: 1\.0)?|cc by(?:-sa)? \d\.\d(?: (?:[a-z]{2}|igo))?)$/i;

export const MAX_IMAGE_BYTES = 400 * 1024;
export const THUMB_WIDTH = 500; // a standard Wikimedia thumbnail step
// The next step down, for a 500 px thumbnail over the byte cap (a large
// PNG portrait): the picture still fits the board's prints and the panel.
export const SMALL_WIDTH = 330;
export const DOWNLOAD_TIMEOUT_MS = 30_000;

// The body's bytes, refused past `max`: a declared Content-Length over it is
// never read, and a stream stops (and is cancelled) the moment it passes.
export async function readCapped(response, max = MAX_IMAGE_BYTES) {
  const declared = Number(response.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > max) throw new Error(`${declared} bytes, over ${max}`);
  const chunks = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw new Error(`over ${max} bytes`);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

export function licenceOf(media) {
  return media?.source?.license ?? media?.rights?.split(' · ')[0] ?? null;
}

export function isCleared(media) {
  const label = licenceOf(media) ?? '';
  return CLEARED.test(label) || CLEARED_LABELS.test(label) || Boolean(reviewOf(media, label));
}

// The licence name the card shows: a reviewed file's own name, else the label.
export function shownLicence(media) {
  const label = licenceOf(media);
  return reviewOf(media, label ?? '')?.license ?? label;
}

// 'Public domain · Carl Van Vechten' → 'Photo: Carl Van Vechten · Public domain'.
// A reviewed file takes the attribution its licence asks for; a licence with
// a set statement (OGL v3.0) gets it before the licence name.
export function creditFor(media) {
  const [label, ...rest] = (media?.rights ?? licenceOf(media) ?? '').split(' · ');
  if (!label) return null;
  const review = reviewOf(media, licenceOf(media) ?? label);
  const licence = review?.license ?? label;
  const who = review ? (review.credit ? [review.credit] : []) : rest;
  const notice = Object.hasOwn(NOTICES, licence) ? [NOTICES[licence]] : [];
  return ['Photo:', [...who, ...notice, licence].join(' · ')].join(' ').slice(0, 200);
}

// Wikimedia serves resized copies: ask for 500 px wide instead of the full file.
// Other data hosts are used as given (query string dropped); a host the
// data build does not use (src/year-data/trusted-url.js) is never fetched.
export function downloadUrl(url, width = THUMB_WIDTH) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || !DATA_HOSTS.has(parsed.hostname)) return null;
  parsed.search = '';
  parsed.hash = '';
  if (!/(^|\.)wikimedia\.org$/.test(parsed.hostname)) return parsed.href;
  parsed.hostname = 'upload.wikimedia.org';
  const thumb = /^(\/wikipedia\/commons\/thumb\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+)\/\d+px-([^/]+)$/.exec(parsed.pathname);
  if (thumb) parsed.pathname = `${thumb[1]}/${width}px-${thumb[2]}`;
  else {
    const original = /^\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/.exec(parsed.pathname);
    if (original) {
      const name = original[2];
      const png = /\.svg$/i.test(name) ? '.png' : '';
      parsed.pathname = `/wikipedia/commons/thumb/${original[1]}/${name}/${width}px-${name}${png}`;
    }
  }
  return parsed.href;
}

// The original file, for when a thumbnail is refused (files narrower than 500 px).
export function originalUrl(url) {
  try {
    const parsed = new URL(url);
    parsed.search = '';
    const thumb = /^\/wikipedia\/commons\/thumb\/([0-9a-f]\/[0-9a-f]{2}\/[^/]+)\/[^/]+$/.exec(parsed.pathname);
    if (thumb && !/\.svg$/i.test(thumb[1])) {
      parsed.hostname = 'upload.wikimedia.org';
      parsed.pathname = `/wikipedia/commons/${thumb[1]}`;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

// What the bytes really are: JPEG, PNG or WebP only (never SVG or HTML).
export function sniff(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'webp';
  return null;
}

// One entry per artifact whose first image is cleared, is not a logo
// (backend/sources/wiki/media.js isLogoFile: a trademark, however it is
// licensed) and has a usable URL.
// `urls` is the order to try: the 500 px thumbnail, the 330 px one (for a
// thumbnail over the cap), then the original (for a file narrower than 500 px).
export function planFor(doc) {
  const plan = [];
  for (const artifact of doc.artifacts ?? []) {
    const media = artifact.media?.[0];
    if (!media || !isCleared(media) || isLogoFile(media.source?.title)) continue;
    const url = downloadUrl(media.url);
    if (!url) continue;
    plan.push({
      id: artifact.id,
      from: media.url,
      url,
      urls: [url, downloadUrl(media.url, SMALL_WIDTH), originalUrl(media.url)].filter((u, i, all) => u && all.indexOf(u) === i),
      credit: creditFor(media),
      license: shownLicence(media),
      page: media.source?.url ?? null,
    });
  }
  return plan;
}
