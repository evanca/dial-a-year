// A fake clock for the boot and fallback tests: set/clear like the
// modules' `timers`, and `advance(ms)` runs whatever falls due, in order.
export function fakeTimers() {
  let time = 0;
  let pending = [];
  let nextId = 1;
  return {
    set(fn, ms) {
      pending.push({ id: nextId, at: time + ms, fn });
      return nextId++;
    },
    clear(id) {
      pending = pending.filter((t) => t.id !== id);
    },
    advance(ms) {
      const end = time + ms;
      for (;;) {
        const due = pending.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        pending = pending.filter((t) => t !== due);
        time = due.at;
        due.fn();
      }
      time = end;
    },
    get count() {
      return pending.length;
    },
  };
}
