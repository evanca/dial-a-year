// How many times the Operator has asked the question this session:
// any call after the first gets OP_REPEAT_01, even after a reload.
// The count is kept in sessionStorage. Where that is blocked (private mode,
// a sandboxed frame, a full quota) it lives in memory for this page.
export const ASKED_KEY = 'dial-a-year.call-asked';

function sessionStore() {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null; // reading the property itself can throw (SecurityError)
  }
}

export function createAskedCount({ storage = sessionStore() } = {}) {
  function stored() {
    try {
      const n = Number.parseInt(storage?.getItem(ASKED_KEY) ?? '', 10);
      return Number.isInteger(n) && n > 0 ? n : 0;
    } catch {
      return 0;
    }
  }
  let count = stored();

  return {
    // One more question asked; returns how many so far, this one included.
    next() {
      count = Math.max(count, stored()) + 1;
      try {
        storage?.setItem(ASKED_KEY, String(count));
      } catch {
        // Not saved: the count still holds in memory for this page.
      }
      return count;
    },
  };
}
