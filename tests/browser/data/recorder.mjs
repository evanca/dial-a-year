// The in-page recorder for the data checks, installed before any page
// script runs (Page.addScriptToEvaluateOnNewDocument). When the page puts
// the year-data layer on window.__yearData, it wraps `select` and
// subscribes, so window.__dataLog holds every select and every state the
// board was handed, with performance.now() times and user-timing marks
// (data:select:YYYY, data:settled:YYYY, data:pins) for the trace check.
// With `pins`, a frame loop also records when each pin's face first shows
// its result (ready, missing or failed) and when the board turns
// interactive (the machine in YEAR_BOARD with its pins up).
export const RECORDER = (pins) => `(() => {
  const log = window.__dataLog = { selects: [], states: [], pins: {}, interactiveAt: null };
  let layer;
  Object.defineProperty(window, '__yearData', {
    configurable: true,
    get: () => layer,
    set(value) {
      layer = value;
      if (!value) return;
      const select = value.select;
      value.select = (year) => {
        if (value.year !== Number(year)) {
          log.selects.push({ year: Number(year), at: performance.now() });
          performance.mark('data:select:' + year);
        }
        return select(year);
      };
      value.subscribe((s) => {
        const prev = log.states.at(-1);
        log.states.push({ at: performance.now(), year: s.year, status: s.status, indexed: s.indexed,
          topics: Object.fromEntries(Object.entries(s.topics).map(([k, t]) => [k, t.state])) });
        if (s.status !== 'loading' && !(prev && prev.year === s.year && prev.status !== 'loading')) {
          performance.mark('data:settled:' + s.year);
        }
      });
    },
  });
  if (!${Boolean(pins)}) return;
  const watch = () => {
    const slots = document.querySelectorAll('li.slot[data-topic]');
    for (const li of slots) {
      const topic = li.dataset.topic;
      if (log.pins[topic] || li.dataset.state === 'loading' || li.querySelector('.is-loading')) continue;
      log.pins[topic] = { at: performance.now(), state: li.dataset.state };
      if (Object.keys(log.pins).length === slots.length) performance.mark('data:pins');
    }
    const machine = window.__experience ?? window.__call?.experience;
    if (log.interactiveAt === null && machine?.state.name === 'YEAR_BOARD' && slots.length) {
      log.interactiveAt = performance.now();
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
})()`;
