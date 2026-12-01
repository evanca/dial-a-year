// Spotify cover art on music cards: the address is checked at load
// (https://i.scdn.co/image/<40 hex> only), the cover links to the Spotify
// page built from a checked id, text stays text, every decade object
// shows it with the logo beside it, and a card with no cover keeps its
// drawn art.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../board/fake-dom.js';
import { coverOf, coverParts } from '../../src/artifacts/cover.js';
import { front } from '../../src/artifacts/fronts.js';
import { heroIndex, renderTopic } from '../../src/artifacts/stage.js';
import { byClass, findAll, mount } from '../../src/artifacts/tree.js';
import { readyFace } from '../../src/board/faces.js';
import { readArtifact } from '../../src/year-data/read-topic.js';
import { spotifyCoverUrl, spotifyPageUrl } from '../../src/year-data/trusted-url.js';

installDom();

const TRACK = '4nFNJmjfgBF7jwv2oBC45b';
const ALBUM = '1NF8WUbdC632SIwixiWrLh';
const COVER = 'https://i.scdn.co/image/ab67616d00001e02255e131abc1410833be95673';
const card = (extra = {}) => ({
  id: 'mb-2060bca9-1755-3c7f-8fef-2bb9ae1e0df0', category: 'music', title: 'Money <b>for</b> Nothing — Dire Straits',
  summary: 'Single by Dire Straits, first released 1985-06.', quality: 'verified', date: '1985-06',
  facts: [{ label: 'Artist', value: 'Dire Straits' }, { label: 'Type', value: 'Single' }],
  externalUrl: 'https://musicbrainz.org/release-group/2060bca9-1755-3c7f-8fef-2bb9ae1e0df0',
  sources: [{ title: 'Money for Nothing – MusicBrainz', url: 'https://musicbrainz.org/release-group/2060bca9-1755-3c7f-8fef-2bb9ae1e0df0', publisher: 'MusicBrainz' }],
  ...extra,
});

test('only an https://i.scdn.co/image/<40 hex> cover survives load, and only on music cards', () => {
  assert.equal(spotifyCoverUrl(COVER), COVER);
  for (const bad of [
    COVER.replace('https', 'http'), COVER.replace('i.scdn.co', 'image-cdn-fa.spotifycdn.com'), COVER.replace('i.scdn.co', 'i.scdn.co.evil.example'),
    `${COVER}?x=1`, `${COVER}#x`, COVER.toUpperCase(), `${COVER}0`, 'javascript:alert(1)', 'data:image/png;base64,AAAA',
    `https://user@i.scdn.co/image/${COVER.slice(-40)}`, null, 42,
  ]) {
    assert.equal(spotifyCoverUrl(bad), null, String(bad));
    assert.ok(!('coverUrl' in readArtifact(card({ coverUrl: bad }))), String(bad));
  }
  assert.equal(readArtifact(card({ coverUrl: COVER, spotifyAlbumId: ALBUM })).coverUrl, COVER);
  assert.equal(readArtifact(card({ coverUrl: COVER, spotifyAlbumId: ALBUM })).spotifyAlbumId, ALBUM);
  const people = readArtifact(card({ category: 'people', coverUrl: COVER, spotifyAlbumId: ALBUM }));
  assert.ok(!('coverUrl' in people) && !('spotifyAlbumId' in people));
  assert.ok(!('spotifyAlbumId' in readArtifact(card({ spotifyAlbumId: '../album/x' }))));
});

test('the cover links to its album page when it is the album\'s, else to the track page; no page, no cover', () => {
  assert.deepEqual(coverOf(card({ coverUrl: COVER, spotifyTrackId: TRACK, spotifyAlbumId: ALBUM })), { src: COVER, href: `https://open.spotify.com/album/${ALBUM}` });
  assert.deepEqual(coverOf(card({ coverUrl: COVER, spotifyTrackId: TRACK })), { src: COVER, href: `https://open.spotify.com/track/${TRACK}` });
  assert.deepEqual(coverOf(card({ coverUrl: COVER, spotifyAlbumId: ALBUM })), { src: COVER, href: `https://open.spotify.com/album/${ALBUM}` });
  assert.equal(coverOf(card({ coverUrl: COVER })), null);
  assert.equal(coverOf(card({ spotifyTrackId: TRACK })), null);
  assert.equal(coverOf(card({ coverUrl: 'https://evil.example/x.jpg', spotifyTrackId: TRACK })), null);
  assert.equal(spotifyPageUrl('artist', TRACK), null);
  assert.equal(spotifyPageUrl('track', `${TRACK}/../x`), null);
});

test('the cover is a whole picture in a link with the title as text, the logo beside it', () => {
  const parts = coverParts(card({ coverUrl: COVER, spotifyTrackId: TRACK }));
  const link = mount(parts.art);
  assert.equal(link.tagName, 'A');
  assert.equal(link.getAttribute('href'), `https://open.spotify.com/track/${TRACK}`);
  assert.equal(link.getAttribute('target'), '_blank');
  assert.equal(link.getAttribute('rel'), 'noopener noreferrer');
  // The title reaches an attribute only; no markup is made from it.
  assert.match(link.getAttribute('aria-label'), /Money <b>for<\/b> Nothing/);
  assert.equal(link.querySelector('b'), null);
  const img = link.querySelector('img');
  assert.equal(img.getAttribute('src'), COVER);
  assert.equal(img.getAttribute('alt'), '');
  assert.equal(img.getAttribute('referrerpolicy'), 'no-referrer');
  assert.equal(parts.logo, undefined, 'the Spotify logo belongs to the embedded player only');
  // A collage cell is a button: its cover is no link.
  assert.equal(mount(coverParts(card({ coverUrl: COVER, spotifyTrackId: TRACK }), { link: false }).art).tagName, 'SPAN');
});

const MUSIC = { kodachrome: 'lp', mixtape: 'jewel', printout: 'cdr', instant: 'cassette', faded: 'sleeve78' };
const drawn = { kodachrome: 'lp__art', mixtape: 'jewel__art', printout: 'cdr__disc', instant: 'cassette__window', faded: 'sleeve78__hole' };

test('every decade object shows the cover and no Spotify logo, and keeps its drawn art without one', () => {
  const covered = card({ coverUrl: COVER, spotifyTrackId: TRACK });
  for (const [skin, object] of Object.entries(MUSIC)) {
    const face = readyFace('music', skin, { data: { artifacts: [covered] }, items: {}, year: 1985 });
    assert.ok(findAll(face, byClass(object)).length, `${skin}: ${object}`);
    assert.equal(findAll(face, byClass('spotify-art')).length, 1, `${skin}: one cover`);
    assert.equal(findAll(face, byClass('spotify-logo')).length, 0, `${skin}: no logo`);
    const plain = readyFace('music', skin, { data: { artifacts: [card()] }, items: {}, year: 1985 });
    assert.equal(findAll(plain, byClass('spotify-art')).length, 0, `${skin}: no cover`);
    assert.equal(findAll(plain, ([tag]) => tag === 'img').length, 0, `${skin}: no image`);
    assert.ok(findAll(plain, byClass(drawn[skin])).length, `${skin}: drawn art kept`);
  }
  // The faded sleeve's hole gives way to the cover.
  const faded = readyFace('music', 'faded', { data: { artifacts: [covered] }, items: {}, year: 1955 });
  assert.equal(findAll(faded, byClass('sleeve78__hole')).length, 0);
});

test('the panel: the cover is the sleeve, the label and logo on a slip; the hero links, a cell does not', () => {
  const covered = card({ coverUrl: COVER, spotifyAlbumId: ALBUM });
  const hero = front('music', covered, { hero: true });
  assert.equal(findAll(hero, byClass('sleeve-art')).length, 0);
  assert.equal(findAll(hero, byClass('sleeve-slip')).length, 1);
  assert.equal(findAll(hero, ([tag, p]) => tag === 'a' && p.className === 'spotify-art').length, 1);
  const cell = front('music', covered, {});
  assert.equal(findAll(cell, ([tag]) => tag === 'a').length, 0);
  assert.equal(findAll(cell, byClass('spotify-art')).length, 1);
  assert.equal(findAll(front('music', card(), { hero: true }), byClass('sleeve-art')).length, 1);
});

test('the panel: a cell\'s note holds no paragraph, so a reader\'s paragraph spacing opens no gap', () => {
  const cell = front('music', card({ coverUrl: COVER, spotifyAlbumId: ALBUM }), {});
  assert.equal(findAll(cell, ([tag]) => tag === 'p').length, 0);
  assert.equal(findAll(cell, byClass('sleeve-title')).length, 1);
  assert.equal(findAll(cell, byClass('obj-date')).length, 1);
});

test('the hero is the first card with a mirrored image or a cover; a broken cover keeps its link', () => {
  const plain = card({ id: 'mb-00000000-0000-4000-8000-000000000001' });
  const covered = card({ coverUrl: COVER, spotifyAlbumId: ALBUM }); // no player: the logo stays
  assert.equal(heroIndex([plain, covered], () => false), 1);
  assert.equal(heroIndex([plain, card({ id: 'mb-x' })], () => false), 0);
  const stage = document.createElement('div');
  renderTopic(stage, { topic: 'music', year: 1985, data: { artifacts: [plain, covered], generatedAt: '2026-11-04T00:00:00Z' }, items: {} });
  const link = stage.querySelector('.obj-hero a.spotify-art');
  assert.ok(link);
  link.querySelector('img').dispatch('error');
  assert.ok(link.classList.contains('no-photo'));
  assert.equal(link.getAttribute('aria-hidden'), null, 'the link stays reachable');
  assert.equal(stage.querySelector('.spotify-logo'), null, 'no logo without a player');
});
