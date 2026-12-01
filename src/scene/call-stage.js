// What the app page does around the call (the `stage` of
// src/call/scene.js): camera views, the room's reactions, the dial session
// and the status line. The 3D handset moves only through the reaction
// channels (scene-reactions.js); nothing here touches its geometry.
// The hand-off needs nothing from the call: the tunnel (tunnel-entry.js)
// follows the machine into TIME_TUNNEL itself.
// `whenDialShown(fn)` runs fn once the dial panel is on screen and returns a
// cancel (dial-wait.js): the dial takes focus when the camera has arrived,
// however slow the move, and a later move away from the dial drops it.
export function createCallStage({
  goTo, reactions, session, status, onHandOff = () => {},
  whenDialShown = (fn) => (fn(), () => {}),
}) {
  const panel = document.getElementById('dial-panel');
  let cancelFocus = () => {};

  function move(view, options) {
    cancelFocus();
    goTo(view, options);
  }

  return {
    // Camera moves as designed; reduced motion cuts (camera-director).
    still: () => move('phone', { duration: 1800 }),
    toDial({ keep }) {
      if (keep) session.keep();
      else session.hangUp();
      move('dial');
      cancelFocus = whenDialShown(() => panel.focus());
    },
    status(text) {
      status.textContent = text ?? '';
      status.hidden = !text;
    },
    react(name) {
      const reaction = reactions.REACTIONS[name];
      if (!reaction) throw new Error(`call: no reaction "${name}"`);
      reactions.play(reaction);
    },
    toReceiver: ({ skip }) => move('receiver', { duration: skip ? 300 : 2400 }),
    handOff(year) {
      cancelFocus();
      onHandOff(year);
    },
  };
}
