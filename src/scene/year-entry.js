import { createMediaIndex, imagesFrom } from '../artifacts/media.js';
import { createCueSound } from '../audio/cue-sound.js';
import { createMusicBed } from '../audio/music-bed.js';
import { followBoardMusic } from '../board/music.js';
import { createTransport } from '../year-data/transport.js';
import { createYearData } from '../year-data/year-data.js';
import { setupYearBoard } from './board-entry.js';
import { setupTunnel } from './tunnel-entry.js';

const AUDIO_ROOT = '../../public/assets/audio/';
// The states in which the tunnel or the board covers the room.
const COVERED = new Set(['TIME_TUNNEL', 'YEAR_BOARD_LOADING', 'YEAR_BOARD', 'ARTIFACT_OPEN', 'SHARE_PROMPT', 'RECOVERABLE_ERROR']);

export const coversRoom = (state) => COVERED.has(state.name) || (state.name === 'EXIT_PROMPT' && COVERED.has(state.returnTo));

// The chosen year in the game: S06 (tunnel-entry.js), then S07
// (board-entry.js), on one shared year-data layer and media index, with the
// board's music bed and the panel's paper sounds. `onCover(true)` fires as
// the tunnel goes up over the room and `onCover(false)` once the player is
// back at the phone, so the page can stop drawing the room while it is
// hidden. `onExit` opens the S09 exit dialog from the board.
export function setupYear({ experience, settings, preference, params, capturePlate, onCover = () => {}, onExit = () => {} }) {
  const data = createYearData({ transport: createTransport() });
  const media = createMediaIndex({ imagesFor: imagesFrom(data) });
  // The board's bed; S09 also ducks it under its lines.
  const music = createMusicBed({ settings, root: AUDIO_ROOT });
  followBoardMusic({ experience, music });
  const sound = createCueSound({ settings, root: AUDIO_ROOT });
  const tunnel = setupTunnel({ experience, data, media, settings, preference, params, capturePlate });
  const { board } = setupYearBoard({ experience, data, media, settings, preference, sound, onExit });

  let covered = false;
  experience.subscribe((state) => {
    if (coversRoom(state) === covered) return;
    covered = !covered;
    onCover(covered);
  });
  window.__yearData = data;
  return { board, tunnel, data, music };
}
