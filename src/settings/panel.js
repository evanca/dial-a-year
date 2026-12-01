// The utility cluster (Mute, Captions, Reduce Motion, Settings) and the
// settings dialog (with the Credits section, credits.js), in the same
// top-right place in every scene. Built with DOM calls
// and textContent only. The dialog is a native modal <dialog>: focus moves
// in and is trapped, Escape closes it, and focus returns to the Settings button.
import { el } from '../ui/dom.js';
import { creditsSection } from './credits.js';

export const CONTENT_NOTE = 'A spooky interactive experience with eerie voices, thunder, and motion. Sound and motion can be reduced at any time.';
export const PRIVACY_NOTE = 'These choices are saved in this browser only. More under Privacy in Credits.';

const INTENSITY = [
  ['standard', 'Standard', 'Full effects, kept at a safe volume.'],
  ['gentle', 'Gentle', 'Fewer thunder cues, no camera shake, quieter stingers.'],
  ['muted', 'Muted', 'No voices or sound effects. Captions and prompts stay.'],
];
const MOTION = [
  ['system', 'Follow my device'],
  ['reduce', 'Reduce motion'],
  ['full', 'Full motion'],
];

function radioGroup(name, legend, options, extra = []) {
  const inputs = options.map(([value, label, hint]) => {
    const input = el('input', { type: 'radio', name, value, id: `settings-${name}-${value}` });
    const row = el('label', { className: 'settings-option', for: input.id }, input, el('span', { text: label }));
    if (hint) row.append(el('small', { text: hint }));
    return { input, row };
  });
  const fieldset = el('fieldset', { className: 'settings-group' }, el('legend', { text: legend }), ...inputs.map((i) => i.row), ...extra);
  return { fieldset, inputs: inputs.map((i) => i.input) };
}

export function mountSettings({ store, parent = document.body }) {
  const mute = el('button', { type: 'button', className: 'utility-button', id: 'settings-mute' });
  const captions = el('button', { type: 'button', className: 'utility-button', id: 'settings-captions' });
  const motion = el('button', { type: 'button', className: 'utility-button', id: 'settings-motion' });
  const open = el('button', { type: 'button', className: 'utility-button', id: 'settings-open', 'aria-haspopup': 'dialog', text: 'Settings' });
  const cluster = el('nav', { className: 'utility-cluster', 'aria-label': 'Sound, captions and motion' }, mute, captions, motion, open);

  const muteBox = el('input', { type: 'checkbox', id: 'settings-mute-box' });
  const captionBox = el('input', { type: 'checkbox', id: 'settings-captions-box' });
  const sound = radioGroup('intensity', 'Sound and intensity', INTENSITY, [
    el('label', { className: 'settings-option', for: muteBox.id }, muteBox, el('span', { text: 'Mute all sound' })),
    el('p', { className: 'settings-note', text: CONTENT_NOTE }),
  ]);
  const motionGroup = radioGroup('motion', 'Motion', MOTION);
  const captionGroup = el('fieldset', { className: 'settings-group' }, el('legend', { text: 'Captions' }),
    el('label', { className: 'settings-option', for: captionBox.id }, captionBox, el('span', { text: 'Show captions for spoken lines' })));
  const close = el('button', { type: 'button', className: 'chip', text: 'Close' });
  const dialog = el('dialog', { className: 'settings-dialog', 'aria-labelledby': 'settings-title' },
    el('h2', { id: 'settings-title', text: 'Settings' }),
    sound.fieldset, motionGroup.fieldset, captionGroup,
    el('p', { className: 'settings-privacy', text: PRIVACY_NOTE }),
    creditsSection(),
    close);
  parent.append(cluster, dialog);

  const motionValue = (v) => (v === null ? 'system' : v ? 'reduce' : 'full');
  function render(values = store.values) {
    mute.textContent = values.muted ? 'Unmute' : 'Mute';
    captions.textContent = values.captions ? 'Captions On' : 'Captions Off';
    captions.setAttribute('aria-pressed', String(values.captions));
    motion.textContent = store.motion.reduced ? 'Enable Motion' : 'Reduce Motion';
    muteBox.checked = values.muted;
    captionBox.checked = values.captions;
    sound.inputs.forEach((i) => (i.checked = i.value === values.intensity));
    motionGroup.inputs.forEach((i) => (i.checked = i.value === motionValue(values.reducedMotion)));
  }

  mute.addEventListener('click', () => store.set({ muted: !store.values.muted }));
  captions.addEventListener('click', () => store.set({ captions: !store.values.captions }));
  motion.addEventListener('click', () => store.set({ reducedMotion: !store.motion.reduced }));
  open.addEventListener('click', () => dialog.showModal());
  close.addEventListener('click', () => dialog.close());
  // Keys pressed inside the dialog never reach the scene (no dialling behind it).
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('close', () => open.focus());
  muteBox.addEventListener('change', () => store.set({ muted: muteBox.checked }));
  captionBox.addEventListener('change', () => store.set({ captions: captionBox.checked }));
  sound.inputs.forEach((i) => i.addEventListener('change', () => store.set({ intensity: i.value })));
  motionGroup.inputs.forEach((i) => i.addEventListener('change', () => {
    store.set({ reducedMotion: i.value === 'system' ? null : i.value === 'reduce' });
  }));

  const unsubscribe = [store.subscribe(render), store.motion.subscribe(() => render())];
  render();

  return {
    cluster,
    dialog,
    open: () => dialog.showModal(),
    dispose() {
      unsubscribe.forEach((off) => off());
      cluster.remove();
      dialog.remove();
    },
  };
}
