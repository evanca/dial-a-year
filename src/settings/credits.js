// Renders the Credits section of the Settings dialog from
// credits-text.js. DOM calls and textContent only. A link is drawn
// only when its target is allowed: https on CREDIT_HOSTS, or a root path on
// this site (a licence file it serves). Anything else stays plain text.
import { el } from '../ui/dom.js';
import { CREDITS } from './credits-text.js';

export const CREDIT_HOSTS = new Set([
  'elevenlabs.io',
  'kenney.nl',
  'freesound.org',
  'commons.wikimedia.org',
  'www.wikipedia.org',
  'www.wikidata.org',
  'musicbrainz.org',
  'www.bls.gov',
  'github.com',
  'creativecommons.org',
  'www.themoviedb.org',
]);

// Site files the section may link: served licence texts.
export const LOCAL_LINK = /^\/(?:vendor\/three\/LICENSE|public\/assets\/fonts\/[a-z-]+\/(?:OFL|LICENSE)\.txt)$/;

export function allowedHref(href) {
  if (typeof href !== 'string') return null;
  if (LOCAL_LINK.test(href)) return href;
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && !url.username && !url.password && CREDIT_HOSTS.has(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

function link({ label, href }) {
  const safe = allowedHref(href);
  if (!safe) return el('span', { text: label });
  return el('a', { href: safe, target: '_blank', rel: 'noopener noreferrer', className: 'settings-credit-link' },
    label, el('span', { 'aria-hidden': 'true', text: ' ↗' }), el('span', { className: 'visually-hidden', text: ' (opens in a new tab)' }));
}

function item({ text, links = [], logo }) {
  const row = el('li', {});
  if (logo) row.append(el('img', { className: 'settings-credit-logo', src: logo.src, alt: logo.alt, width: 120, height: 16 }));
  row.append(el('span', { text }));
  for (const l of links) row.append(' ', link(l));
  return row;
}

export function creditsSection(credits = CREDITS) {
  return el('section', { className: 'settings-credits-section', id: 'settings-credits', 'aria-labelledby': 'settings-credits-title' },
    el('h3', { id: 'settings-credits-title', text: 'Credits' }),
    ...credits.flatMap(({ heading, items }) => [
      el('h4', { text: heading }),
      el('ul', { className: 'settings-credit-list' }, ...items.map(item)),
    ]));
}
