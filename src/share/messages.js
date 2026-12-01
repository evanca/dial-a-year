// The birthday messages. A birthday link carries only a message id,
// never text, so nobody can put their own words in a link. Teasing and
// spooky, never about looks, health or real events. Ids are fixed: never
// renumber or reuse one, because old links hold them. Add new lines at the
// end. The receiver draws the text with textContent.
export const MESSAGES = [
  { id: 1, text: "It's SCARY how old you are, lol! Happy birthday!" },
  { id: 2, text: 'Only the ancient people remember this stuff... And YOUR MOM!' },
  { id: 3, text: 'The ghosts tried to count your candles and ran out of fingers. Happy birthday!' },
  { id: 4, text: 'Another year older, and the phone is STILL ringing for you. Happy birthday!' },
  { id: 5, text: 'Happy birthday! The year you were born says hi. It sounds a little dusty.' },
  { id: 6, text: 'Make a wish. The dead can hear it too. Happy birthday!' },
  { id: 7, text: 'You were born when this was brand new. Now it is a ghost story. Happy birthday!' },
  { id: 8, text: 'Happy birthday! The Operator found your year in the back of a drawer.' },
  { id: 9, text: 'Your cake needs its own fire alarm. Happy birthday!' },
  { id: 10, text: 'Boo! Did we scare you? Happy birthday!' },
  { id: 11, text: 'The cobwebs say you have been around for ages. Spooky! Happy birthday!' },
  { id: 12, text: 'Happy birthday! May all your candles blow out... on their own. Or not.' },
];

// The text for an id from a link, or null for anything not on the list
// ("03", "1e0", "constructor", "<b>"): only plain digits count.
export function messageById(id) {
  if (typeof id !== 'string' && typeof id !== 'number') return null;
  const text = String(id);
  if (!/^[1-9]\d{0,2}$/.test(text)) return null;
  return MESSAGES.find((m) => m.id === Number(text))?.text ?? null;
}
