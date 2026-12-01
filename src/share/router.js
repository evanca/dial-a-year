// Keeps the address bar and browser history in step with the experience.
// The experience never touches the URL; this does, and only:
// - a bad ?year= is dropped at load (the machine already starts at ENTRY);
// - reaching the board adds one history entry for /?year=YYYY;
// - browser Back sends one BACK event, so it closes an artifact or opens the
//   exit prompt, and never walks back through camera beats;
// - leaving the year (Explore the Room First, Redial, Leave) drops ?year=.
// History state holds the year and a marker, nothing else.
import { accepts } from '../experience/machine.js';
import { canonicalLink, urlWithYear, yearFromSearch } from './link.js';

const BOARD = new Set(['YEAR_BOARD', 'ARTIFACT_OPEN', 'SHARE_PROMPT']);
// States where a ?year= already in the URL still means the current year.
const KEEP_YEAR = new Set([...BOARD, 'EXIT_PROMPT', 'SHARED_ENTRY', 'TIME_TUNNEL', 'YEAR_BOARD_LOADING', 'RECOVERABLE_ERROR']);
const MARK = 'board';

export function createShareRouter({ experience, history = globalThis.history, location = globalThis.location, window = globalThis }) {
  const hadYearParam = new URLSearchParams(location.search).has('year');
  const badLink = hadYearParam && yearFromSearch(location.search) === null;
  if (badLink) history.replaceState(null, '', urlWithYear(location.href, null));

  const onBoardEntry = (year) => history.state?.dialAYear === MARK && history.state.year === year;

  function sync(state) {
    if (BOARD.has(state.name)) {
      if (!onBoardEntry(state.year)) history.pushState({ dialAYear: MARK, year: state.year }, '', urlWithYear(location.href, state.year));
    } else if (!KEEP_YEAR.has(state.name) && new URLSearchParams(location.search).has('year')) {
      history.replaceState(null, '', urlWithYear(location.href, null));
    }
  }

  // Forward onto a board entry needs no event: the board is still there,
  // behind the exit prompt. Any other pop is one Back.
  function onPop(event) {
    if (event.state?.dialAYear === MARK) return;
    const state = experience.state;
    if (accepts(state, 'BACK')) experience.send({ type: 'BACK' });
    // Closing an artifact lands on the board, which needs its entry again.
    if (BOARD.has(experience.state.name)) sync(experience.state);
  }

  const unsubscribe = experience.subscribe((next) => sync(next));
  window.addEventListener('popstate', onPop);

  return {
    badLink,
    // The link to share for the current year, or null off the board.
    get link() {
      const { year } = experience.state;
      return year === null ? null : canonicalLink(location.href, year);
    },
    dispose() {
      unsubscribe();
      window.removeEventListener('popstate', onPop);
    },
  };
}
