// The page's last-resort error hook. An uncaught error or an
// unhandled promise rejection is logged. The 2D fallback opens only for an
// `error` event that comes from this site's own code (a same-origin
// `filename`) and carries a real Error, while the gate is still `loading`.
// Everything else only logs: a later gate mode (bootRoom and main() already
// send a failed build to the fallback), an unhandled rejection (a blocked
// audio play() is one), and a cross-origin "Script error." from an extension
// or a third-party script, which carries no Error. None of those may turn a
// normal visit into the 2D room.
// Privacy: nothing leaves the browser. There is no beacon, no third-party
// service and no stack or URL in the line (CSP `connect-src 'self'` would
// refuse one anyway). The last few entries are on `window.__errors` so the
// owner or a bug report can read them from the console.
// shortcut: no remote reporting, add one only with a privacy decision first.

export const KEEP = 10;
const MESSAGE_MAX = 200;

function describe(value) {
  const text = value instanceof Error ? `${value.name}: ${value.message}` : String(value);
  return text.slice(0, MESSAGE_MAX);
}

export function installErrorHook({
  target = globalThis, gate, log = console.error, origin = target.location?.origin,
} = {}) {
  const seen = [];
  target.__errors = seen;

  function record(kind, value) {
    const entry = { kind, message: describe(value), mode: gate.mode };
    seen.push(entry);
    if (seen.length > KEEP) seen.shift();
    log(`Uncaught ${kind} (${entry.mode}): ${entry.message}`);
  }

  const ours = (event) => Boolean(origin) && typeof event.filename === 'string' && event.filename.startsWith(`${origin}/`);

  const onError = (event) => {
    record('error', event.error ?? event.message);
    if (gate.mode === 'loading' && event.error instanceof Error && ours(event)) gate.fallback('error');
  };
  const onRejection = (event) => record('rejection', event.reason);
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}
