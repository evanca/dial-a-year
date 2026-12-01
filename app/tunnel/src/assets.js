// Everything the app tunnel draws before its first frame: fonts, the
// S05 plate, the year's data and its flyable thumbnails. The year and its
// media manifest come through the game's own validated path (the year-data
// layer and the media index: deadlines, byte cap, schema checks, trusted
// hosts), read by the same prepare.js the game uses. Every wait has a
// deadline and nothing here rejects: a missing piece becomes an abstract
// fragment.
import { createMediaIndex, imagesFrom } from '../../../src/artifacts/media.js';
import { createTransport } from '../../../src/year-data/transport.js';
import { createYearData } from '../../../src/year-data/year-data.js';
import { prepareTunnel } from '../../../src/tunnel/prepare.js';
import { loadFonts } from '../../../src/tunnel/fonts.js';
import { loadImage } from '../../../src/tunnel/images.js';

export const ROOT = '../../';

export async function loadAssets(year, { deadline = 1500 } = {}) {
  const fonts = loadFonts({ deadline: deadline * 2 });
  const data = createYearData({ transport: createTransport() });
  const media = createMediaIndex({ imagesFor: imagesFrom(data) });
  const [plate, prepared] = await Promise.all([
    loadImage('plate-s05.jpg', { deadline: 4000 }),
    prepareTunnel({ year, data, media, loadImage, base: `${ROOT}media/`, deadline }),
  ]);
  await fonts;
  return { plate, specs: prepared.specs, images: prepared.images };
}
