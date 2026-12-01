// The Operator's words in the air for S04 and S05, on the air-text effect
// (src/air-text/). The call's lines (lines.js) time each line; this
// only puts one line in the air at a time and lets it thin away:
//   show(text, { id })  form this line in the air (the last one vanishes)
//   hide()              the line in the air vanishes
// The air text is the line's only on-screen copy, and it announces nothing:
// lines.js sends each line to the live region once.
const CLASS = 'air-line--top air-line--call';

export function createCallAir({ air }) {
  let current = null;

  function hide() {
    const line = current;
    current = null;
    line?.vanish();
  }

  return {
    show(text, { id = '' } = {}) {
      hide();
      current = air.show(text, { id: id ? `air-${id}` : undefined, className: CLASS });
    },
    hide,
    get line() {
      return current;
    },
  };
}
