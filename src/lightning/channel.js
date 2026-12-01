// The room's one flash channel. The year reactions and the ambient lightning
// each write their own level under their own name; the channel is the
// brightest of them, so two flashes at once never add up to more than the
// brighter one alone. `onChange(level)` receives the combined level.
export function createFlashChannel(onChange = () => {}) {
  const levels = new Map();
  return {
    set(source, v) {
      levels.set(source, Math.max(0, v));
      onChange(this.level);
    },
    get level() {
      return Math.max(0, ...levels.values());
    },
  };
}
