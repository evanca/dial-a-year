// TXT_AUDIO_BLOCK_01: "Tap to enable sound." under Mute when the
// browser keeps audio blocked after the player's gesture (iOS and Safari
// autoplay rules), so the player knows why it is silent.
// - Shown only with sound on (not Mute, not Muted intensity), once the
//   director exists (a gesture made it) and its context is still suspended
//   GRACE_MS later.
// - A tap on it resumes the context inside that tap; once audio runs it hides
//   and never shows again.
// - A utility button, so it is in the tab order; announced once through the
//   page's polite live region. textContent only.
import { el } from '../ui/dom.js';

export const AUDIO_BLOCK_TEXT = 'Tap to enable sound.';
// How long the browser gets to start audio after a gesture before we ask.
export const GRACE_MS = 600;

export function mountSoundPrompt({ director, settings, cluster, announce = () => {}, timers = globalThis }) {
  const button = el('button', { type: 'button', className: 'utility-button sound-prompt', id: 'sound-prompt', hidden: true, text: AUDIO_BLOCK_TEXT });
  cluster.append(button);
  let ran = false;
  let announced = false;
  let timer = null;

  function hide() {
    if (button.hidden) return;
    const focused = globalThis.document?.activeElement === button;
    button.hidden = true;
    // Focus never drops to <body>: it lands on Mute, where the prompt sat.
    if (focused) cluster.querySelector('#settings-mute')?.focus();
  }

  function sync() {
    if (director.state === 'running') ran = true;
    if (ran || !settings.soundOn || director.state !== 'suspended') return hide();
    button.hidden = false;
    if (announced) return;
    announced = true;
    announce(AUDIO_BLOCK_TEXT);
  }

  // A gesture just asked for sound: give the browser a moment to start it.
  function later() {
    timers.clearTimeout(timer);
    timer = timers.setTimeout(sync, GRACE_MS);
  }

  button.addEventListener('click', () => director.unlock().then(sync));
  const off = [
    director.onUnlock(later),
    director.onStateChange(sync),
    // Mute hides it at once; Unmute is a gesture, so it gets the same wait.
    settings.subscribe(() => (settings.soundOn ? later() : sync())),
  ];

  return {
    node: button,
    dispose() {
      timers.clearTimeout(timer);
      off.forEach((stop) => stop());
      button.remove();
    },
  };
}
