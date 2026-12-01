// Review knobs for the board's data states (board-review.js): wraps the data
// transport so topics can be held back (?boardDelay=ms) or failed at
// runtime (?boardFail=events,prices:offline; `index` fails the whole year).
// The real data layer does everything else, so the board sees exactly the
// events it will see in the game.
export function parseFails(text) {
  const fails = new Map();
  for (const part of String(text ?? '').split(',')) {
    const [topic, kind = 'failed'] = part.trim().split(':');
    if (topic) fails.set(topic, kind);
  }
  return fails;
}

export function reviewTransport(inner, { delay = 0, fail = '' } = {}) {
  const fails = parseFails(fail);
  return {
    run(year, options) {
      const emit = (event) => {
        if (event.type === 'index' && fails.has('index')) {
          return options.emit({ type: 'index-failed', kind: fails.get('index'), message: 'review' });
        }
        if (event.type === 'topic' && fails.has(event.topic)) {
          return options.emit({ type: 'topic-failed', topic: event.topic, kind: fails.get(event.topic), message: 'review' });
        }
        if (event.type === 'topic' && delay) return setTimeout(() => options.signal?.aborted || options.emit(event), delay);
        return options.emit(event);
      };
      return inner.run(year, { ...options, emit });
    },
    dispose: () => inner.dispose(),
  };
}
