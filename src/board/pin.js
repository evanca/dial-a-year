// One pin: a slot that holds its tack in the cork and an
// <article> whose only control is the <button> in its title tag. The face
// is plain paragraphs, so its text is selectable and read in order. A state
// change replaces the face in place; the slot, tack and title never move.
// The board only draws pins whose topic has data (presence.js).
import { PINS } from '../artifacts/copy.js';
import { keepLostImagesDesigned } from '../artifacts/no-photo.js';
import { mount } from '../artifacts/tree.js';
import { el } from '../ui/dom.js';
import { faceFor, opens } from './faces.js';

const FOCUSABLE = 'button, a[href]';

export function createPin({ topic, slot, tack, tape }, { year, skin = () => 'instant', onOpen }) {
  const title = PINS[topic].title.replace('{year}', String(year));
  const li = el('li', { className: `slot slot--${slot}` });
  li.dataset.topic = topic;
  const article = el('article', { className: 'card' });
  const tag = el('h2', { className: tape ? `tag tag--${tape}` : 'tag' });
  const button = el('button', { type: 'button', className: 'open', text: title, 'aria-haspopup': 'dialog' });
  button.addEventListener('click', () => onOpen(pin));
  li.append(el('span', { className: tack ? `tack tack--${tack}` : 'tack', 'aria-hidden': 'true' }), article);
  article.append(tag);

  let face = null;
  let shown = null; // { t, file, skin } last drawn

  // Draws `t` (state.topics[topic]); `file` is { data, items } once loaded.
  // Returns 'first', 'develop' (loading → ready face) or 'swap'.
  function update(t, file = null) {
    if (shown && shown.t === t && shown.file === file && shown.skin === skin()) return null;
    const before = shown;
    const hadFocus = article.contains(globalThis.document?.activeElement) && document.activeElement !== button;
    const next = mount(faceFor(topic, skin(), t, { year, file }));
    keepLostImagesDesigned(next); // a failed image becomes the no-photo print
    const paper = next.classList.contains('paper') ? next : next.querySelector('.paper');
    paper.id = `face-${topic}`;
    face ? face.replaceWith(next) : article.append(next);
    face = next;

    tag.replaceChildren(opens(t) ? button : title);
    button.setAttribute('aria-describedby', paper.id);
    article.classList.toggle('is-loading', paper.querySelector('.teaser') !== null);
    li.dataset.state = t.state;

    if (hadFocus) (opens(t) ? button : face.querySelector(FOCUSABLE) ?? button)?.focus?.();
    const wasLoading = before?.t.state === 'loading' || (before?.t.state === 'ready' && !before.file);
    shown = { t, file, skin: skin() };
    if (!before) return 'first';
    return wasLoading && t.state === 'ready' && file ? 'develop' : 'swap';
  }

  const pin = {
    topic, title, li, article, button, update,
    get face() {
      return face;
    },
    get opens() {
      return Boolean(shown) && opens(shown.t);
    },
  };
  return pin;
}
