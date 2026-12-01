import { createCueSound } from '../audio/cue-sound.js';
import { createMusicBed } from '../audio/music-bed.js';
import { followBoardMusic } from '../board/music.js';
import { createMediaIndex, imagesFrom } from '../artifacts/media.js';
import { createTransport } from '../year-data/transport.js';
import { createYearData } from '../year-data/year-data.js';
import { setupYearBoard } from './board-entry.js';
import { setupBoardExit } from './board-review-exit.js';

const AUDIO_ROOT = '../../public/assets/audio/';

// The year corkboard (S07) and its S09 exit with no 3D room behind them:
// the board review (?board=YYYY, board-review.js) and the 2D fallback
// (fallback-entry.js). The board mounts on the machine's YEAR_BOARD_LOADING
// as in the game (board-entry.js), with its music bed and the panel's paper
// sounds; Hang up and Escape open the real exit dialog.
export function setupBoardOnly({ experience, settings, preference, transport = createTransport() }) {
  const data = createYearData({ transport });
  const media = createMediaIndex({ imagesFor: imagesFrom(data) });
  const sound = createCueSound({ settings, root: AUDIO_ROOT });
  const music = createMusicBed({ settings, root: AUDIO_ROOT });
  followBoardMusic({ experience, music });
  let exit = null;
  const { board } = setupYearBoard({ experience, data, media, settings, preference, sound, onExit: () => exit.open() });
  exit = setupBoardExit({ experience, settings, preference, board, music });
  return { data, board, exit };
}
