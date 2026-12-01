// Audio previews in the panel.
// One plays at a time. Muted: the button stays focusable but disabled, with
// a note. A clip that cannot load takes its control away quietly: no broken
// player and no note about it (focus, if it was there, goes to Details).
// `onPreview(true/false)` lets the audio director pause and restore room
// sound and music.
import { el } from '../ui/dom.js';
import { COPY } from './copy.js';
import { safeHref } from './format.js';

export function createPreviews({ store, onPreview = () => {}, createAudio = (src) => new Audio(src) }) {
  const controls = new Set();
  let playing = null; // { audio, button }

  function stop() {
    if (!playing) return;
    const { audio, button } = playing;
    playing = null;
    audio.pause();
    button.textContent = COPY.previewPlay;
    onPreview(false);
  }

  function render(entry) {
    const muted = !store.soundOn;
    entry.button.setAttribute('aria-disabled', String(muted));
    entry.note.hidden = !muted;
  }

  function control(clip) {
    const wrap = el('div', { className: 'artifact-preview' });
    const src = safeHref(clip.url);
    if (!src) return wrap;
    const button = el('button', { type: 'button', className: 'paper-button', text: COPY.previewPlay });
    const note = el('p', { className: 'artifact-preview-note', text: COPY.previewMuted });
    const entry = { button, note };
    controls.add(entry);
    let audio = null;
    function fail() {
      if (playing?.button === button) stop();
      controls.delete(entry);
      const focused = globalThis.document?.activeElement === button;
      wrap.replaceChildren();
      if (focused) wrap.closest?.('.obj-hero')?.querySelector('.obj-flip')?.focus?.();
    }
    button.addEventListener('click', () => {
      if (!store.soundOn) return;
      if (playing?.button === button) return stop();
      stop();
      audio ??= createAudio(src);
      audio.addEventListener('error', fail, { once: true });
      audio.addEventListener('ended', () => playing?.button === button && stop(), { once: true });
      playing = { audio, button };
      button.textContent = COPY.previewStop;
      onPreview(true);
      audio.play()?.catch?.(fail);
    });
    wrap.append(button, el('span', { className: 'artifact-preview-rights', text: clip.rights }), note);
    render(entry);
    return wrap;
  }

  return {
    control,
    stop,
    // A new topic replaces every control.
    reset() {
      stop();
      controls.clear();
    },
    // Settings changed: muting stops a playing preview and disables buttons.
    sync() {
      if (!store.soundOn) stop();
      controls.forEach(render);
    },
  };
}
