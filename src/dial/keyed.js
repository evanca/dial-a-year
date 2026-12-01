// A dial with no wheel, for the 2D fallback: the
// same dial session (session.js) runs on it, so typed years and number keys
// are judged exactly as at the 3D dial, but a digit lands at once instead of
// riding the wheel back.
export function createKeyedMechanism({ onDigit }) {
  return {
    pending: 0,
    dialDigit(digit) {
      onDigit(digit);
      return true;
    },
    abort() {},
    dropLast: () => false,
  };
}
