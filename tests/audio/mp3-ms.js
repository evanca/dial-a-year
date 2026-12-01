// Length in ms of an MP3 file, by counting its frames (no decoder needed).
import { readFileSync } from 'node:fs';

const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const KBPS_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const KBPS_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];

export function mp3Ms(path) {
  const b = readFileSync(path);
  let i = b.slice(0, 3).toString() === 'ID3' ? 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) : 0;
  let samples = 0;
  let rate = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) { i += 1; continue; }
    const version = (b[i + 1] >> 3) & 3;
    const kbps = (version === 3 ? KBPS_V1 : KBPS_V2)[b[i + 2] >> 4];
    const sr = RATES[version]?.[(b[i + 2] >> 2) & 3];
    if (!kbps || !sr) { i += 1; continue; }
    rate = sr;
    const size = Math.floor(((version === 3 ? 144 : 72) * kbps * 1000) / sr) + ((b[i + 2] >> 1) & 1);
    samples += version === 3 ? 1152 : 576;
    i += size;
  }
  return Math.round((samples / rate) * 1000);
}
