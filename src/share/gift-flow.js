// The gift dialog: a Sender types a birth date, optionally a name and a
// message, may preview the invitation, and copies a gift link. The third kind
// of S08 shell (shell.js): modal, Escape closes, keys never reach the room.
// Nothing the Sender types is written to storage, history or the network; it
// lives in these variables and the fields that mirror it.
import { el } from '../ui/dom.js';
import { cleanName, giftLink } from './birthday.js';
import { COPY } from './copy.js';
import { giftFormControls } from './gift-form.js';
import { giftPreview } from './gift-preview.js';
import { copyText } from './link.js';
import { messageById } from './messages.js';
import { onEscape, openShell, stampIn } from './shell.js';

const ART = new URL('../../app/main/share/', import.meta.url).href;

export function mountGiftFlow({ href, preference, onClose = () => {}, parent = document.body, navigator = globalThis.navigator, art = ART }) {
  const id = 'gift-flow';
  const canShare = typeof navigator?.share === 'function';
  const form = giftFormControls({ id, onChange: (values) => update(values) });
  const field = el('input', { type: 'text', readOnly: true, value: '', className: 'sd-link', 'aria-label': COPY.linkLabel, disabled: true });
  const copy = el('button', { type: 'button', className: 'sd-stamp-btn sd-stamp-btn--primary', text: COPY.copyLink, disabled: true });
  const share = canShare ? el('button', { type: 'button', className: 'sd-stamp-btn', text: COPY.shareNative, disabled: true }) : null;
  const toggle = el('button', { type: 'button', className: 'sd-pencil', text: COPY.previewOpen, disabled: true });
  const close = el('button', { type: 'button', className: 'sd-pencil', text: COPY.close });
  const statusText = el('span', { className: 'sd-status-text' });
  const status = el('p', { className: 'sd-status', role: 'status' }, statusText);
  const previewBox = el('div', { className: 'sd-gift-preview', hidden: true });
  const card = el('article', { className: 'sd-gift-card sd-moves' },
    el('h2', { id: `${id}-title`, text: COPY.giftTitle }),
    form.node,
    field,
    el('div', { className: 'sd-invite-actions' }, ...[copy, share, toggle, close].filter(Boolean)),
    status,
    previewBox);
  const { node, reduced, finish } = openShell({ id, kind: 'gift', object: [card], parent, preference });
  node.setAttribute('aria-describedby', `${id}-privacy`);

  let values = { birthDate: null, name: '', messageId: null };
  let link = null; // null while the date is wrong: the link is withheld
  let open = false;

  function render() {
    previewBox.textContent = '';
    if (!open || !link) return;
    const { node: view } = giftPreview({
      id: `${id}-preview`, year: Number(values.birthDate.slice(0, 4)),
      name: cleanName(values.name), message: messageById(values.messageId), art,
    });
    previewBox.append(view);
  }
  function setOpen(next) {
    open = next;
    toggle.textContent = open ? COPY.previewClose : COPY.previewOpen;
    previewBox.hidden = !open;
    render();
  }
  function update(next) {
    values = next;
    link = next.birthDate ? giftLink(href, next.birthDate, next.name, next.messageId) : null;
    field.value = link ?? '';
    for (const b of [field, copy, share, toggle]) if (b) b.disabled = !link;
    statusText.textContent = '';
    if (!link && open) setOpen(false);
    else render();
  }

  share?.addEventListener('click', () => navigator.share({ url: link }).catch(() => {}));
  copy.addEventListener('click', async () => {
    if (!link) return;
    const { ok } = await copyText(link, { field, clipboard: navigator?.clipboard });
    statusText.textContent = ok ? COPY.copied : COPY.copyFailed;
    stampIn(statusText, reduced);
    if (!ok) field.select();
  });
  toggle.addEventListener('click', () => {
    setOpen(!open);
    toggle.focus();
  });
  const leave = finish(onClose);
  close.addEventListener('click', leave);
  onEscape(node, leave);
  form.date.focus();
  return node;
}
