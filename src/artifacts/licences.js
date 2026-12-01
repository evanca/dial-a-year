// Official deed URLs for the licence names the media manifests carry
// (media/{year}/manifest.json, `license`). CC BY and CC BY-SA images must
// show a licence link beside the credit, and so must the government
// and attribution-only licences of tools/media-licences.mjs (their terms page,
// or the Commons licence template that quotes them where the provider has no
// stable page). Only the names in this table
// and the ported variants of CC BY and CC BY-SA ("CC BY 2.5 ar", "CC BY-SA
// 3.0 igo": a version that had ports and a two-letter jurisdiction or igo)
// get a link; any other name shows as plain text, so a manifest can never
// put an arbitrary URL on the page.
const CC = 'https://creativecommons.org/licenses/';
const COMMONS = 'https://commons.wikimedia.org/wiki/Template:';

export const LICENCE_URLS = Object.freeze({
  'CC BY-SA 1.0': `${CC}by-sa/1.0/`,
  'CC BY-SA 2.0': `${CC}by-sa/2.0/`,
  'CC BY-SA 2.5': `${CC}by-sa/2.5/`,
  'CC BY-SA 3.0': `${CC}by-sa/3.0/`,
  'CC BY-SA 4.0': `${CC}by-sa/4.0/`,
  'CC BY 1.0': `${CC}by/1.0/`,
  'CC BY 2.0': `${CC}by/2.0/`,
  'CC BY 2.5': `${CC}by/2.5/`,
  'CC BY 3.0': `${CC}by/3.0/`,
  'CC BY 4.0': `${CC}by/4.0/`,
  CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC SA 1.0': `${CC}sa/1.0/`,
  'Public Domain Mark 1.0': 'https://creativecommons.org/publicdomain/mark/1.0/',
  'OGL v1.0': 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/1/',
  'OGL 3': 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
  'OGL-om 1.0': 'https://www.oman.om/en/home-footer-level/faq/open-government-licence-oman',
  'KOGL Type 1': 'https://www.kogl.or.kr/info/licenseType1.do',
  'GODL-India': `${COMMONS}GODL-India`,
  'No known copyright restrictions': 'https://www.flickr.com/commons/usage/',
  'AIP free use': `${COMMONS}AIP`,
  'Attribution only': `${COMMONS}Attribution_only_license`,
  'Quirinale.it terms': `${COMMONS}Presidenza_della_Repubblica`,
  'La Moncloa legal notice': `${COMMONS}Attribution-La_Moncloa`,
  'Communism in Romania terms': `${COMMONS}ComInRo`,
  GWOIA: `${COMMONS}GWOIA`,
});

// CC ported its 1.0–3.0 licences to jurisdictions (2.1 only for a few); 4.0
// has no ports. The path is built only from these matched parts.
const PORTED = /^CC (BY|BY-SA) (1\.0|2\.0|2\.1|2\.5|3\.0) ([a-z]{2}|igo)$/;

export function licenceUrl(name) {
  if (Object.hasOwn(LICENCE_URLS, name ?? '')) return LICENCE_URLS[name];
  const port = PORTED.exec(name ?? '');
  return port ? `${CC}${port[1].toLowerCase()}/${port[2]}/${port[3]}/` : null;
}
