// The panel's stage: one hero object, the
// rest in a pinned collage; placeholder objects while loading. There is no
// failed view: the panel retries quietly and then closes (panel.js). Tree
// builders are pure; render*() mount them.
import { COPY, PINS } from './copy.js';
import { coverOf } from './cover.js';
import { KIND, front, kindOf } from './fronts.js';
import { playerUrl } from './listen.js';
import { imageFor } from './media.js';
import { keepLostImagesDesigned } from './no-photo.js';
import { referenceNote } from './reference.js';
import { back } from './render.js';
import { scatter } from './scatter.js';
import { mount } from './tree.js';

// Photo container selectors: each holds exactly one <img> for a mirrored
// image (or a Spotify cover on .spotify-art). Used by attachFade below.
const PHOTO_BOXES = '.polaroid-photo, .postcard-photo, .vhs-poster, .clipping-photo, .sighting-photo, .spotify-art';
// `<list> img` would put `img` after the last box only (the boxes
// themselves matched and stayed is-loading), so each box gets its own.
const PHOTO_IMGS = PHOTO_BOXES.split(', ').map((box) => `${box} img`).join(', ');

// Fades each not-yet-loaded image in after it arrives. Adds 'is-loading' to
// the photo container while the file is in flight; CSS transitions from
// opacity 0 to 1 on the <img>. Called after every draw() so hero clicks also
// fade in newly revealed images. No-op when reduced motion is on (the CSS
// keeps opacity at 1 for prefers-reduced-motion).
// Spotify covers stay unaltered: the placeholder sits behind the cover
// (the .spotify-art background), never over it.
export function attachFade(root, reduced) {
  if (reduced) return;
  for (const img of root.querySelectorAll(PHOTO_IMGS)) {
    if (img.complete) continue; // skip: already loaded, failed, or in-progress complete
    const box = img.closest(PHOTO_BOXES);
    if (!box) continue;
    box.classList.add('is-loading');
    const done = () => box.classList.remove('is-loading');
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true }); // remove on error; no-photo takes over
  }
}

const PIN = ['span', { className: 'pin', 'aria-hidden': 'true' }];
export const PLACEHOLDERS = 5;

// The hero is the year's horror pick when the movies file leads with one,
// the most famous case of a mystery file (listed first),
// else the first artifact with a mirrored image or a Spotify
// cover, else the first.
export function heroIndex(artifacts, hasImage) {
  if (artifacts[0]?.horror || artifacts[0]?.category === 'mystery') return 0;
  const i = artifacts.findIndex((a, n) => hasImage(a, n) || coverOf(a));
  return i < 0 ? 0 : i;
}

// `reference` is the topic file's partial reference year, or null.
export function heroTree(topic, artifact, { image, generatedAt, preview, reference = null }) {
  return ['article', { className: `obj obj-${kindOf(topic, image, artifact)} obj-hero`, vars: scatter(artifact.id, 0) },
    PIN,
    ['div', { className: 'obj-card' },
      ['div', { className: 'obj-face obj-front' }, front(topic, artifact, { hero: true, image, reference })],
      ['div', { className: 'obj-face obj-back', inert: true }, back(artifact, { image, generatedAt, preview })]]];
}

// `mark`: a music card's ▶ mark (listen.js), on the paper, never on the cover.
export function cellTree(topic, artifact, { image, index, slot, reference = null, mark = null }) {
  return ['li', { className: 'collage-cell', vars: scatter(artifact.id, slot) },
    ['button', { type: 'button', className: `obj obj-${kindOf(topic, image, artifact)}`, 'data-index': String(index) },
      PIN, ['span', { className: 'obj-card' }, ['span', { className: 'obj-face obj-front' }, front(topic, artifact, { image, reference })]],
      mark]];
}

export function placeholderTree(topic, slot, hero) {
  const kind = KIND[topic];
  return [hero ? 'div' : 'li', { className: `obj obj-${kind} is-placeholder${hero ? ' obj-hero' : ' collage-cell'}`, vars: scatter(`ghost-${slot}`, slot) },
    PIN, ['span', { className: 'obj-card' }, ['span', { className: 'obj-face obj-front' }]]];
}

export function renderLoading(stage, { topic, year }) {
  stage.replaceChildren(
    mount(['div', { className: 'stage-hero' }, placeholderTree(topic, 0, true),
      ['p', { className: 'slip', 'aria-hidden': 'true' }, COPY.loading(year)]]),
    mount(['ul', { className: 'collage', 'aria-hidden': 'true' },
      Array.from({ length: PLACEHOLDERS }, (_, i) => placeholderTree(topic, i + 1, false))]));
}

// Shows a loaded topic. Choosing a collage object makes it the hero and moves
// focus to its title; Details turns the hero over.
// `listen` (the player bar, listen.js): the hero's song is cued in the bar,
// each music card with a song gets a ▶ mark, and choosing a card plays its
// song in the bar as it becomes the hero.
// `reduced`: true when prefers-reduced-motion is on; images appear at once.
export function renderTopic(stage, { topic, year, data, items, preview, listen = null, heroAt = null, reduced = false }) {
  const artifacts = data.artifacts;
  const reference = referenceNote(data.reference);
  const images = artifacts.map((a) => imageFor(a, items, year));
  let hero = heroAt ?? heroIndex(artifacts, (_, i) => images[i]);

  function draw(focus) {
    const heroNode = mount(heroTree(topic, artifacts[hero], { image: images[hero], generatedAt: data.generatedAt, preview, reference }));
    const flip = mount(['button', { type: 'button', className: 'artifact-button obj-flip', 'aria-expanded': 'false' }, COPY.details]);
    const [frontFace, backFace] = heroNode.querySelector('.obj-card').children;
    flip.addEventListener('click', () => {
      const open = heroNode.classList.toggle('is-flipped');
      flip.textContent = open ? COPY.front : COPY.details;
      flip.setAttribute('aria-expanded', String(open));
      frontFace.inert = open;
      backFace.inert = !open;
    });
    heroNode.append(flip);
    const cells = artifacts.map((a, i) => i !== hero && cellTree(topic, a, { image: images[i], index: i, slot: 0, reference, mark: listen?.mark(a) ?? null })).filter(Boolean);
    cells.forEach((cell, slot) => { cell[1].vars['--i'] = String(slot + 1); });
    const collage = mount(['ul', { className: 'collage', 'aria-label': COPY.moreFrom(PINS[topic].title.replace('{year}', String(year))) }, cells]);
    collage.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-index]');
      if (!button) return;
      hero = Number(button.dataset.index);
      listen?.play(artifacts[hero]);
      draw(true);
    });
    const mark = listen?.mark(artifacts[hero], { hero: true });
    if (mark) heroNode.append(mark);
    stage.replaceChildren(mount(['div', { className: 'stage-hero' }, heroNode]), collage);
    keepLostImagesDesigned(stage); // a failed image becomes the no-photo print
    attachFade(stage, reduced);    // fade images in after they load
    if (focus) heroNode.querySelector('h3')?.focus();
  }
  draw(false);
  // The top song is ready in the bar: the hero's, else the first that has one.
  listen?.cue(playerUrl(artifacts[hero]) ? artifacts[hero] : artifacts.find(playerUrl));
}
