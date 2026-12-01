// A clock the test moves: frames, the 250 ms interval and timeouts all run
// on it, so a whole tunnel plays in a few milliseconds.
export function fakeClock() {
  let now = 0;
  let frames = [];
  const timers = [];
  let id = 0;
  const add = (fn, at, every = 0) => (timers.push({ id: ++id, fn, at, every }), id);
  const drop = (n) => {
    const i = timers.findIndex((t) => t.id === n);
    if (i >= 0) timers.splice(i, 1);
  };
  return {
    loop: { now: () => now, add: (fn) => frames.push(fn), dispose: () => (frames = []) },
    timers: {
      setTimeout: (fn, ms) => add(fn, now + ms),
      clearTimeout: drop,
      setInterval: (fn, ms) => add(fn, now + ms, ms),
      clearInterval: drop,
    },
    advance(ms, step = 16) {
      const end = now + ms;
      while (now < end) {
        now = Math.min(end, now + step);
        for (const t of [...timers].filter((x) => x.at <= now)) {
          if (t.every) t.at += t.every;
          else drop(t.id);
          t.fn();
        }
        frames = frames.filter((fn) => fn(now));
      }
    },
  };
}
