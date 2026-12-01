// The three S08 objects: the invitation in
// its envelope, the postcard pair, the intercept card. DOM calls only; the
// year and the link go in as text or as a field value, never as markup, and
// the art is static SVG files (`art` is their folder). Each builder returns
// the object's nodes and the controls the dialog wires up.
import { el } from '../ui/dom.js';
import { COPY, DECOR } from './copy.js';

const hidden = { 'aria-hidden': 'true' };
const img = (art, file, className, width, height) => el('img', { className, src: `${art}${file}`, alt: '', width, height });
const year = (value, className = 'sd-year') => el('span', { className, text: String(value) });

// "Someone has opened a door to {year} for you.", or on a birthday link
// the birthday line over the door and the year.
function inviteHeading(id, y, art, birthday) {
  const door = img(art, 'door.svg', 'sd-door sd-loops', 300, 210);
  if (birthday) {
    return el('h2', { id: `${id}-title`, className: 'sd-birthday' },
      el('span', { className: 'sd-hand', text: COPY.inviteBirthday(birthday.name) }), door, ' ', year(y));
  }
  return el('h2', { id: `${id}-title` },
    el('span', { className: 'sd-hand', text: COPY.inviteLead }), door, ' ', year(y), ' ',
    el('span', { className: 'sd-hand', text: COPY.inviteTail }));
}

// `birthday` is { name } on a birthday link (src/share/birthday.js), else null.
export function invitation({ id, year: y, art, birthday = null }) {
  const enter = el('button', { type: 'button', className: 'sd-seal sd-moves' },
    el('span', { className: 'sd-seal-word', text: COPY.enterWord }), ' ', year(y, 'sd-seal-year'));
  const explore = el('button', { type: 'button', className: 'sd-pencil', text: COPY.explore });
  const card = el('article', { className: 'sd-invitation sd-moves' },
    inviteHeading(id, y, art, birthday),
    ...(birthday?.message ? [el('p', { className: 'sd-bday-msg', text: birthday.message })] : []),
    el('p', { id: `${id}-desc`, className: 'sd-ask', text: COPY.inviteAsk }),
    el('div', { className: 'sd-entry-actions' }, enter, explore),
    el('span', { className: 'sd-smudge sd-smudge--a', ...hidden }),
    el('span', { className: 'sd-smudge sd-smudge--b', ...hidden }));
  const envelope = el('div', { className: 'sd-envelope sd-moves', ...hidden });
  return { object: [envelope, card], enter, explore };
}

// `extra` sits between the message and the link: the birthday controls.
export function postcard({ id, year: y, link, art, canShare, extra = null }) {
  const field = el('input', { type: 'text', readOnly: true, value: link, className: 'sd-link', 'aria-label': COPY.linkLabel });
  const copy = el('button', { type: 'button', className: 'sd-stamp-btn sd-stamp-btn--primary', text: COPY.copyLink });
  const share = canShare ? el('button', { type: 'button', className: 'sd-stamp-btn', text: COPY.shareNative }) : null;
  const close = el('button', { type: 'button', className: 'sd-pencil', text: COPY.close });
  const statusText = el('span', { className: 'sd-status-text' });
  const status = el('p', { className: 'sd-status', role: 'status' }, statusText);
  const picture = el('figure', { className: 'sd-picture sd-moves', ...hidden },
    img(art, 'haunted.svg', '', 360, 240),
    el('span', { className: 'sd-greet' }, DECOR.greetings, ' ', el('b', { text: String(y) })),
    el('p', { className: 'sd-caption', text: DECOR.wish }));
  const card = el('article', { className: 'sd-postcard sd-moves' },
    el('div', { className: 'sd-postcard-msg' },
      el('h2', { id: `${id}-title` }, COPY.shareLead, ' ', year(y)),
      el('p', { id: `${id}-desc`, className: 'sd-hand', text: COPY.shareBody })),
    el('div', { className: 'sd-postcard-post', ...hidden },
      el('span', { className: 'sd-post-stamp' }, img(art, 'stamp.svg', '', 80, 96)),
      img(art, 'postmark.svg', 'sd-postmark', 200, 90)),
    ...[extra, field].filter(Boolean),
    el('div', { className: 'sd-invite-actions' }, ...[copy, share, close].filter(Boolean)),
    status);
  return { object: [picture, card], field, copy, share, close, statusText };
}

export function interceptCard({ id, art }) {
  const enter = el('button', { type: 'button', className: 'sd-ink-btn', text: COPY.enterRoom });
  const [first, last] = COPY.range;
  const card = el('article', { className: 'sd-index-card sd-moves' },
    el('span', { className: 'sd-pin', ...hidden }),
    el('p', { className: 'sd-notice', ...hidden }, el('span', { text: DECOR.intercept })),
    el('div', { className: 'sd-scope', ...hidden }, img(art, 'tones.svg', 'sd-loops', 300, 70)),
    el('h2', { id: `${id}-title`, text: COPY.badLink }),
    el('p', { id: `${id}-desc`, className: 'sd-help' }, COPY.badLinkLead, ' ',
      el('span', { className: 'sd-keep' }, year(first, 'sd-yr'), ' and ', year(last, 'sd-yr'), '.')),
    el('div', { className: 'sd-bad-actions' }, enter),
    el('span', { className: 'sd-nis sd-moves', text: DECOR.notInService, ...hidden }));
  const cord = el('img', { className: 'sd-cord sd-moves', src: `${art}cord.svg`, alt: '', width: 330, height: 140, ...hidden });
  return { object: [card, cord], enter };
}
