// Every gap message the board and panel used to show, and the words they
// were made of (the player never sees a gap).
import { walk } from './fake-dom.js';

export const GAP_TEXT = [
  'No artifact preserved', 'Some archives are unavailable', 'Incomplete record', 'Search the archive',
  'Try again', 'would not come through', 'You are offline', 'Photo not preserved', 'Preview unavailable',
  /unavailable/i, /missing/i, /not available/i,
];

export const gapsInText = (all) => GAP_TEXT.filter((g) => (typeof g === 'string' ? all.includes(g) : g.test(all)));

// Gap words anywhere in the board's text or attributes.
export function gapsIn(doc) {
  const texts = [doc.body.textContent];
  for (const node of walk(doc.body)) texts.push(...node.attributes.values());
  return gapsInText(texts.join('\n'));
}
