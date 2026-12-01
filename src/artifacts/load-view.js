// What the panel body shows for one topic load.
// 'loading' goes up at once, before the panel's first paint, so the body is
// never empty; then 'loaded' or 'failed'. A load that is no longer current
// (a newer open, a close) changes nothing. Pure, so the order is unit-tested.
export function trackLoad(loader, { year, topic, signal }, { isCurrent, show }) {
  show('loading');
  return loader(year, topic, { signal })
    .then((data) => isCurrent() && show('loaded', data))
    .catch((err) => isCurrent() && err?.kind !== 'aborted' && show('failed', err?.kind));
}
