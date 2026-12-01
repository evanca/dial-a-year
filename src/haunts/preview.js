import { effectById } from './effects/index.js';
import { hauntSettings } from './envelope.js';

// The review hook: `?haunt=<id>` opens the room with that effect held
// at a moment, for screenshots, like __previewReaction. `&hauntAt=<ms>` picks
// the moment; without it, the effect's peak. Normal play never reads these.
//
// Returns { id, at } or null for a page without (or with an unknown) haunt.
export function parseHauntParam(search) {
  const params = new URLSearchParams(search);
  const id = params.get('haunt');
  if (!id || !effectById(id)) return null;
  const raw = params.get('hauntAt');
  const at = raw === null ? null : Number(raw);
  return { id, at: Number.isFinite(at) && at >= 0 ? at : null };
}

// The frame an effect shows `ms` into it under these settings, or null when
// the settings skip it. `ms` null means its peak. Silent: no cues.
export function previewFrame(id, ms, settings) {
  const effect = effectById(id);
  const plan = effect?.plan(hauntSettings(settings));
  if (!plan) return null;
  const t = Math.min(plan.duration, Math.max(0, ms ?? plan.peak));
  return { id, t, plan, level: 1, pose: effect.pose(t, plan, 1), done: false };
}
