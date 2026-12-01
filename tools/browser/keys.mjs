// DevTools key events for the keys the tests press: Enter, Escape, Tab
// (with shift), Backspace, Space and the digits.
const KEYS = {
  Enter: { code: 'Enter', keyCode: 13, text: '\r' },
  Escape: { code: 'Escape', keyCode: 27 },
  Tab: { code: 'Tab', keyCode: 9 },
  Backspace: { code: 'Backspace', keyCode: 8 },
  ' ': { code: 'Space', keyCode: 32, text: ' ' },
};
const SHIFT = 8;

function keyInfo(key) {
  if (KEYS[key]) return { key, ...KEYS[key] };
  if (/^\d$/.test(key)) return { key, code: `Digit${key}`, keyCode: 48 + Number(key), text: key };
  throw new Error(`No key mapping for "${key}"`);
}

export function keyEvents(key, { shift = false } = {}) {
  const { text, keyCode, ...info } = keyInfo(key);
  const base = { ...info, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers: shift ? SHIFT : 0 };
  const down = text ? { type: 'keyDown', ...base, text, unmodifiedText: text } : { type: 'rawKeyDown', ...base };
  return [down, { type: 'keyUp', ...base }];
}
