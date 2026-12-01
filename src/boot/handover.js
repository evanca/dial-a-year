// Hands the player over from the 3D room to the 2D fallback after the room's
// WebGL context is lost for good (context-loss.js). The room
// cannot be torn out of a live page cleanly, so the page loads again with
// a note in sessionStorage; the boot gate takes the note and starts the
// fallback at once, where the player was:
// - a year on its way or on the board (from the call on): that year's board;
// - a shared link's invitation still open: the invitation again;
// - anywhere else: the typed-year panel.
// The address keeps `/?year=YYYY` for a year (share router).

export const HANDOVER_KEY = 'dialAYear.contextLost';

// Proposed copy (not yet in a copy table): announced once in the fallback.
export const LOST_LINE = 'The room went dark, so the game switched to its 2D version.';

// From the call on, the year is chosen: the fallback walks straight to its board.
const CHOSEN = new Set([
  'CALL_CONNECTING', 'CALLER_PROMPT', 'CHOSEN_CONFIRMED', 'TIME_TUNNEL', 'YEAR_BOARD_LOADING', 'YEAR_BOARD',
  'ARTIFACT_OPEN', 'SHARE_PROMPT', 'RECOVERABLE_ERROR',
]);

// Where the fallback should pick up from an experience state:
// { to: 'board' | 'invite' | 'panel', year }.
export function resumePlace(state) {
  const name = state.name === 'EXIT_PROMPT' ? state.returnTo : state.name;
  if (state.year !== null && CHOSEN.has(name)) return { to: 'board', year: state.year };
  if (state.year !== null && name === 'SHARED_ENTRY') return { to: 'invite', year: state.year };
  return { to: 'panel', year: null };
}

// Storage may be missing or refused (private modes; even reading
// `sessionStorage` can throw): the handover then still loads the page,
// which tries the room again.
export function sessionStore() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

export function saveHandover(storage, place) {
  try {
    storage?.setItem(HANDOVER_KEY, JSON.stringify(place));
    return true;
  } catch {
    return false;
  }
}

// The note, once: it is removed as it is read, so a later reload tries the
// room again. Null when there is none or it is not a place.
export function takeHandover(storage) {
  try {
    const raw = storage?.getItem(HANDOVER_KEY);
    if (raw === null || raw === undefined) return null;
    storage.removeItem(HANDOVER_KEY);
    const place = JSON.parse(raw);
    if (!['board', 'invite', 'panel'].includes(place?.to)) return null;
    return { to: place.to, year: Number.isInteger(place.year) ? place.year : null };
  } catch {
    return null;
  }
}
