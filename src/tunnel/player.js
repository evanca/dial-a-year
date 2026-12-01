// Runs one tunnel: the cue timeline from
// src/motion/, the frame loop, Skip Travel and the hand-off. Time comes from
// the frame loop's clock, which stops while the tab is hidden. A 250 ms
// interval also drives the cues, so DONE fires on time even if frames stop
// coming (a lost GPU, a stalled compositor): the tunnel cannot stall.
// `ready()` says whether the year's topics have settled: until they do, the
// clock holds before the collapse, at most HOLD_MAX (hold.js), and the view
// gets `draw(t, held)`. `loop` and `timers` are injectable for tests.
import { createFrameLoop, createTimeline } from '../motion/index.js';
import { createHold } from './hold.js';
import { SKIP_BLACK, TUNNEL_WHISPERS, tunnelCues } from './sequence.js';

export function createPlayer({
  draw, black, sound, captions, reduced, onDone, onFrame = () => {}, onCue = () => {},
  ready = () => true, loop = createFrameLoop({ render: () => {} }), timers = globalThis,
  // src/audio/takes.js: a later call sees one whisper place, not all three,
  // and every place shows the next line of the whisper pool.
  takes = null,
}) {
  const timeline = createTimeline();
  const hold = createHold({ ready });
  const scene = (now) => hold.at(now - start);
  let start = 0;
  let ended = false;
  let skipped = false;
  let last = 0;
  let tick = null;
  let skipTimer = null;

  timeline.on('*', (cue) => {
    onCue(cue);
    if (cue.data?.caption) captions.show(cue.id, cue.data.caption, cue.data.duration);
    if (cue.id === 'TUNNEL_CLICK') {
      sound?.cut();
      sound?.play('TUNNEL_CLICK');
      captions.clear();
      black();
    } else if (cue.id === 'DONE') finish();
    // The whispers are text only: no sound.
    else if (!cue.skipped && !TUNNEL_WHISPERS.includes(cue.id)) sound?.play(cue.id);
  });

  function stop() {
    ended = true;
    timers.clearInterval(tick);
    timers.clearTimeout(skipTimer);
    loop.dispose?.();
  }

  function finish() {
    if (ended) return;
    stop();
    onDone({ skipped });
  }

  return {
    play() {
      start = loop.now();
      last = start;
      // The cues run on scene time, so a hold delays the collapse and
      // everything after it.
      const places = takes ? takes.memory.pick(TUNNEL_WHISPERS) : null;
      const whispers = places?.map((id) => ({ id, take: takes.next(id) }));
      timeline.play(tunnelCues({ reduced, whispers }), { now: 0 });
      tick = timers.setInterval(() => ended || timeline.update(scene(loop.now()).t), 250);
      loop.add((now) => {
        if (ended) return false;
        onFrame(now - last);
        last = now;
        const { t, held } = scene(now);
        timeline.update(t);
        if (!skipped && !ended) draw(t, held);
        return !ended;
      });
    },
    // One press: the click and the black now, the board after a short beat.
    skip() {
      if (skipped || ended) return false;
      skipped = true;
      captions.clear();
      timeline.cancel();
      timeline.fire({ id: 'TUNNEL_CLICK', at: 0 });
      skipTimer = timers.setTimeout(() => timeline.fire({ id: 'DONE', at: 0 }), SKIP_BLACK);
      return true;
    },
    // Teardown without a hand-off (the page leaves mid-run).
    dispose() {
      if (ended) return;
      stop();
      timeline.cancel();
    },
    get skipped() {
      return skipped;
    },
    // Scene time now, and how long the tunnel has held for data.
    get elapsed() {
      return scene(loop.now()).t;
    },
    get held() {
      return hold.held;
    },
    get holding() {
      return hold.holding;
    },
  };
}
