import { createExperience } from '../experience/controller.js';
import { createShareRouter } from '../share/router.js';
import { birthdayFor } from '../share/birthday.js';
import { canonicalLink } from '../share/link.js';
import { mountBadLink, mountSharedEntry, mountSharePrompt } from '../share/dialogs.js';

// Shared links in the app. A valid ?year= opens the shared entry and
// a bad one the friendly landing; the router keeps the URL honest. A
// birthday link (&bday=1, src/share/birthday.js) gets the birthday
// invitation. Enter
// {year} goes straight into the tunnel (ENTER_YEAR): at the press,
// `onEnterYear(rect)` gets where the invitation card stands, so the tunnel
// can fold that card in (tunnel-entry.js), and `onEntered()` runs once the
// dialog has closed. ?share=YYYY opens the invitation dialog for review.
// `preference` is the motion setting; the dialog art lives in share/
// beside this page. `browser` (history, location, window) is for tests.
// The closes that land in the room (Enter the Room on the bad-link
// landing, Explore the Room First) hand focus to Go to the dial, the
// room's first control, so it never drops to <body>.
export function setupShareEntry({ params, preference, onEnterYear = () => {}, onEntered = () => {}, browser = {} }) {
  const experience = createExperience({ yearParam: params.get('year') });
  const router = createShareRouter({ experience, ...browser });
  const { state } = experience;
  const toRoom = () => document.getElementById('view-toggle')?.focus();

  if (state.name === 'SHARED_ENTRY') {
    const node = mountSharedEntry({
      year: state.year,
      birthday: birthdayFor(state.year, `?${params}`),
      preference,
      onEnter: () => onEntered(),
      onExplore: () => {
        experience.send({ type: 'EXPLORE' });
        toRoom();
      },
    });
    // After the dialog's own handler, which starts its close: the tunnel
    // goes up under the closing dialog, on a plate of the same card.
    node.querySelector('.sd-seal').addEventListener('click', () => {
      onEnterYear(node.querySelector('.sd-invitation')?.getBoundingClientRect() ?? null);
      experience.send({ type: 'ENTER_YEAR' });
    });
  } else if (router.badLink) {
    mountBadLink({ preference, onEnter: toRoom });
  }

  const review = params.get('share');
  if (review !== null) {
    const year = Number(review) || 1985;
    mountSharePrompt({ year, preference, link: canonicalLink(location.href, year), onClose: () => {} });
  }
  return { experience, router };
}
