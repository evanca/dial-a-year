// Which Wikimedia licence labels and files may be mirrored beyond public
// domain, CC0, CC BY and CC BY-SA, each checked
// against its source on 2026-11-06.
// Unclear means not mirrored: a label or file not listed here stays text only.

// Labels that name one licence text which allows public reuse worldwide with
// the credit the card shows (author, licence name, licence link, file page).
// "OGL 3" also needs the licence's default attribution statement (NOTICES).
export const CLEARED_LABELS = /^(?:GODL-India|OGL v1\.0|OGL 3|OGL-om 1\.0|KOGL Type 1|CC SA 1\.0)$/;

// The OGL v3.0 statement for a provider that has not set its own.
export const NOTICES = Object.freeze({
  'OGL 3': 'Contains public sector information licensed under the Open Government Licence v3.0',
});

// Generic labels ("Attribution", "No restrictions", "PD-US"...) stand for
// many different Commons templates, so they are cleared file by file. Each
// entry was read on its file page: `label` is the data's licence label the
// review saw (a changed label drops the file until it is reviewed again),
// `license` the name the card shows (linked in src/artifacts/licences.js),
// and `credit` the attribution that licence asks for, in place of the data's.
const AIP = { label: 'Attribution', license: 'AIP free use' };
const FLICKR = { label: 'No restrictions', license: 'No known copyright restrictions' };
export const REVIEWED_FILES = Object.freeze({
  'File:Fred_Hoyle_1967.jpg': { ...AIP, credit: 'AIP Emilio Segrè Visual Archives, Clayton Collection' },
  'File:Subrahmanyan_Chandrasekhar.jpg': { ...AIP, credit: 'AIP Emilio Segrè Visual Archives, Gift of Kameshwar Wali' },
  'File:Simon_van_der_Meer.jpg': { ...AIP, credit: 'AIP Emilio Segrè Visual Archives, Segrè Collection' },
  'File:Princess_Margaret_1950_(F1257_s1057_it4930).jpg': {
    label: 'Attribution', license: 'Attribution only', credit: 'City of Toronto Archives, Fonds 1257, Series 1057, Item 4930',
  },
  'File:Cossiga_Francesco.jpg': { label: 'Attribution', license: 'Quirinale.it terms', credit: 'Quirinale.it' },
  'File:Presidente_Napolitano.jpg': { label: 'Attribution', license: 'Quirinale.it terms', credit: 'Quirinale.it' },
  'File:(Olof_Palme)_Felipe_González_ofrece_una_rueda_de_prensa_junto_al_primer_ministro_de_Suecia._Pool_Moncloa._28_de_septiembre_de_1984_(cropped).jpeg': {
    label: 'Attribution', license: 'La Moncloa legal notice', credit: 'Ministry of the Presidency. Government of Spain, 28 September 1984',
  },
  'File:Revolutia_Bucuresti_1989_000.JPG': {
    label: 'Attribution', license: 'Communism in Romania terms', credit: 'The National History Museum of Romania (from the project Communism in Romania)',
  },
  'File:蔣中正總統玉照.png': {
    label: 'Attribution', license: 'GWOIA', credit: 'Office of the President, Republic of China (Taiwan)',
  },
  'File:Bronislawmalinowski.jpg': { ...FLICKR, credit: 'LSE Library' },
  'File:Portrett_av_Kong_Haakon_VII_-_King_Haakon_VII,_1946_(6817780248)_(cropped).jpg': { ...FLICKR, credit: 'National Library of Norway' },
  'File:Carl_David_Anderson.jpg': { ...FLICKR, credit: 'Smithsonian Institution' },
  'File:Margaret_Mead_(1901-1978).jpg': { ...FLICKR, credit: 'Smithsonian Institution' },
  'File:ALDOUS_LEONARD_HUXLEY_1894_-_1963_NOVELISTA_ENSAYISTA_Y_POETA_INGLES_(13451350533).jpg': { ...FLICKR, credit: 'Sinaloa Fotografías Históricas' },
  'File:James_D_Watson.jpg': {
    label: 'Copyrighted free use', license: 'Copyrighted free use', credit: 'Cold Spring Harbor Laboratory, via NHGRI',
  },
  'File:Twin_Falls_saucer_hoax.png': { label: 'PD-US', license: 'Public domain (US work)', credit: null },
  'File:Kenneth_Arnold,_Emil_J_Smith,_and_Ralph_Stephens.png': {
    label: 'PD-US', license: 'Public domain (US work)', credit: 'Acme Newspictures',
  },
  'File:ETH-BIB-Jung,_Carl_Gustav_(1875-1961)-Portrait-Portr_14163_(cropped).tif': {
    label: 'PDM-owner', license: 'Public Domain Mark 1.0', credit: 'ETH-Bibliothek Zürich',
  },
  'File:Flag_of_India.svg': { label: 'PD-India', license: 'Public domain', credit: null },
});

// The review for this image, or null: the file is listed and its label is
// still the one that was reviewed.
export function reviewOf(media, label) {
  const entry = Object.hasOwn(REVIEWED_FILES, media?.source?.title ?? '') ? REVIEWED_FILES[media.source.title] : null;
  return entry && entry.label === label ? entry : null;
}
