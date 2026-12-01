import { previewFrame } from '../../haunts/preview.js';

// The haunts' review hook (only with ?haunt=<id>, which also keeps the
// scheduler off): window.__previewHaunt(id, ms) holds one effect `ms` in
// (its peak when ms is omitted), silently; __playHaunt(id) plays one live;
// __resetHaunts().

export function setupReview({ review, scheduler, bindings, settings, preference, context, run, restAll, show, loop }) {
  const settingsNow = () => ({ intensity: settings.values.intensity, reduced: preference.reduced });
  window.__previewHaunt = (id, ms = null) => {
    restAll();
    const frame = previewFrame(id, ms, settingsNow());
    if (!frame) return null;
    bindings.get(id).apply(frame.pose);
    loop.request();
    return { id, t: frame.t, pose: frame.pose };
  };
  window.__playHaunt = (id) => {
    restAll();
    if (!scheduler.force(id, context())) return false;
    const frame = scheduler.update(context());
    if (frame) show(frame);
    run();
    return true;
  };
  window.__resetHaunts = restAll;
  window.__previewHaunt(review.id, review.at);
  return { signal: () => false, scheduler };
}
