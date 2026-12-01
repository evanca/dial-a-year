// Which voice lines the player has heard this session, so a later
// call does not replay the first one word for word. The first time a pool
// plays, it plays whole, as written (or its first `first` lines); after
// that, only `later` of its lines,
// the least recently heard first (never heard beats heard, ties keep pool
// order). A pool of one with `later: 0` plays once a session. Captions ride
// on the same cues, so text and voice stay together.
// Kept in sessionStorage, like the call count (src/call/asked.js), so a
// reload is the same session; in memory where storage is blocked.
export const HEARD_KEY = 'dial-a-year.lines-heard';

function sessionStore() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null; // reading the property itself can throw (SecurityError)
  }
}

// { id: order } from storage; anything malformed counts as nothing heard.
function read(storage) {
  try {
    const value = JSON.parse(storage?.getItem(HEARD_KEY) ?? '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([, n]) => Number.isInteger(n) && n > 0));
  } catch {
    return {};
  }
}

export function createLineMemory({ storage = sessionStore() } = {}) {
  let heard = read(storage);

  return {
    // The ids of `pool` to play now, in play order; each is marked heard.
    pick(pool, { first = pool.length, later = 1 } = {}) {
      // Another page of the same session may have heard lines meanwhile.
      heard = { ...heard, ...read(storage) };
      const fresh = !pool.some((id) => heard[id]);
      // Never heard sorts first; ties keep pool order, so a fresh pool
      // plays in the order written.
      const chosen = pool
        .map((id, i) => ({ id, i, n: heard[id] ?? 0 }))
        .sort((a, b) => a.n - b.n || a.i - b.i)
        .slice(0, fresh ? first : later)
        .map(({ id }) => id);
      let last = Math.max(0, ...Object.values(heard));
      for (const id of chosen) heard[id] = ++last;
      try {
        storage?.setItem(HEARD_KEY, JSON.stringify(heard));
      } catch {
        // Not saved: the memory still holds for this page.
      }
      return chosen;
    },
    // The id of `pool` heard most recently, or null: S04 repeats the take
    // S03 just showed, so the line on screen and the voice stay one line.
    latest(pool) {
      heard = { ...heard, ...read(storage) };
      const best = pool.filter((id) => heard[id]).sort((a, b) => heard[b] - heard[a]);
      return best[0] ?? null;
    },
  };
}
