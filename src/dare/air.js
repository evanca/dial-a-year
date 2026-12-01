// The dare's air: the seven words and
// YOU. COWARD! on the air layer (src/air-text/). While C02 is open the
// layer rides inside the modal, above the ticket, so the taunt can name the
// dialog and the smoke rises over the paper; it goes home on close and the
// smoke keeps rising there. With no layer given (tests, 2D fallback) the
// dare makes its own inside the dialog and drops it on close.
import { createAirText } from '../air-text/index.js';
import { TAUNT } from '../air-text/particles.js';
import { COPY } from './copy.js';

export function dareAir({ air = null, words = null, reduced, motion }) {
  let layer = air;
  let own = false;
  let home = null;
  let taunt = null;
  const live = (line) => (line && !line.removed ? line : null);

  return {
    get taunt() {
      return taunt;
    },
    // The seven words are in the air, so they already ask the question.
    get asking() {
      return Boolean(live(words));
    },
    attach(node) {
      if (layer) {
        home = layer.layer.parentNode;
        node.append(layer.layer);
      } else {
        layer = createAirText({ parent: node, reduced });
        own = true;
      }
    },
    // YOU. COWARD!: the words regroup into it, or it forms on its own.
    coward(id) {
      taunt?.remove();
      const opts = { id, className: 'air-line--taunt dare-taunt', palette: TAUNT, motion: motion.taunt };
      taunt = live(words)
        ? words.regroupInto(COPY.AIR_COWARD_01, opts)
        : layer.show(COPY.AIR_COWARD_01, { ...opts, instant: true });
      return taunt;
    },
    // Escape in the coward branch: the taunt fades, the words come back.
    back() {
      taunt?.fadeOut(motion.back);
      taunt = null;
      live(words)?.restore(motion.back);
    },
    // Yes or Fine: the ticket goes up in smoke; the words and taunt thin away.
    smoke(card, done) {
      taunt?.vanish(motion.tauntOut);
      live(words)?.vanish(motion.wordsOut);
      layer.smoke(card, motion.dissolve, done);
    },
    fadeOut(duration) {
      taunt?.fadeOut(duration);
      live(words)?.fadeOut(duration);
    },
    detach() {
      if (own) layer.dispose();
      else if (home) home.append(layer.layer);
      own = false;
      home = null;
    },
  };
}
