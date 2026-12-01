import { runTunnel } from '../tunnel/run.js';
import { prepareTunnel, topicsSettled } from '../tunnel/prepare.js';
import { loadFonts } from '../tunnel/fonts.js';
import { loadImage } from '../tunnel/images.js';
import { invitationPlate } from '../tunnel/invitation-plate.js';
import { sharedYear } from '../experience/machine.js';
import { birthdayFor } from '../share/birthday.js';
import { createPinPictures } from './pin-pictures.js';
import { preloadYearOnCall } from './year-preload.js';

const AUDIO_ROOT = '../../public/assets/audio/';
const MEDIA_ROOT = '/media/';

// S06 in the game: on TIME_TUNNEL the tunnel
// layer goes up over the room with the room's last frame as its plate (and
// waits before its collapse for the year's topics), and
// its DONE or SKIP moves the machine on to YEAR_BOARD_LOADING; the layer
// comes down as the machine leaves TIME_TUNNEL, the moment the board mounts
// into the black (board-entry.js). On a shared link the plate is the
// invitation card the player just pressed (`card(rect)`), so the card folds
// into the tunnel. `capturePlate()` copies the room's current frame.
//
// Review knobs: ?tunnel=YYYY opens it from the phone (reviewTunnel),
// ?tunnelAt=4.5 freezes the frame at 4.5 s (no sound), and
// ?tunnelTier=high|mid|low|fallback forces a quality tier or the DOM tunnel.
// The live tunnel is on window.__tunnel.
export function setupTunnel({ experience, data, media, settings, preference, params, capturePlate }) {
  const at = params.get('tunnelAt');
  const freezeAt = at !== null && Number.isFinite(Number(at)) ? Number(at) * 1000 : null;
  const tierParam = params.get('tunnelTier');
  let tunnel = null;
  let card = null;
  const pictures = createPinPictures({ data, media });

  function plateFor(state) {
    const room = capturePlate();
    if (!state.shortcut) return room;
    return invitationPlate({
      width: innerWidth, height: innerHeight, dpr: Math.min(2, devicePixelRatio || 1),
      room, rect: card?.rect, door: card?.door, year: state.year, birthday: birthdayFor(state.year),
    });
  }

  experience.on('TIME_TUNNEL', {
    enter(state) {
      const { year } = state;
      pictures.start(year); // a shared link has no call: the tunnel is where the year is known
      tunnel = runTunnel({
        year, plate: plateFor(state), reduced: preference.reduced, motion: preference, settings, freezeAt,
        tier: tierParam === 'fallback' ? null : tierParam, nogl: tierParam === 'fallback',
        prep: prepareTunnel({ year, data, media, loadImage, base: MEDIA_ROOT }),
        // Holds before the collapse while the year's topics still load.
        settled: topicsSettled(data, year),
        fonts: loadFonts(), audioRoot: AUDIO_ROOT,
        onDone: ({ skipped }) => experience.send({ type: skipped ? 'SKIP' : 'DONE' }),
      });
      window.__tunnel = tunnel;
    },
    exit() {
      tunnel?.remove();
      tunnel = null;
    },
  });

  // The year loads from the moment the call connects, so the tunnel and
  // the board share requests the call has already made (spec S06 preload).
  preloadYearOnCall({ experience, data, pictures });

  // The card's door vignette, painted into the plate (shared links only).
  let door = null;
  if (experience.state.name === 'SHARED_ENTRY') loadImage(new URL('../../app/main/share/door.svg', import.meta.url).href, { deadline: 3000 }).then((img) => (door = img));
  return {
    // Shared link: where the invitation card stood when Enter was pressed.
    card(rect) {
      card = { rect, door };
    },
    // The shared-link dialog has closed: Skip Travel can take focus now.
    focus: () => tunnel?.root.querySelector('.tn-skip')?.focus(),
  };
}

// Review only (?tunnel=YYYY): the call that brings the tunnel, so S06 can
// be opened from the phone without dialling. The room's frame at that
// moment is the plate. `param` is the raw query value: only a year the dial
// would accept is used (it goes into the data and media URLs), else 1985.
export function reviewTunnel({ experience, param }) {
  const year = sharedYear(param) ?? 1985;
  const events = [{ type: 'YEAR_JUDGED', result: { kind: 'valid', year } }, ...['CALL', 'ANSWERED', 'CHOSEN', 'DONE'].map((type) => ({ type }))];
  for (const event of events) experience.send(event);
}
