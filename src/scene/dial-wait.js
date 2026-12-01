// Focus that waits on the dial panel (the call, dare and exit stages) lands
// only while the camera is headed for the dial. `when(fn)` waits on the
// panel's whenShown (dial-ui.js) and returns a cancel; asked while the
// camera is headed elsewhere it never runs. `moved()` runs on every camera
// move: one away from the dial drops the wait, so a player who leaves
// before the camera arrives never has focus pulled to the dial later.
// `headed()` says whether the camera's target is the dial.
export function createDialWait({ whenShown, dropWait, headed }) {
  return {
    when: (fn) => (headed() ? whenShown(fn) : () => {}),
    moved() {
      if (!headed()) dropWait();
    },
  };
}
