// S01 as a scene: the title card (title-card.js), the
// first gesture, the slow pass from darkness into the room, the room at
// rest, Skip Intro, and the hand-off to S02. Beats run on one cue timeline,
// so sounds and pictures fire together; the experience machine alone
// decides the states (ENTRY → ROOM_ENTERING → ROOM_REVEAL → WORDS_APPEARING,
// or SKIP → DARE_PROMPT).
//
// `stage` is what the page does to the picture:
//   title()          black, camera at S01_establish (S01_desk when reduced)
//   picture(levels)  light levels and black, from timing.js pictureAt()
//   camera()         600 ms: start the 6500 ms dolly to S01_desk
//   sway(degrees)    the note on its pin
//   skip(atBlack)    fade to black, every light to rest and the camera cut
//                    to S02 under it, then back; atBlack() runs once covered
//   holdFocus()      focus something that stays (never <body>)
//   done()           S01 is over
// `sound` is src/entrance/sound.js; `soundOn()` runs inside the Enter click
// so the browser lets audio start. `onHandOff({ skipped })` starts S02.
import { COPY } from './copy.js';
import { createGiftOpener } from './gift.js';
import { ENTRANCE_MUSIC, MUSIC_ENDS_AT } from './sound-cues.js';
import { titleCard } from './title-card.js';
import { skipChip, fade } from './ui.js';
import {
  AT_REST, SKIP_BED_MS, SKIP_FADE, TITLE_OUT, entranceCues, pictureAt, pictureEnd, swayAt, SWAY,
} from './timing.js';

export function createEntranceScene({
  experience, timeline, loop, stage, settings, sound, soundOn = () => {}, announce = () => {},
  reduced = () => false, onHandOff = () => {}, parent = document.body, keys = globalThis,
  mountGift, reportGift,
}) {
  let card = null;
  let skip = null;
  let run = null; // { start, reduced } while the pass plays

  const send = (type) => experience.send({ type });
  const onGift = createGiftOpener({ reduced, focusBack: () => card?.gift.focus(), mount: mountGift, report: reportGift });

  function removeCard() {
    card?.node.remove();
    card = null;
  }

  function hideSkip() {
    const node = skip;
    skip = null;
    if (!node) return;
    const m = reduced() ? SKIP_FADE.reduced : SKIP_FADE.full;
    fade(node, 1, 0, m.out, () => node.remove());
  }

  function showSkip() {
    if (skip || !run) return;
    skip = skipChip({ onSkip: skipIntro });
    parent.append(skip);
    const m = reduced() ? SKIP_FADE.reduced : SKIP_FADE.full;
    fade(skip, 0, 1, m.in);
    skip.focus();
    removeCard();
  }

  function end() {
    run = null;
    hideSkip();
    removeCard();
    stage.done();
  }

  function skipIntro() {
    if (!run || !send('SKIP')) return;
    timeline.cancel();
    stage.holdFocus();
    end();
    sound.bed(SKIP_BED_MS);
    stage.skip(() => onHandOff({ skipped: true }));
  }

  function onKey(event) {
    if (event.key !== 'Escape' || !skip || event.defaultPrevented) return;
    if (globalThis.document?.querySelector?.('dialog[open]')) return; // Escape closes Settings first
    event.preventDefault();
    skipIntro();
  }
  keys.addEventListener?.('keydown', onKey);

  const off = [
    timeline.on('S01_SKIP_SHOW', showSkip),
    timeline.on('S01_CAMERA', () => stage.camera()),
    timeline.on('S01_REVEAL', () => {
      if (!send('DONE')) return;
      stage.picture(AT_REST);
      announce(COPY.TXT_ROOM_01);
    }),
    timeline.on('S01_NOTE_SWAY', () => {
      const from = loop.now();
      loop.add((t) => {
        stage.sway(swayAt(t - from));
        return t - from < SWAY.duration;
      });
    }),
    timeline.on('S01_WORDS', () => {
      if (!send('DONE')) return;
      end();
      onHandOff({ skipped: false });
    }),
    timeline.on('*', (cue) => {
      if (sound.has(cue.id)) sound.play(cue.id);
    }),
    // The room's music bed carries on into S02 and fades out at the dial.
    experience.subscribe((next) => next.name === MUSIC_ENDS_AT && sound.end(ENTRANCE_MUSIC)),
  ];

  function choose(muted) {
    if (experience.state.name !== 'ENTRY') return;
    settings.set({ muted });
    if (!muted) soundOn();
    if (!send('ENTER')) return;
    const r = reduced();
    const now = loop.now();
    run = { start: now, reduced: r };
    fade(card.node, 1, 0, r ? TITLE_OUT.reduced : TITLE_OUT.full);
    timeline.play(entranceCues(r), { now });
    const until = pictureEnd(r);
    loop.add((t) => {
      const busy = timeline.update(t);
      const mine = run && run.start === now;
      if (mine && t - now <= until) stage.picture(pictureAt(t - now, r));
      return busy;
    });
  }

  return {
    get titleCard() {
      return card;
    },
    get skipButton() {
      return skip;
    },
    get playing() {
      return run !== null;
    },
    // The title card, on black; also where Leave the Room comes back to.
    showTitle() {
      timeline.cancel();
      end();
      sound.quiet(TITLE_OUT.full);
      stage.title();
      card = titleCard({ onChoose: choose, onGift, reduced: reduced() });
      parent.append(card.node);
      card.enter.focus();
    },
    skip: skipIntro,
    // Straight to the room at rest with no pass (review scripts only).
    close() {
      timeline.cancel();
      end();
      stage.picture(AT_REST);
    },
    dispose() {
      off.forEach((fn) => fn());
      keys.removeEventListener?.('keydown', onKey);
      timeline.cancel();
      end();
    },
  };
}
