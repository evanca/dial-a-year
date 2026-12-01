// The artifact panel (ArtifactOverlay). A native modal <dialog> over the room:
// a pinned paper label, one hero object and a pinned collage. Focus goes to
// the label, Escape and Close close it, and focus returns to whatever opened
// it. One topic at a time; a newer open cancels the older load. Opened from
// a board pin (`from`), the pin's paper morphs into the
// hero and back (flight.js) instead of the fade.
import { el } from '../ui/dom.js';
import { COPY, PINS } from './copy.js';
import { headingFor, isSample } from './format.js';
import { trackLoad } from './load-view.js';
import { createMediaIndex } from './media.js';
import { referenceNote } from './reference.js';
import { flyIn } from './flight.js';
import { EASE, layoutFor, timingFor } from './panel-motion.js';
import { createPlayerBar } from './listen.js';
import { createPreviews } from './preview.js';
import { renderLoading, renderTopic } from './stage.js';

// A topic that fails in the panel is tried again this many more times, the
// n-th after n × waitMs, before the panel closes without a word.
export const QUIET = { tries: 2, waitMs: 1500 };

// `sound.play(id)` sounds the paper: lift on open, close, a page flip on
// Details (cue IDs in src/audio/cues.js; optional).
export function mountArtifactPanel({ store, loader, media = createMediaIndex(), preference, parent = document.body, onPreview, sound = null }) {
  const heading = el('h2', { id: 'artifact-title', className: 'artifact-heading', tabIndex: -1 });
  const stamp = el('p', { className: 'artifact-stamp', text: COPY.sample, hidden: true });
  const teaser = el('p', { id: 'artifact-teaser', className: 'visually-hidden' });
  const mute = el('button', { type: 'button', className: 'artifact-button' });
  const close = el('button', { type: 'button', className: 'artifact-button', title: COPY.closeHint, text: COPY.close });
  const header = el('header', { className: 'artifact-header' },
    el('div', { className: 'artifact-label' }, heading, stamp), teaser,
    el('div', { className: 'artifact-actions' }, mute, close));
  const status = el('p', { className: 'visually-hidden', role: 'status' });
  const stage = el('div', { className: 'artifact-stage' });
  // Explains "2026*" on price cards; shown only for a partial reference.
  const footnote = el('p', { className: 'artifact-footnote', hidden: true });
  const lamp = el('div', { className: 'artifact-lamp', 'aria-hidden': 'true' });
  // One sound at a time: a clip preview silences the bar (its song goes back
  // to cued), and the bar playing stops a preview.
  const previews = createPreviews({ store, onPreview: (on) => { if (on) listens.pause(); onPreview?.(on); } });
  const listens = createPlayerBar({ onListen: (on) => { if (on) previews.stop(); onPreview?.(on); } });
  // The bar floats over the panel's foot; a wheel over its wood scrolls the
  // collage (on a phone the whole panel scrolls and takes it by itself).
  listens.element.addEventListener('wheel', (e) => {
    if (dialog.dataset.layout !== 'phone') stage.querySelector('.collage')?.scrollBy?.({ top: e.deltaY });
  }, { passive: true });
  const dialog = el('dialog', { className: 'artifact-panel', 'aria-labelledby': heading.id, 'aria-describedby': teaser.id },
    lamp, header, stage, footnote, listens.element, status);
  parent.append(dialog);

  let fade = null; // the running open/close Animation
  let current = null; // { year, topic, opener, controller }
  let closing = false;

  const reduced = () => preference?.reduced ?? false;

  // The fade runs on the compositor (Web Animations), not the scene's frame
  // loop, so the room behind draws nothing while the panel opens or closes.
  // A new fade starts from the current opacity, so open-close-open never jumps.
  function animate(target, { duration, ease }, done) {
    const from = getComputedStyle(dialog).opacity;
    fade?.cancel();
    fade = dialog.animate([{ opacity: from }, { opacity: String(target) }], { duration, easing: EASE[ease], fill: 'forwards' });
    if (done) fade.onfinish = done;
  }

  function syncMute(values = store.values) {
    mute.textContent = values.muted ? COPY.unmute : COPY.mute;
  }

  function showFootnote(note = null) {
    footnote.textContent = note?.footnote ?? '';
    footnote.hidden = !note;
  }

  const views = {
    loading: (entry) => {
      stamp.hidden = true;
      showFootnote();
      renderLoading(stage, entry);
      status.textContent = COPY.loading(entry.year);
    },
    loaded: (entry, { data, items }) => {
      stamp.hidden = !data.artifacts.some(isSample);
      showFootnote(entry.topic === 'prices' ? referenceNote(data.reference) : null);
      renderTopic(stage, { ...entry, data, items, preview: previews.control, listen: listens, reduced: reduced() });
      status.textContent = '';
    },
    // No failed view: the placeholders stay while the
    // load is retried quietly; if it still fails, or the player is offline,
    // the panel closes and the paper goes back to the board.
    failed: (entry, kind) => {
      entry.tries = (entry.tries ?? 0) + 1;
      if (kind === 'offline' || entry.tries > QUIET.tries) return hide();
      globalThis.setTimeout(() => current === entry && !closing && load(entry, { quiet: true }), QUIET.waitMs * entry.tries);
    },
  };

  // Topic file and image manifest together; images never fail the panel.
  const loadBoth = (year, topic, options) => Promise.all([loader(year, topic, options), media(year, options)])
    .then(([data, items]) => ({ data, items }));

  // `quiet`: a background retry, so the placeholders already up stay.
  function load(entry, { quiet = false } = {}) {
    entry.controller?.abort();
    entry.controller = new AbortController();
    previews.reset();
    listens.stop();
    trackLoad(loadBoth, { year: entry.year, topic: entry.topic, signal: entry.controller.signal }, {
      isCurrent: () => current === entry,
      show: (view, value) => (quiet && view === 'loading') || views[view](entry, value),
    });
  }

  // `from`: the board paper to fly in from. `onClose(landed)` runs as the
  // panel closes; `landed` resolves once the paper is back on its pin.
  function open({ year, topic, opener = document.activeElement, from = null, onClose = null }) {
    if (!PINS[topic]) throw new Error(`artifact panel: unknown topic ${topic}`);
    if (current) current.controller?.abort();
    current?.flight?.cancel();
    previews.stop();
    listens.stop();
    current = { year, topic, opener, onClose, flight: null };
    closing = false;
    heading.textContent = headingFor(topic, year).replace(' · ', ' ');
    teaser.textContent = PINS[topic].sub;
    dialog.dataset.topic = topic;
    dialog.dataset.layout = layoutFor(globalThis.innerWidth, globalThis.innerHeight);
    dialog.dataset.motion = reduced() ? 'reduced' : 'full';
    const wasOpen = dialog.open;
    // The placeholders go in before the panel shows, so it is never empty.
    load(current);
    if (!wasOpen) {
      sound?.play('sfx/paper_card_lift');
      fade?.cancel();
      dialog.style.opacity = '0';
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    if (from && !wasOpen && !reduced()) {
      fade?.cancel();
      dialog.style.opacity = '1';
      // The stage is not faded: the hero is the morph's, and the collage
      // pin-drops on its own.
      current.flight = flyIn({ dialog, from, parts: [lamp, header, footnote] });
    } else animate(1, timingFor(reduced()).open);
    heading.focus();
  }

  function hide() {
    if (!current || closing) return;
    closing = true;
    sound?.play('sfx/paper_card_close');
    // The hero is read as it shows: stopping the player hides its bar, and
    // the hero is laid out again without it.
    const home = current.flight?.back();
    previews.stop();
    listens.stop();
    current.controller?.abort();
    if (home) {
      // The hero and the paper fly home over the board; focus is on the pin
      // at once. The pin is read after focus and the board's scroll are
      // back, so the paper lands on it as it is then.
      const { opener, onClose } = current;
      current = null;
      closing = false;
      fade?.cancel();
      dialog.close();
      opener?.focus?.();
      let landed;
      onClose?.(new Promise((resolve) => (landed = resolve)));
      home().then(landed);
      return;
    }
    animate(0, timingFor(reduced()).close, () => {
      if (!closing) return; // reopened during the fade
      const { opener, onClose } = current;
      current = null;
      closing = false;
      dialog.close();
      opener?.focus?.();
      onClose?.(Promise.resolve());
    });
  }

  close.addEventListener('click', hide);
  stage.addEventListener('click', (e) => e.target?.closest?.('.obj-flip') && sound?.play('sfx/paper_page_flip'));
  mute.addEventListener('click', () => store.set({ muted: !store.values.muted }));
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    hide();
  });
  // Keys pressed inside the panel never reach the scene.
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  const onResize = () => dialog.open && (dialog.dataset.layout = layoutFor(globalThis.innerWidth, globalThis.innerHeight));
  globalThis.addEventListener('resize', onResize);
  const unsubscribe = store.subscribe((values) => {
    syncMute(values);
    previews.sync();
  });
  syncMute();

  return {
    dialog,
    open,
    close: hide,
    get isOpen() {
      return dialog.open && !closing;
    },
    dispose() {
      unsubscribe();
      previews.stop();
      listens.stop();
      globalThis.removeEventListener('resize', onResize);
      dialog.remove();
    },
  };
}
