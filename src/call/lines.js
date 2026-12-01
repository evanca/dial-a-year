// Where each of the call's words appears, once:
// Operator lines in the air, the whisper as text on the room's TV, sound
// descriptions as captions, each line announced once through the polite
// live region. No line is ever in two of those places.
//
// `air` puts a line in the air (air-text.js, on src/air-text/). `caption` draws the
// caption line: show(text, tag) and hide(). `tv` shows the whisper on the
// TV: show(text) and hide(). All are timed here on `clock`.
// Read before the whisper's line, so a screen reader says where it shows.
// Not story copy (there is no TV line yet).
export const TV_SR = 'On the TV:';

export function createCallLines({ air, caption, tv, clock, settings, announce = () => {} }) {
  const until = { air: 0, caption: 0, tv: 0 };
  const views = { air, caption, tv };

  function hold(which, ms) {
    until[which] = clock.now() + ms;
    clock.add((t) => {
      if (t < until[which]) return true;
      views[which].hide();
      return false;
    });
  }

  return {
    // Status text that is on screen already (TXT_CONNECT_01): announced only.
    announce,
    // An Operator line: in the air for its hold, announced unless the S03
    // Operator line has already announced it.
    operator(cue) {
      air.show(cue.data.text, { id: cue.id });
      hold('air', cue.data.duration);
      if (cue.data.announce !== false) announce(cue.data.text);
    },
    // The whisper has no voice (2026-11-23): its text always shows on the
    // TV, and is announced as the TV's.
    whisper(cue) {
      announce(`${TV_SR} ${cue.data.text}`);
      tv.show(cue.data.text);
      hold('tv', cue.data.duration);
    },
    // A sound description ([The line rings.]): with captions on only.
    sound(cue) {
      if (!settings.values.captions || !cue.data?.caption) return;
      caption.show(cue.data.caption, '');
      hold('caption', cue.data.duration);
    },
    // Settles once the caption and the TV line on screen now have had their
    // reading time (at once when none shows): the chosen branch moves on after it.
    read() {
      return new Promise((resolve) => {
        const done = (t) => {
          if (t < Math.max(until.caption, until.tv)) return true;
          resolve();
          return false;
        };
        if (done(clock.now())) clock.add(done);
      });
    },
    clear() {
      until.air = 0;
      until.caption = 0;
      until.tv = 0;
      air.hide();
      caption.hide();
      tv.hide();
    },
  };
}
