// The Credits section of Settings: required lines render, no
// placeholder ships, and every link is https on the allowlist or a licence
// file the site serves.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { allowedHref, creditsSection, CREDIT_HOSTS } from '../../src/settings/credits.js';
import { CREDITS, TMDB_LOGO, TMDB_NOTICE } from '../../src/settings/credits-text.js';
import { createFakeDocument, find, walk } from '../share/fake-dom.js';

beforeEach(() => (globalThis.document = createFakeDocument()));
afterEach(() => delete globalThis.document);

const repoFile = (path) => fileURLToPath(new URL(`../..${path}`, import.meta.url));
const links = (root) => [...walk(root)].filter((n) => n.tagName === 'A');

test('the required lines render: elevenlabs.io, the TMDB notice and logo, three.js MIT', () => {
  const section = creditsSection();
  const text = section.textContent;
  assert.match(text, /elevenlabs\.io/);
  assert.ok(text.includes(TMDB_NOTICE));
  assert.equal(TMDB_NOTICE, 'This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.');
  const logo = find(section, (n) => n.tagName === 'IMG');
  assert.equal(logo.src, TMDB_LOGO.src);
  assert.ok(logo.alt.includes('TMDB'));
  assert.ok(existsSync(repoFile(TMDB_LOGO.src)), 'the logo ships');
  const mit = links(section).find((a) => a.textContent.startsWith('MIT License'));
  assert.equal(mit.href, '/vendor/three/LICENSE');
  assert.match(text, /three\.js, © 2010–2024 three\.js authors\./);
});

test('every font the game bundles is credited with its licence text', () => {
  const text = creditsSection().textContent;
  for (const family of ['IM Fell English SC', 'Rock Salt', 'Special Elite', 'Atkinson Hyperlegible', 'Cormorant Garamond', 'Cormorant Infant', 'Courier Prime']) {
    assert.ok(text.includes(`${family}, ©`), family);
  }
});

test('no placeholder or bracket ships', () => {
  const text = creditsSection().textContent;
  assert.doesNotMatch(text, /[[\]<>{}]|pending|TODO|Owner\/Studio/i);
});

test('every link is https on the allowlist, or a licence file the site serves, and opens a new tab', () => {
  const all = links(creditsSection());
  assert.equal(all.length, CREDITS.flatMap((s) => s.items).flatMap((i) => i.links ?? []).length, 'no link dropped');
  for (const a of all) {
    assert.equal(a.target, '_blank');
    assert.equal(a.rel, 'noopener noreferrer');
    if (a.href.startsWith('/')) assert.ok(existsSync(repoFile(a.href)), a.href);
    else {
      const url = new URL(a.href);
      assert.equal(url.protocol, 'https:', a.href);
      assert.ok(CREDIT_HOSTS.has(url.hostname), a.href);
    }
  }
});

test('a link outside the allowlist stays plain text', () => {
  for (const bad of ['http://elevenlabs.io/', 'https://evil.example/', 'javascript:alert(1)', '/etc/passwd', '//evil.example/x', 'https://u:p@kenney.nl/']) {
    assert.equal(allowedHref(bad), null, bad);
  }
  const section = creditsSection([{ heading: 'X', items: [{ text: 'Y', links: [{ label: 'bad', href: 'https://evil.example/' }] }] }]);
  assert.equal(links(section).length, 0);
  assert.match(section.textContent, /bad/);
});

test('Credits carries the privacy note: storage, no analytics, Spotify on a year’s music, the name in the link', () => {
  const privacy = CREDITS.find((s) => s.heading === 'Privacy');
  const text = privacy.items.map((i) => i.text).join(' ');
  for (const word of ['localStorage', 'sessionStorage', 'no analytics', 'Spotify’s player loads only when you open', 'name', 'link']) assert.match(text, new RegExp(word, 'i'));
  assert.equal(privacy.items.at(-1).text,
    "A birthday link holds the name and the chosen message, and a gift link from the title card also holds the birth date. They sit in the link itself, so anyone you send it to can read them.");
});
