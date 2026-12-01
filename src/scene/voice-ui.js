import { el } from '../ui/dom.js';

// The caption line and the hidden polite live region for spoken lines.
// Text only, via textContent. The caption is
// not live: the live region announces each line once. It wears the exit
// scene's caption style (exit/exit.css), which takes the Operator line's
// place while it shows, so a line is never on screen twice.
export function createCaptionView(parent = document.body) {
  const node = el('p', { className: 'ex-caption', hidden: true });
  parent.append(node);
  return {
    node,
    show(text) {
      node.textContent = text;
      node.hidden = false;
    },
    hide() {
      node.hidden = true;
      node.textContent = '';
    },
  };
}

export function createAnnouncer(parent = document.body) {
  const node = el('p', { className: 'visually-hidden', 'aria-live': 'polite' });
  parent.append(node);
  return (text) => {
    node.textContent = text;
  };
}
