import { mountArtifactPanel } from '../artifacts/panel.js';
import { mountBoard } from '../board/board.js';
import { birthdayFor, giftFromSearch } from '../share/birthday.js';
import { mountSharePrompt } from '../share/dialogs.js';
import { canonicalLink } from '../share/link.js';

// The states the board belongs to. In any other it has no place on screen.
const WITH_BOARD = new Set(['YEAR_BOARD_LOADING', 'YEAR_BOARD', 'ARTIFACT_OPEN', 'SHARE_PROMPT', 'EXIT_PROMPT', 'RECOVERABLE_ERROR']);

// The year corkboard (S07) on the machine's YEAR_BOARD_LOADING, for the game
// (after the tunnel) and for the board review (?board=YYYY). The board
// mounts into whatever black is on screen and lamps up from it;
// pins open the artifact panel, the envelope opens the invitation.
// On a birthday link for its year (&bday=1, still in the URL: the router
// keeps it with its year) it wears the birthday card.
// `sound` (src/audio/cue-sound.js) sounds the panel and the pins; `onExit`
// opens the S09 exit dialog. The board is on window.__board.
// The board leaves with its year: once the machine is in a state without
// it (Leave the Room back to S01, Back from an error to the phone), it
// unmounts at once, so it never covers what comes next. Dial Another Year
// keeps it a moment: its papers turn to dust (S09 calls dissolve()), and
// the dust unmounts it. `mount` and `mountPanel` are for tests.
export function setupYearBoard({
  experience, data, media, settings, preference, sound, onExit = () => {},
  mount = mountBoard, mountPanel = mountArtifactPanel,
}) {
  const panel = mountPanel({ store: settings, loader: data.loader, media, preference, sound });
  const send = (event) => experience.send(event);
  let board = null;

  function onShare(year, envelope) {
    if (!send({ type: 'SHARE' })) return;
    mountSharePrompt({
      year,
      preference,
      link: canonicalLink(location.href, year),
      onClose: () => {
        send({ type: 'CLOSE' });
        envelope.focus();
      },
    });
  }

  experience.on('YEAR_BOARD_LOADING', {
    enter(state) {
      // RETRY from RECOVERABLE_ERROR keeps the board that is up.
      if (board?.year === state.year && board.root.isConnected) return;
      board?.dispose();
      const { year } = state;
      const gift = giftFromSearch(globalThis.location?.search ?? '', globalThis.location?.hash ?? '');
      const mounted = mount({
        year, data, media, panel, send, preference, sound, birthday: birthdayFor(year),
        birthDate: gift?.year === year ? gift.birthDate : null,
        onShare: (env) => onShare(year, env), onExit: () => onExit(),
      });
      board = Object.assign(mounted, { year });
      if (globalThis.window) window.__board = board;
    },
  });
  experience.subscribe((next, previous, event) => {
    if (!board || WITH_BOARD.has(next.name) || event?.type === 'REDIAL') return;
    board.dispose();
    board = null;
  });
  return {
    // The live board, or null once it has turned to dust or left.
    board: () => (board?.root.isConnected ? board : null),
  };
}
