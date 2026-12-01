// Captions driven by the cue timeline, the same one the scene and the audio
// director follow, so a line can never drift from its sound.
// A cue carries its caption as data: { caption: 'text', duration: ms }.
// Captions never depend on audio: with sound off they still show, on time.
// The view only draws: show(text, id) and hide().
export function createCaptions({ timeline, settings, view, now }) {
  let current = null; // { id, text, until }

  function hide() {
    if (!current) return;
    current = null;
    view.hide();
  }

  const off = [
    timeline.on('*', (cue) => {
      const text = cue.data?.caption;
      if (typeof text !== 'string' || !settings.values.captions) return;
      current = { id: cue.id, text, until: now() + (cue.data.duration ?? 0) };
      view.show(text, cue.id);
    }),
    settings.subscribe((values) => {
      if (!values.captions) hide();
    }),
  ];

  return {
    get current() {
      return current;
    },
    // Call every frame while a caption shows (the frame loop's `now`).
    update(time) {
      if (current && time >= current.until) hide();
      return current !== null;
    },
    clear: hide,
    dispose() {
      off.forEach((fn) => fn());
      current = null;
    },
  };
}
