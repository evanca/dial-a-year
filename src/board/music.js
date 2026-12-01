// The corkboard's music bed (`music/year_board_ambient`): it
// starts with the board, lowers while an artifact is open (reading or
// playing its media), and glides out when the player leaves the board.
// `music` is a bed from src/audio/music-bed.js.
export const BOARD_MUSIC = 'music/year_board_ambient';
export const BOARD_STATES = Object.freeze(['YEAR_BOARD_LOADING', 'YEAR_BOARD', 'ARTIFACT_OPEN', 'SHARE_PROMPT', 'EXIT_PROMPT']);

export function followBoardMusic({ experience, music }) {
  return experience.subscribe((next, previous) => {
    if (next.name === previous.name) return;
    if (!BOARD_STATES.includes(next.name)) {
      if (BOARD_STATES.includes(previous.name)) music.stop();
      return;
    }
    music.play(BOARD_MUSIC);
    music.duck(next.name === 'ARTIFACT_OPEN');
  });
}
