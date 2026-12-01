// The year's data starts loading while the call connects (spec S06
// preload), so the tunnel and the board find it on the
// way. One request run per call: data.select keeps a year already loading,
// so nothing later in the call fetches it twice. If the call ends before
// the tunnel (the caller hangs up on a wrong number, or the player leaves),
// the run is cancelled, with the pin pictures' preload (pin-pictures.js);
// what had already arrived stays in the cache.
const IN_CALL = new Set(['CALL_CONNECTING', 'CALLER_PROMPT', 'CHOSEN_CONFIRMED']);

export function preloadYearOnCall({ experience, data, pictures }) {
  return experience.subscribe((next, previous) => {
    if (next.name === previous.name) return;
    if (next.name === 'CALL_CONNECTING' && next.year !== null) (data.select(next.year), pictures?.start(next.year));
    else if (IN_CALL.has(previous.name) && !IN_CALL.has(next.name) && next.name !== 'TIME_TUNNEL') (data.cancel(previous.year), pictures?.cancel(previous.year));
  });
}
