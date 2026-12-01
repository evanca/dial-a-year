// A card picture from a Wikipedia page image, only when the file is freely
// licensed; the rights line names the licence and the author.
import { clip } from '../quality.js';

// A logo or wordmark is a trademark even when Commons marks the file public
// domain as mere text (the Eurovision 1985 and Futurama logos),
// so it is never a card picture; the card shows another page's photo or
// none. Read from the file name ("Futurama_1999_logo.svg").
export const isLogoFile = (name) => /(?:^|[\s_\-.(),:])(?:logos?|wordmarks?|logotype)(?=$|[\s_\-.(),:])/i
  .test(String(name ?? '').replace(/^File:/i, ''));

export function mediaFor(info, images) {
  const rights = info?.image && images.get(info.image);
  if (!rights || !info.thumb || isLogoFile(info.image)) return undefined;
  return [{
    url: info.thumb,
    alt: clip(info.title, 400),
    rights: clip(rights.artist ? `${rights.license} · ${rights.artist}` : rights.license, 400),
    source: { title: clip(`File:${info.image}`, 400), url: rights.page, publisher: 'Wikimedia', license: clip(rights.license, 400) },
  }];
}
