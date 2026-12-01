# Design Document

## Overview

Today the only way to send a birthday link is seven actions deep in the board's share postcard, and it can only carry a year, never an exact day. This feature puts a **Gift_Action** ("Gift a birth year") on the Title_Card itself, opens a small modal **Gift_Flow** where a Sender types a Birth_Date and optionally a name and a fixed-list message, previews the Invitation the Recipient will see, and copies a **Gift_Link**. The Recipient opens that link exactly like any birthday link today, with one addition: the Recipient_Board may show a **Day_Card**, "Around the day you were born," built from the three dated topics (`music`, `movies`, `events`) of that year's already-loaded data.

Three pieces of new logic, each pure and unit-testable without a DOM:

1. **Birth_Date parsing and validation** (`src/share/date.js`) — a calendar-correct check (including the leap-year rule) and a same-day distance calculation that never depends on the running process's time zone.
2. **A new URL fragment parameter, `#born=`** (see "Decision: the `born` parameter" below), read and written beside the existing query parameters `year`, `for`, `msg`, `bday`.
3. **Day_Card item selection** (`src/share/day-card.js`) — a pure function over the three topics' already-loaded artifacts, independent of the DOM and of the board.

Everything else — the Gift_Flow dialog, the Gift_Preview, the Day_Card's DOM, the board wiring — is built on top of these three, reusing the existing S08 dialog shell (`src/share/shell.js`), the existing Invitation builder (`src/share/objects.js`), and the existing per-year topic loading the board already does. No new dependency, no new network request, no new data file.

### Decision: the `born` fragment parameter

The existing birthday-link parameters are `year`, `for`, `msg`, `bday` (`src/share/birthday.js`, `src/share/messages.js`). None of `bd`, `born` or `dob` collides with any parameter used anywhere in this codebase (`year`, `for`, `msg`, `bday`, `view`, `reactions`, `gentle`, `board`, `boardDelay`, `boardFail`, `quality`, `nowebgl`, `perf`, `haunt`, `roomReact`, `exit`, `share` — checked by searching every `.get(`/`.has(`/`.set(` call on a `URLSearchParams` in `src/`, `app/` and `tools/`).

**Chosen: `born`, value `YYYY-MM-DD`, in the URL fragment** (`/?year=1990&for=Anna&msg=3&bday=1#born=1990-05-12`). `bd` reads too close to the existing `bday` flag in a link a human might type or proofread by eye; `dob` is standard but clinical next to the game's warm, handwritten copy voice, and the parameter is otherwise invisible to the Recipient, so there is no copy-tone reason to prefer it. `born` sits naturally next to `for` ("born on `born`, a gift `for` Anna") and is unambiguous at a glance. `urlWithYear` drops it together with `for`, `msg` and `bday` whenever the year changes or a link is bad (Requirement 6.10, D3), and keeps it while the year stays.

**Decision (owner, in review): the birth date lives in the fragment, not the query.** A fragment is never sent to the host, so the month and day do not reach server logs or a CDN. The birth year is `year=`, so the host still sees it. The name in `for` stays in the query, so the host can see it, as before. No link with `born` in the query ever shipped, so there is no fallback: `born` is read from `location.hash` only and a `born` in the query is ignored. An old build ignores the fragment and plays a plain birthday link (7.3). A check of the app found nothing else that reads `location.hash`: `src/scene/to-root.js` redirects with `location.search` and `location.hash` kept, and `urlWithYear` keeps the hash.

## Architecture

```mermaid
flowchart TB
    subgraph "Pure (no DOM, no network)"
        date[date.js<br/>parse / validate / distance]
        daycard[day-card.js<br/>select nearest items]
        link[link.js + birthday.js<br/>encode / decode born=]
    end
    subgraph "Gift_Flow (src/share/, new)"
        giftform[gift-form.js<br/>date + name + message fields]
        giftflow[gift-flow.js<br/>mountGiftFlow: shell, focus, copy]
        giftpreview[gift-preview.js<br/>reuses objects.js invitation()]
    end
    subgraph "Entrance (src/entrance/, changed)"
        titlecard[title-card.js<br/>+ Gift_Action button]
    end
    subgraph "Board (src/board/, changed)"
        boardjs[board.js<br/>decide Day_Card once settled]
        daycarddom[day-card.js (board)<br/>DOM: heading + list]
    end
    titlecard -- onGift --> giftflow
    giftflow --> giftform
    giftflow --> giftpreview
    giftform --> link
    giftform --> date
    giftpreview -. same words .-> giftform
    link -- born= --> boardjs
    boardjs --> daycard
    boardjs --> daycarddom
    date --> daycard
```

The split mirrors the existing S08 architecture: pure data/text logic (`date.js`, `day-card.js`, `link.js`/`birthday.js`) has no DOM and is tested with Node's test runner alone; the dialog layer (`gift-flow.js`, `gift-form.js`, `gift-preview.js`) builds DOM with `el()` only and is tested against `tests/share/fake-dom.js`, exactly like `dialogs.js` today; the board layer (`board.js`, the new board-side `day-card.js`) owns *when* to decide and *where* to place things on screen, never *what* counts as nearby — that question is answered once, in the pure selection function, and the board only renders its answer.

Gift_Flow reuses `openShell`/`onEscape` from `src/share/shell.js` unchanged: the same native modal `<dialog>`, the same veil, the same "keys never reach the room" `stopPropagation`, the same reduced-motion fade timings. This is why Requirement 10 (modal, focus containment, Escape, no keyboard trap) is satisfied largely "for free" by construction rather than by new code: Gift_Flow is the fourth S08-style dialog, not a new dialog implementation.

Gift_Preview reuses `invitation()` from `src/share/objects.js` directly — the exact function the real Invitation is built with — so Requirement 4.2 ("using the same words") holds by construction: the preview and the live Invitation can never drift apart in wording, because they are the same code path given the same `{ year, name, message }`.

## Components and Interfaces

### `src/share/date.js` (new, pure, ~70 lines)

```js
export function isLeapYear(year) // (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
export function isRealDate(year, month, day) // true iff year-month-day is a real Gregorian date
export function birthDateFromHash(hash, year) // the validated #born= value for this `year`, or null
export function dayDistance(dateA, dateB) // whole-day difference between two 'YYYY-MM-DD' strings
```

`isRealDate` is table-driven (days-per-month plus the leap rule for February), with no `Date` object and no locale or time-zone input anywhere — this is what makes `dayDistance` (built on `Date.UTC(y, m - 1, d) / 86400000`, floored to an integer "epoch day") give the same answer in every time zone and across a daylight-saving change (Requirement 8.4): the inputs are plain `YYYY-MM-DD` strings, and `Date.UTC` never consults the host's local clock.

`birthDateFromHash(hash, year)` is the single place that decides whether a `#born=` value counts:

```js
export function birthDateFromHash(hash, year) {
  const params = new URLSearchParams(String(hash).replace(/^#/, ''));
  if (params.getAll('born').length !== 1) return null;       // missing, or repeated (6.7)
  const raw = params.get('born');
  if (typeof raw !== 'string' || raw.length !== 10) return null; // empty, padded, oversized (6.7)
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;                                        // wrong shape (6.2)
  const [, y, mo, d] = m.map(Number);
  if (!isRealDate(y, mo, d)) return null;                      // unreal date, incl. 29 Feb (6.3, 6.4)
  if (y !== year) return null;                                 // year mismatch (6.6, D3)
  return raw;
}
```

`URLSearchParams.get` already returns only the first occurrence of a repeated key, so a naive `.get('born')` check alone would silently accept a repeated parameter by picking the first value. `getAll('born').length !== 1` is the deliberate guard for Requirement 6.7's "repeated" case.

### `src/share/link.js` (changed, +5 lines)

```js
const BIRTHDAY = ['for', 'msg', 'bday']; // born is the fragment's
// in urlWithYear, when the year changes or goes:
//   BIRTHDAY.forEach((key) => url.searchParams.delete(key));
//   drop `born` from the fragment, keep any other fragment parameter
```

This is the fix for Requirement 6.10 and D3: `urlWithYear` strips the query keys in `BIRTHDAY` and the fragment's `born` whenever the year changes or is dropped, and keeps the hash otherwise, so the board's one history entry keeps `#born=` while the year stays.

### `src/share/birthday.js` (changed, +~25 lines)

Existing exports (`cleanName`, `birthdayFromSearch`, `birthdayFor`, `birthdayLink`, `NAME_MAX`) are **unchanged in signature and return shape**, so `tests/share/birthday.test.js`, `link.test.js` and `router.test.js` keep passing unmodified (Requirement 7.5) — `birthdayFromSearch`'s callers that `assert.deepEqual` against an exact `{ year, name, message }` object would break if a fourth key were added unconditionally.

Two additions:

```js
// year, name, message as birthdayFromSearch already gives them, plus the
// validated birthDate for the same year, or null. The single read used by
// the board and the Gift_Flow preview.
export function giftFromSearch(search, hash = '') {
  const birthday = birthdayFromSearch(search);
  if (!birthday) return null;
  return { ...birthday, birthDate: birthDateFromHash(hash, birthday.year) };
}

// The site root, the year taken from birthDate, bday=1, #born= in the fragment, and the
// cleaned name / known message id when given — the link the Gift_Flow
// copies. Shares cleanName/messageById with birthdayLink but never asks
// for year separately (2.7); the year-only birthdayLink used by the
// share postcard is untouched.
export function giftLink(href, birthDate, name = null, messageId = null) {
  const [year] = birthDate.split('-').map(Number);
  const url = new URL('/', href);
  url.searchParams.set('year', String(year));
  const clean = cleanName(name);
  if (clean) url.searchParams.set('for', clean);
  if (messageById(messageId)) url.searchParams.set('msg', String(messageId));
  url.searchParams.set('bday', '1');
  url.hash = `born=${birthDate}`;
  return url.href;
}
```

`giftLink` takes an already-validated `birthDate` (the Gift_Flow never calls it with an unvalidated one — see `gift-form.js` below), so it does no date validation itself; that keeps the one validation rule in `date.js`.

### `src/share/day-card.js` (new, pure, ~45 lines)

```js
export const WINDOW_DAYS = 14;
export const MAX_ITEMS = 3;
const TOPIC_ORDER = { music: 0, movies: 1, events: 2 };

// itemsByTopic: { music: artifact[], movies: artifact[], events: artifact[] }
// (that year's own loaded artifacts, as read from each topic file — the
// caller decides which year; this function has no notion of "year" at all).
// Returns [{ artifact, topic, exact }], nearest first, at most MAX_ITEMS.
export function selectDayCardItems(birthDate, itemsByTopic) {
  const candidates = [];
  for (const topic of ['music', 'movies', 'events']) {
    (itemsByTopic[topic] ?? []).forEach((artifact, index) => {
      const date = artifact?.date;
      if (typeof date !== 'string' || date.length !== 10) return; // full YYYY-MM-DD only (8.2)
      const distance = dayDistance(date, birthDate);
      if (distance <= WINDOW_DAYS) candidates.push({ artifact, topic, index, date, distance });
    });
  }
  candidates.sort((a, b) => a.distance - b.distance
    || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
    || TOPIC_ORDER[a.topic] - TOPIC_ORDER[b.topic]
    || a.index - b.index);
  return candidates.slice(0, MAX_ITEMS).map(({ artifact, topic, distance }) => ({ artifact, topic, exact: distance === 0 }));
}
```

This is the whole of Requirement 8's selection logic in one pure function: the 14-day bound (8.3), "only full `YYYY-MM-DD`, only these three topics" (8.1, 8.2 — enforced simply by which keys the loop reads and by the length check, so a `YYYY` or `YYYY-MM` date, or an item from another topic the caller mistakenly included, can never qualify), the tie-break chain nearer → earlier date → music/movies/events → file order (8.6, D1), the cap of 3 with no per-topic quota (8.7, D2), and the exact-match flag (8.9). It never looks at `artifact.category` or at which year it was called for — "only the birth year's own data" (8.5) is guaranteed structurally, by `board.js` only ever passing the arrays it already loaded for that one year, not by any date-range check inside this function. Calling it twice with the same arguments gives the same array (a plain sort over plain data, no randomness, no clock read), which is Requirement 8.13.

### `src/entrance/title-card.js` (changed, +~15 lines)

A third button, `gift`, added beside `enter`/`muted` inside `.en-actions`. Its click handler is intentionally **not** `press(...)`: it calls `onGift()` directly and returns, with no `node.dataset.leaving`, no disabling of the other two buttons, and no change to either (Requirement 1.5 — opening Gift_Flow must not touch the experience, the call, or sound at all). The existing `press(mute)` handler gains one line so that a chosen `enter`/`muted` also disables `gift` (1.6):

```js
const press = (mute) => () => {
  if (chosen) return;
  chosen = true;
  for (const b of [enter, muted, gift]) b.setAttribute('aria-disabled', 'true');
  node.dataset.leaving = 'true';
  onChoose(mute);
};
gift.addEventListener('click', () => { if (!chosen) onGift(); });
```

`titleCard()` keeps focus management exactly as today (`Enter the Room` focused first; Requirement 1.4 is unchanged) and keeps `gift` out of the `press`-disabling path unless a real choice has been made, so Gift_Action, Enter and Continue Muted all stay usable before and after a Gift_Flow is opened and closed (1.7).

Opening and tracking the dialog itself — not the button — is the page's job, following the existing convention ("Mounting the board, the share dialogs and the exit is the page's job," `src/board/board.js`). `src/entrance/scene.js` and `src/fallback/flow.js` each gain a small `giftOpen` flag:

```js
let giftOpen = false;
function onGift() {
  if (giftOpen) return;                       // 1.8: never two Gift_Flows at once
  giftOpen = true;
  mountGiftFlow({
    href: location.href, preference: { reduced: reduced() },
    onClose: () => { giftOpen = false; card.gift.focus(); },     // 1.7
  });
}
```

This is the same "ignore a second activation while one is open or closing" pattern `src/share/shell.js`'s `finish()` already uses for every other S08 dialog's own close button, applied one level up, where the two mount points (`scene.js`, `flow.js`) each own their own flag — Requirement 1.8 covers rapid re-activation, not concurrent dialogs from two different pages, which cannot happen (only one of the two entrance mounts is ever on screen).

### `src/share/gift-form.js` (new, ~90 lines)

The Gift_Flow's fields, parallel to `birthday-form.js` but date-first and with no tick box (Gift_Flow always carries a Birth_Date; D8):

- **Date**: `<input type="date">`. A native date input is both typeable (digits via the keyboard) and selectable (the browser's own picker), satisfying "keyboard or touch, no pointer-only control" (2.3) without new code; it also gives touch users a platform-native picker for free. On `input`/`change`, the raw string is checked with `isRealDate` (via `date.js`) and against the 1940–2025 range; a non-passing value shows one of the three text errors of 2.4 (`TXT_ENTRY_07` for an empty field, `TXT_ENTRY_08` for a date that is not on the calendar, `TXT_ENTRY_09` for a real date outside 1940–2025; see "Copy, privacy wording and docs changes"), linked by `aria-describedby`, and withholds the link; the form tells empty from not-on-the-calendar with the input's `validity.badInput`, because a native date input reports a value it could not read as `''`. `type="date"` already limits what a user can type to digits and the control's own separators, so most of 2.4's cases (empty, 29 Feb in a non-leap year, out-of-range year) surface through this one validation path, not as a parsing problem.
- **Name**: the same input element shape, `maxLength`, and character filter as `birthday-form.js`'s name field (`NOT_NAME` regex, `NAME_MAX`), factored into a tiny shared helper, `src/share/name-field.js` (new, ~15 lines), so the two forms share one implementation of "keep only letters, spaces, hyphens, apostrophes" instead of two copies that could drift.
- **Message**: the same 12-slip radio-group UI as `birthday-form.js`, factored into a tiny shared helper, `src/share/message-picker.js` (new, ~20 lines) built once and used by both `birthday-form.js` and `gift-form.js`.

```js
export function giftFormControls({ id, onChange = () => {} }) {
  const date = el('input', { type: 'date', id: `${id}-date`, min: '1940-01-01', max: '2025-12-31', 'aria-describedby': `${id}-date-error ${id}-privacy` });
  const error = el('p', { id: `${id}-date-error`, className: 'sd-error', role: 'alert' });
  const { node: nameNode, field: name } = nameField({ id, describedBy: `${id}-privacy` });
  const { node: msgNode, selected: messageId } = messagePicker({ id });
  // ...wires date/name/message `input`/`change` to validate and call onChange({ birthDate, name, messageId })
  return { node, date, name, error };
}
```

### `src/share/gift-preview.js` (new, ~25 lines)

```js
export function giftPreview({ id, year, name, message, art }) {
  const { object, enter, explore } = invitation({ id, year, art, birthday: { name, message } }); // objects.js, unchanged
  for (const b of [enter, explore]) { b.disabled = true; b.tabIndex = -1; }       // 4.4: inert, never navigates
  return { node: el('div', { className: 'gift-preview', 'aria-label': COPY.giftPreviewLabel }, ...object) }; // TXT_ENTRY_11
}
```

Disabling `enter`/`explore` rather than simply not wiring a click handler makes the "this cannot be activated" fact visible to assistive technology and to Tab order as well as to a mouse (Requirement 4.4), at the cost of the preview's Enter/Explore being unreachable by keyboard — acceptable, since they are decorative here: the real controls a Sender uses are the Gift_Flow's own Copy/Share/Close, never anything inside the preview (4.6).

### `src/share/gift-flow.js` (new, ~70 lines)

Mounts the modal on `openShell`/`onEscape` from `shell.js`, wires `gift-form.js`'s `onChange` to:

1. update/withhold the displayed Gift_Link (`giftLink` from `birthday.js`) and enable/disable Copy and the Gift_Preview toggle (2.8, 3.1);
2. if the Gift_Preview is open, re-render it in place (4.3);
3. wire Copy/Share exactly as `mountSharePrompt` already does, reusing `copyText` from `link.js` unchanged (3.3, 3.4, 3.5).

```js
export function mountGiftFlow({ href, preference, onClose = () => {}, parent = document.body, navigator = globalThis.navigator, art = ART }) {
  const id = 'gift-flow';
  const form = giftFormControls({ id, onChange: update });
  const field = el('input', { type: 'text', readOnly: true, className: 'sd-link', 'aria-label': COPY.linkLabel, disabled: true });
  const copy = el('button', { type: 'button', text: COPY.copyLink, disabled: true });
  const previewToggle = el('button', { type: 'button', text: COPY.previewOpen, disabled: true });
  let preview = null; // mounted lazily, only while shown (4.1)
  let link = null;    // null while invalid (withheld; 2.4, 3.1)
  function update({ birthDate, name, messageId }) {
    link = birthDate ? giftLink(href, birthDate, name, messageId) : null;
    field.value = link ?? '';
    copy.disabled = previewToggle.disabled = !link;
    if (preview) renderPreview();
  }
  // ...showModal, focus the date field first (Requirement 2: date is required),
  // Copy/Share wired to copyText(link, ...) exactly as mountSharePrompt,
  // previewToggle opens/closes giftPreview() in place without moving focus
  // out of the dialog, Escape/close via onEscape + finish(onClose).
}
```

No value the Sender types is ever written anywhere but these in-memory variables and the DOM fields that mirror them — there is no `localStorage`/`sessionStorage`/`history`/`fetch` call anywhere in this module, which is the entire implementation of Requirement 3.7.

### Board wiring: deciding and placing the Day_Card

**Getting the Birth_Date to the board.** `src/scene/board-entry.js`'s `setupYearBoard` is the one mount point shared by the real game (`year-entry.js`) and every 2D-fallback/board-only path (`board-only.js`, used by both `fallback-entry.js` and `board-review.js`), so changing it once covers Requirement 9.10 ("works in the 2D fallback") for free. It already computes `birthday: birthdayFor(year)`; it gains one more line:

```js
const gift = giftFromSearch(location.search); // src/share/birthday.js
mount({ year, data, media, panel, send, preference, sound,
  birthday: birthdayFor(year), birthDate: gift?.year === year ? gift.birthDate : null,
  onShare, onExit });
```

**Deciding once (D9, Requirement 9.8).** `src/board/board.js`'s `render(state)` already tracks topic states via `state.topics[topic].state` (`'loading' | 'ready' | 'missing' | 'failed'`) and already calls `quiet.update(state)` before drawing, which synchronously schedules a quiet retry when a topic has just failed. A topic counts as **settled** the moment it is not still loading and not about to be quietly retried:

```js
const settled = (t) => t && (t.state === 'ready' || t.state === 'missing' || (t.state === 'failed' && !quiet.retrying));
```

`board.js` adds a one-way latch, `dayCardDecided = false`, checked once per `render()` call, after `quiet.update(state)`:

```js
if (!dayCardDecided && birthDate && state.indexed && ['music', 'movies', 'events'].every((t) => settled(state.topics[t]))) {
  dayCardDecided = true;
  try {
    const itemsByTopic = Object.fromEntries(['music', 'movies', 'events'].map((t) => [t, files.get(t)?.data?.artifacts ?? []]));
    const items = selectDayCardItems(birthDate, itemsByTopic);
    if (items.length) { dayCard = dayCardNode(items); scene.yearCard.parentElement.append(dayCard); drop(dayCard); }
  } catch (err) { report(err); } // 9.9: continue without it, no text to the Recipient
}
```

Because this runs once and `dayCardDecided` never resets, a topic that later recovers through `quiet.online()`'s one extra round (which can legitimately re-open a `'failed'` topic back to `'loading'` well after the first three settled) can never retroactively add, remove or reorder the card's items — exactly what 9.8 asks for. The same latch means an error while building the card (9.9) is caught once, reported through the existing `report()` helper already used elsewhere in `board.js`, and leaves `dayCard` absent with no further attempt.

`files.get(topic)?.data?.artifacts` reads the already-validated topic file `board.js` loaded for its pins (`loadFile`, `read-topic.js`'s cleaned `artifacts` array) — no new fetch, no new cache entry (Requirement 8.11, 11.2).

**Rendering.** `src/board/day-card.js` (new, board-side, ~35 lines), the same shape as the existing `src/board/birthday.js`:

```js
export function dayCardNode(items) {
  return el('div', { className: 'slot slot--day-card' },
    el('span', { className: 'tack tack--red', 'aria-hidden': 'true' }),
    el('div', { className: 'day-card paper' },
      el('h3', { className: 'day-card__head', text: BOARD_COPY.dayCardHeading }), // "Around the day you were born" (9.1)
      el('ul', { className: 'day-card__list' }, ...items.map(dayCardItem))));
}
function dayCardItem({ artifact, exact }) {
  return el('li', { className: 'day-card__item' },
    el('span', { className: 'day-card__title', text: displayTitle(artifact) }),   // textContent only (9.2)
    el('span', { className: 'day-card__date', text: shortDate(artifact.date) }),  // reuses artifacts/format.js (8.8)
    ...(exact ? [el('span', { className: 'day-card__exact', text: BOARD_COPY.dayCardExact })] : [])); // "on the day you were born" (8.9)
}
```

A plain `<h3>` + `<ul>`, no button, no `tabindex`, nothing an assistive-technology user can activate (9.3, 9.4). `displayTitle`/`shortDate` are reused from `src/artifacts/format.js`, the same functions the artifact panel and the pin faces already use, so the Day_Card's dates read exactly like every other date on the board (8.8) without a second date-formatting implementation.

**Placement and no-overlap (9.5, 9.6).** `day-card.js` joins `fit.js`'s `fixed` list exactly as the birthday cake card already does (`src/board/board.js`'s `createFit({ fixed: () => [scene.yearCard, scene.shareSlot, ...(cake ? [cake] : []), ...(dayCard ? [dayCard] : [])] })`), so the existing settle/lift logic that already keeps pins off the year card, the envelope and the cake card keeps them off the Day_Card too, with no change to `fit.js` or `settle.js` themselves. For its own position: in the wide layout, the existing cake card's seat is `--x: 4; --y: 37; --w: 16; --h: 28` (`src/board/birthday.css`), leaving the column from `y ≈ 65` down to the frame's bottom margin free in every pin count the data has (the same guarantee the board design already states for the cake card: "the left column's pin is lifted no higher than y = 58"). The design proposes the Day_Card take the seat directly below it, `--x: 4; --y: 66; --w: 16; --h: 26`, in the same left-gutter column, following the same CSS structure as `birthday.css`'s media queries (wide: its own seat; tall: a column in the year-card row's grid; phone: half that row). **The seat values are an estimate pending the owner's visual approval, not an approved seat.** Unlike the cake card's seat, the requirements and decisions (D1–D14) give none for the Day_Card. Two checks settle it, and both are named in the Testing Strategy: the browser suite's no-overlap check for 9.6 at 320×568, 390×844, 768×1024 and 1280×800, and the saved screenshots of the board with a Day_Card at those four sizes (Requirement 10.11). If either shows a collision or a poor look, the seat values change before merge.

**Skins.** The requirements ask only that the card be readable and non-overlapping, not that it be dressed in each decade skin's paper language the way the cake card is (`birthday-skins.css`). The design keeps the Day_Card to one plain, skin-neutral paper style (reusing the board's generic `.paper` token, the same base `background`/`box-shadow` every pin already uses before a skin re-dresses it), which is simpler and avoids six more skin-specific blocks for a card the requirements describe as purely informational (9.4). Like the seat, this look is part of what the screenshots in the Testing Strategy put in front of the owner for approval.

### Share_Check hook and `npm run test:share`

The Share_Check is two Kiro command hooks plus a small Node tool. The hooks only call the tool. Every decision lives in the tool, where it has unit tests (Requirement 13.13).

**`package.json`** (changed, +1 line in `scripts`):

```json
"test:share": "node --test \"tests/share/*.test.js\""
```

This is Node's own test runner, scoped to one directory, with no browser and no network (Requirements 13.7, 13.12). Every file in `tests/share/` is network-free: the dialog tests use `tests/share/fake-dom.js`, never a real `fetch`, and the new date, link and Day_Card tests are plain functions over plain data.

The glob `tests/share/*.test.js` matches only files that end in `.test.js` and sit directly in `tests/share/`. The helpers `tests/share/fake-dom.js`, `tests/share/pbt.js` and `tests/share/gen.js` do not end in `.test.js`, so neither this glob nor the `tests/**/*.test.js` glob of `npm test` runs them as tests. Node expands both globs itself (Node 22, `engines` in `package.json`), which is why the quotes in the script stay. `npm test` runs everything `test:share` runs, plus the rest of `tests/`.

**`.kiro/hooks/share-tests.json`** (new, committed, so every agent in a trusted checkout gets it with no per-user setup, Requirement 13.10):

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "Share edit noted",
      "trigger": "PostFileSave",
      "matcher": "(^|[\\\\/])src[\\\\/]share[\\\\/]",
      "action": { "type": "command", "command": "node tools/share-check.mjs note" }
    },
    {
      "name": "Share tests before stopping",
      "trigger": "Stop",
      "timeout": 30,
      "action": { "type": "command", "command": "node tools/share-check.mjs stop" }
    }
  ]
}
```

`PostFileSave` alone covers `fs_write` edits and new files, because the engine fires `PostFileCreate` and then `PostFileSave` when a write creates a file, so no second `PostFileCreate` hook is needed. `"timeout": 30` is the hook timeout in seconds (the default is 60) and is the 30 s of Requirement 13.8. The JSON written here is the Kiro hook shape `{ version, hooks: [{ name, trigger, matcher, action }] }` with `timeout` as a field of the hook object. The owner specified that placement, and the schema was not available to check it here, so the unit test below asserts the file as written.

The regular expression in the JSON, once the JSON string escapes are undone, is `(^|[\\/])src[\\/]share[\\/]`. It means: the start of the path or a path separator (`/` or `\`), then `src`, a separator, `share`, a separator. Checked by hand against absolute paths, which is what the hook receives:

| Path | Matches? | Why |
|---|---|---|
| `/work/dial-a-year/src/share/birthday.js` | yes | `/src/share/` appears |
| `C:\work\dial-a-year\src\share\link.js` | yes | the pattern accepts `\` too |
| `/work/dial-a-year/tests/share/birthday.test.js` | no | `src/share/` never occurs in `tests/share/` |
| `/work/dial-a-year/src/shared/x.js` | no | after `src/share` comes `d`, not a separator |
| `/work/dial-a-year/docs/share.md` | no | no `src` segment |
| `/work/dial-a-year/app/main/share/gift.css` | no | the `share` folder here has no `src` before it |

The matcher is a cheap first filter, not the decision. A checkout that sits inside a folder named `src/share` (for example `/home/u/src/share/dial-a-year/tests/x.js`) would match it, so `note` makes the real decision in the tool: it makes the path relative to the `cwd` in the hook input and requires that the relative path start with `src/share/`. A unit test checks the regular expression from the JSON file itself against the paths in the table, so the table cannot drift from the file.

**What the hook runtime does (confirmed).** The owner tested these facts with Kiro CLI 3.6.0 in a throwaway worktree, and the source agrees. Behaviour in the Kiro IDE build, or in a later CLI version, should be rechecked when upgrading.

| Fact | Consequence for the design |
|---|---|
| A `PostFileSave` command hook fires on the agent's own `fs_write`, including a write that creates a new file (the engine fires `PostFileCreate`, then `PostFileSave`). | One `PostFileSave` hook sees every `fs_write` edit and every new file written that way. Other edit tools are untested (see "Notes for review"). |
| It receives JSON on stdin: `{"session_id", "hook_event_name", "cwd", "file_path"}`, with `file_path` absolute. | `note` can name the session and make the path relative to `cwd`. |
| For `PostFileSave`, `PostFileCreate` and `PostToolUse`, no exit code has any effect, and neither stdout nor stderr reaches the model. | The edit hook cannot report test results, so it only records that the session edited share code, and says nothing. |
| A `Stop` command hook receives `{"session_id", "hook_event_name", "cwd"}` on stdin. Exit 1 keeps the agent working and passes stderr to it as the reason. Exit 0 lets it stop. Kiro CLI 3.6.0 runs a `Stop` hook once per turn, so the hook can keep the agent working only once per turn. | The failing test names and seed go to stderr with exit 1. The 3-failure guard (Requirement 13.5) is the tool's own, not the runtime's, and it counts across turns. |
| Hook commands run with the session's root folder as `cwd`, hooks load at session start, and a hook times out after 60 s unless it sets `timeout`. | The relative command `node tools/share-check.mjs …` resolves. A hook that lands during a session takes effect only in the next session. The Stop hook sets `"timeout": 30`. |

The hook runs only in a trusted workspace (Requirement 13.11). Two things were not part of the owner's test and stay open: whether the agent's other file-editing tools (`str_replace`, `fs_append`) also fire `PostFileSave`, and whether a runtime may cap how many times a `Stop` hook can keep an agent working. See "Notes for review".

**`tools/share-check-rules.mjs` and `tools/share-check.mjs`** (new). The repository already splits tools this way (`tools/media-rules.mjs` with `tools/mirror-media.mjs`, `tools/photo-year-rules.mjs` with `tools/fix-photo-years.mjs`). The rules module holds all logic as exported functions with injected dependencies. The CLI file is about 20 lines.

```js
// tools/share-check-rules.mjs
export const SHARE_TEST_GLOBS = ['tests/share/*.test.js']; // same as the test:share script (a test checks this)
export const MAX_BLOCKS = 3;          // failed stops that keep the agent working (13.5)
export const TEST_BUDGET_MS = 25_000; // the runner is killed here; the hook timeout is 30 s (13.8)
export const STALE_MS = 12 * 60 * 60 * 1000;

export function parseInput(text)                        // -> { sessionId, cwd, filePath } | null, never throws
export function isShareFile(filePath, cwd)              // -> boolean
export function note(text, { tmpDir, now })             // -> 0 always; records the session
export async function stop(text, { tmpDir, now, runTests, stderr }) // -> 0 | 1 (the exit code)
export function parseFailures(output)                   // -> { names: string[], seeds: string[], counterexamples: string[] }
export function runShareTests({ cwd, timeoutMs, spawn }) // -> Promise<{ code, output, timedOut }>
```

```js
// tools/share-check.mjs (the whole CLI)
const [mode] = process.argv.slice(2);
const text = await readStdin();                                    // '' when stdin is a TTY or closed
const deps = { tmpDir: os.tmpdir(), now: Date.now, runTests: runShareTests, stderr: process.stderr };
try {
  process.exitCode = mode === 'note' ? note(text, deps) : mode === 'stop' ? await stop(text, deps) : 0;
} catch (err) {
  process.stderr.write(`share-check: internal error, not blocking: ${err.message}\n`);
  process.exitCode = 0;                                            // the check never blocks on its own bug
}
```

**What `note` does.** It reads the stdin JSON and ignores the call (exit 0, nothing written) when the input is empty, is not JSON, is not an object, or has no usable `session_id`. Otherwise it decides whether the file counts:

1. Convert `\` to `/`, lower-case a Windows drive letter, and run `path.posix.normalize`, so `C:\work\dial-a-year\src\share\a.js` and `c:/work/dial-a-year/src/share/a.js` read the same.
2. When `cwd` is given, the file counts only if the path is inside `cwd` and the relative path starts with `src/share/`. A path outside `cwd`, or a `..` that climbs out of `src/share/`, does not count. When `cwd` is missing, the tool falls back to the hook matcher's own pattern.
3. `tests/share/…`, `src/shared/…`, `docs/share.md` and `app/main/share/…` do not count (Requirement 13.6).

When the file counts, `note` writes one small JSON file for the session under `<os.tmpdir()>/dial-a-year-share-check/`, outside the workspace, so no file tracked by git changes (Requirement 13.9): `{ "session": "<id>", "at": <ms>, "blocks": 0 }`. If the session already has a note, `note` keeps its `blocks` counter and only refreshes `at`, so edits made between two failed stops do not reset the guard. The write goes to a temporary name and is then renamed, so a reader never sees half a file. `note` also deletes notes in that folder that are older than `STALE_MS`, best effort.

**One file per session, and a safe name.** The file is `<name>.json`, where `<name>` is the session id when it matches `^[A-Za-z0-9_-]{1,64}$` and `h-` plus the first 32 hex characters of its SHA-256 otherwise. A session id with `/`, `..`, spaces, a NUL byte or 500 characters therefore cannot escape the folder or fail to open. Two sessions editing the same workspace write different files and never see each other's note. One limit stays: if session B leaves a half-finished edit in `src/share/`, session A's test run can fail because of it.

**What `stop` does**, in this order. Every step that fails because of the tool itself ends in exit 0, so the check never traps an agent for its own fault.

1. No usable `session_id`, no note for the session (Requirement 13.4), an unreadable or corrupt note (deleted), or a note older than `STALE_MS` (deleted): exit 0 at once, without running tests.
2. The note's `blocks` is already `MAX_BLOCKS` (3): delete the note and exit 0 without running tests. The agent has been kept working by 3 failed stops in a row, so the next stop is let through.
3. Otherwise run the share tests with `runTests({ cwd, timeoutMs: TEST_BUDGET_MS })`, where `cwd` is the input's `cwd` or `process.cwd()`.
4. **Pass** (exit code 0, not timed out): delete the note and exit 0 (Requirement 13.3). The counter goes with the note, so it resets.
5. **Fail**: add 1 to `blocks`, write the note back, write the report to stderr and exit 1, so the agent keeps working and sees why (Requirement 13.2). A runner that throws (for example `node` could not start) is a failure too, with the message as the reason. It counts toward the 3, so an environment problem the agent cannot fix still ends.

With the guard, the agent is blocked at most 3 times per edit, and a 4th stop is let through.

**Bounded test run.** `runShareTests` spawns `process.execPath` with `['--test', '--test-reporter=tap', ...SHARE_TEST_GLOBS]`, no shell, with `cwd` set to the session root, no browser and no network. These are the tests `npm run test:share` runs. A unit test reads the `test:share` script from `package.json` and fails if its globs differ from `SHARE_TEST_GLOBS`. On POSIX the child starts in its own process group, so that at `TEST_BUDGET_MS` (25 s) the runner and the per-file test processes it spawned are all killed with `SIGKILL`. On Windows `child.kill()` is used. The result is then `{ timedOut: true }`, and the report says `share tests timed out after 25 s; run npm run test:share and look for the slow test`. The 5 s left under the 30 s hook timeout cover process start and writing the report. Output is capped at the last 200 KB.

**Extracting failing test names and the seed.** `parseFailures` reads the runner's combined output. TAP is requested because its failure lines are stable: `not ok <n> - <name>`, indented by depth, with `# SKIP` and `# TODO` lines ignored. A failing parent suite also prints `not ok`, so only the deepest failures are kept: an entry is dropped when the next failing line is indented further. If a later Node version has no TAP reporter, the parser also reads the spec reporter's `✖ <name> (<n>ms)` lines. When no failing name can be read from either format, the report falls back to the last 40 lines of output, capped at 4,000 characters.

The seed comes from `tests/share/pbt.js`. A failed property throws an error whose message contains one marker line, `PBT_FAIL seed=<integer> case=<i>/<n> property=<json> input=<json>`, plus `Reproduce: PBT_SEED=<integer> npm run test:share`. The marker is in the thrown message, so it appears in the `error:` field of TAP and in the spec reporter's output without depending on how a reporter shows a test file's stderr. `parseFailures` reads every `PBT_FAIL seed=(-?\d+)` in the output and keeps each distinct seed with the rest of its line, cut at 300 characters, as the counterexample. It does not parse `property=` or `input=`, because a reporter may re-quote them.

The report written to stderr has this shape (at most 20 names, each cut at 200 characters):

```
share-check: the share tests failed (stop 1 of 3 allowed). Fix them, then finish again.
failing tests:
  - Property 1: Birth_Date round trip through a Gift_Link
  - giftFromSearch ignores a born= from another year
reproduce a property failure: PBT_SEED=1234 npm run test:share
  counterexample: input=["2000-02-29","Zoë",3] …
```

**Tests for the tool** live in `tests/share/share-check.test.js` (not in this repository). The existing layout puts a tool's tests in the folder of the area it serves (`tests/site/` tests `tools/build-site.mjs`), and this tool serves the share code. The file matches the `test:share` glob and the `tests/**/*.test.js` glob, so both `npm run test:share` and `npm test` run it (Requirement 13.12). It uses `fs.mkdtempSync` for an injected `tmpDir` and a fake `runTests` that returns canned `{ code, output, timedOut }`, so no real test run, browser or network is needed (Requirement 13.13). It also reads `.kiro/hooks/share-tests.json` and asserts both hooks, the triggers, the commands, `"timeout": 30` on the Stop hook, and the matcher against the path table above. Its cases:

- `note`: empty, whitespace, non-JSON, a JSON array and a missing `session_id` write nothing and return 0. A file under `src/share/` writes one note. `tests/share/x.test.js`, `src/shared/x.js`, `docs/share.md` and an absolute path outside `cwd` write nothing. Windows separators and a drive-letter case difference give the same answer as POSIX. A path with `..` segments is normalised before the check.
- Session ids: `../../etc/passwd`, `a b`, a 500-character id and an id with a NUL byte stay inside the temporary folder (the test lists the folder and checks every entry), and two different unsafe ids never share a file.
- `stop`: no note returns 0 and `runTests` is not called. A passing run deletes the note. A failing run returns 1, writes the names and the seed to the fake stderr, and keeps the note with `blocks` 1. Three failures in a row return 1, 1, 1, and the fourth stop returns 0 with the note deleted and `runTests` called 3 times. A pass between failures resets the counter. A note older than `STALE_MS` is ignored and deleted. A runner that throws, and a runner that reports `timedOut`, are failures that count and say `timed out`. A corrupt note file returns 0.
- Concurrent sessions: a note for session A does not make session B's `stop` run tests or block.
- `parseFailures`: TAP output with nested failures keeps only the leaf, `# SKIP` lines are ignored, spec-reporter output is read, two different seeds are both kept, and output with no recognisable failure falls back to the tail.
- `runShareTests` with a fake `spawn`: it is called with `process.execPath`, `--test`, the TAP reporter and the globs, and a child that never exits is killed at the budget (the test uses a short `timeoutMs`).
- Drift guard: `SHARE_TEST_GLOBS` equals the globs in the `test:share` script.

**Rollout.** Kiro loads hooks at session start, so `.kiro/hooks/share-tests.json` takes effect only in a session started after it lands, and only in a trusted workspace. The Share_Docs say so (Requirement 13.11), and says the check was tested with Kiro CLI 3.6.0. `npm run test:share` stays the by-hand command at any time, in every session (Requirement 13.12).

## Data Models

```ts
// A validated Birth_Date is always a 'YYYY-MM-DD' string that has already
// passed isRealDate and the year == `year` check; nothing downstream of
// birthDateFromHash/giftFromSearch re-validates it.
type BirthDate = string; // 'YYYY-MM-DD'

// What birthday.js already returns, unchanged, plus one new optional field.
interface Birthday {
  year: number;
  name: string | null;
  message: string | null;
}
interface Gift extends Birthday {
  birthDate: BirthDate | null; // null when born= was absent, malformed, or mismatched
}

// day-card.js's input: that year's own already-loaded, already-validated
// artifacts (read-topic.js's cleaned shape), keyed by the three topics
// that can carry a full date.
interface DayCardInput {
  music: Artifact[];
  movies: Artifact[];
  events: Artifact[];
}
// Artifact (backend/schema/topic.schema.json, as cleaned by read-topic.js):
//   { id, category, title, summary, quality, date?: 'YYYY'|'YYYY-MM'|'YYYY-MM-DD', ...other optional fields }
// Only artifacts whose `date` is a full 10-character 'YYYY-MM-DD' can
// qualify (8.2); the schema's own maximum is 50 artifacts per topic file,
// 150 across the three topics this feature reads (8.14).

// day-card.js's output: nearest first, at most 3.
interface DayCardSelection {
  artifact: Artifact;
  topic: 'music' | 'movies' | 'events';
  exact: boolean; // Day_Distance === 0
}
```

No new persisted shape anywhere: `BirthDate` lives only in the URL and in the Gift_Flow's in-memory form state (never storage, never history state — Requirement 3.7, 5.5); `DayCardSelection` lives only in `board.js`'s closure between the moment it is decided and the moment the board unmounts (never cached, never recomputed).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The date logic, the link encoding/decoding and the Day_Card selection are all pure functions over a large, well-structured input space (calendar dates, URL query strings, lists of dated artifacts), which is exactly where property-based testing earns its cost; the dialog, board-wiring and copy behaviour above them are concrete, example-shaped facts about one fixed scenario each (a button exists, a line reads a certain way, a sequence of clicks ends in a certain state) and are covered by unit and browser tests in the Testing Strategy section instead.

### Property 1: Birth_Date round trip through a Gift_Link

*For all* valid birth dates (year 1940–2025, a real calendar date for that year), names `cleanName` accepts, and message ids on the fixed list (or no name / no message), decoding the query string of `giftLink(href, birthDate, name, messageId)` with `giftFromSearch` returns a `Gift` whose `year`, `birthDate`, `name` and `message` equal the inputs that were encoded.

**Validates: Requirements 2.7, 3.1, 3.2, 12.6**

### Property 2: Invalid Birth_Date is always rejected, never silently fixed

*For all* generated strings that are empty, not shaped like `YYYY-MM-DD`, shaped correctly but not a real calendar date (month 0 or 13, day 0, day 30 in April, 29 February in a non-leap year), or a real date whose year falls outside 1940–2025, the Gift_Flow's date validation rejects the value (withholds the Gift_Link) and `isRealDate`/`birthDateFromHash` never return a "corrected" neighbouring date (never 28 February or 1 March for a rejected 29 February). This is owner decision D5.

**Validates: Requirements 2.4, 6.3, 6.4**

### Property 3: The leap-year rule matches an independent calendar reference

*For all* generated years from 1940 to 2025 and every month/day pair including 29 February in ordinary leap years, non-leap years, and the century exceptions (1944, 1999, 1950, 2000 and any other century year the range covers), `isRealDate`'s verdict agrees with a second calendar routine written independently inside the test file (not `isRealDate` called twice, and not a thin wrapper around it) — for example, a routine built on `Date.UTC` round-tripping (constructing the date and checking that `getUTCFullYear`/`getUTCMonth`/`getUTCDate` echo the inputs unchanged) as a genuinely different implementation path.

**Validates: Requirements 6.4, 6.5, 12.7**

### Property 4: A year mismatch between `born=` and `year=` always drops only the Birth_Date

*For all* generated pairs of a `year` URL parameter and a `born` value whose own year differs from it (including when `born` is otherwise perfectly valid), `birthDateFromHash`/`giftFromSearch` return `birthDate: null`, while `year`, `name` and `message` are read exactly as `birthdayFromSearch` would read them with no `born` parameter at all. This is owner decision D3.

**Validates: Requirements 6.1, 6.6**

### Property 5: A tampered or malformed Birth_Date never changes how the rest of the link reads

*For all* generated Gift_Links corrupted in exactly one of these ways — a digit of `born` changed, `born` dropped, `born` duplicated with a second (possibly different) value, `born` padded with extra characters or spaces, `born` replaced with non-ASCII or control characters, or `born` mismatched against `year` — decoding the corrupted link with `giftFromSearch` returns the same `{ year, name, message }` that decoding the same link **with the `born` parameter removed entirely** would return, and `birthDate` is `null`. No other parameter's reading is ever affected by a bad `born`. This is owner decision D4.

**Validates: Requirements 6.2, 6.6, 6.7, 6.8, 7.3**

### Property 6: Decoding never throws, for any query string

*For all* generated strings used as a URL query string — arbitrary length (including very long strings), arbitrary Unicode codepoints, malformed percent-encoding, repeated or duplicated keys, and strings built by randomly mutating a real Gift_Link — `giftFromSearch`, `birthdayFromSearch`, `birthDateFromHash` and `urlWithYear` all return a value (never a thrown exception), and whenever a `birthDate` is returned it independently re-validates as a real calendar date whose year equals the returned `year`.

**Validates: Requirements 6.11, 12.8**

### Property 7: Dropping or changing the year drops the Birth_Date with the rest of the birthday params

*For all* generated hrefs carrying any subset of `year`/`for`/`msg`/`bday`/`born` and any target year (including `null`, meaning "leave the year"), `urlWithYear(href, year)` either keeps all of `for`/`msg`/`bday`/`born` together (when the target year equals the href's current year) or drops all of them together (in every other case) — `born` is never kept while another one of the four is dropped, or vice versa.

**Validates: Requirements 6.10, 7.4**

### Property 8: Day_Distance is a whole number of calendar days, independent of time zone

*For all* generated pairs of `YYYY-MM-DD` strings, `dayDistance(a, b)` returns a non-negative integer equal to the absolute difference in days between the two dates on the proleptic Gregorian calendar, and this value does not change when the same pair is computed while the process's local time zone is forced to a different offset (the function reads no local-time API).

**Validates: Requirements 8.4, 12.9**

### Property 9: Day_Card selection — window, ordering, cap and exact-match flag

*For all* generated sets of up to 50 artifacts per topic (`music`, `movies`, `events` — including empty sets for one or more topics, and artifacts whose `date` is `undefined`, a bare year, or a year-month) and a generated valid Birth_Date, `selectDayCardItems(birthDate, itemsByTopic)`:

- returns only artifacts whose `date` is a full `YYYY-MM-DD` string and whose `dayDistance` from `birthDate` is 14 or less;
- returns at most 3 items, and whenever more than 3 qualify, the 3 returned are exactly the 3 with the smallest `dayDistance` under the tie-break order nearer-first, then earlier calendar date, then `music` before `movies` before `events`, then the artifact's original position in its topic's array;
- flags an item `exact: true` if and only if its `dayDistance` is 0;
- returns the same array, in the same order, when called again with the same `birthDate` and the same `itemsByTopic` (determinism).

**Validates: Requirements 8.1, 8.2, 8.3, 8.5, 8.6, 8.7, 8.9, 8.10, 8.12, 8.13, 12.9**

### Property 10: Rapid repeated Copy presses announce once each and never change the link

*For all* generated sequences of 1 to 50 Copy-button presses in quick succession (no two presses separated by more than a few milliseconds of simulated time), the Gift_Flow's status region announces exactly one result per press (never fewer, never a stale result overwritten silently with no new announcement) and the displayed Gift_Link field's value is unchanged from the first press to the last.

**Validates: Requirements 3.3, 11.3**

### Property 11: Repeated Gift_Action activation never produces more than one Gift_Flow

*For all* generated sequences of Gift_Action activations fired while a previous Gift_Flow is still open or still mid-close-animation, the document contains at most one Gift_Flow dialog node at any point during the sequence.

**Validates: Requirements 1.8**

### Reflection: removing redundant properties

Several acceptance criteria that look separate in the requirements collapse into one property above, because one already implies the other given how `day-card.js` and the link functions are built:

- 8.1 ("only music/movies/events"), 8.2 ("only full dates"), 8.5 ("only the birth year's own data"), 8.7 ("cap of 3, no per-topic quota"), 8.10 ("empty result when nothing qualifies") and 8.12 ("missing/failed topic: build from the rest") are all branches or edge-case inputs of the single selection function in Property 9, not independent behaviours — a generator that includes empty topic arrays, short-form dates, and more than 3 qualifying items already exercises every one of them.
- 6.2 ("wrong format"), 6.3 ("unreal date"), 6.4/6.5 (the leap boundary), 6.6 ("year mismatch") and 6.7 ("repeated/empty/padded/oversized") are all specific shapes of "a tampered `born=`," already covered by Property 5's corruption generator; Property 2 and Property 3 restate the leap-year boundary specifically because it is the one case worth a dedicated, independently-written reference rather than relying on the corruption generator to happen to produce it often enough.
- 6.1 ("the board for that year only") is the same fact as Property 4 stated from the board's point of view rather than the parser's: once `birthDate` is `null` for a year mismatch, "the board gets nothing" follows with no separate behaviour to test.
- 3.1/3.2 ("link shown, built in this shape") add nothing beyond Property 1's round trip: if decoding the built link gives back the exact inputs, the link was built in the required shape by construction.

## Error Handling

| Situation | Where caught | Behaviour |
|---|---|---|
| Birth_Date empty, unreal, 29 Feb in a non-leap year, or outside 1940–2025 | `gift-form.js`, on `input`/`change` | Text error shown, linked to the date field (`aria-describedby`); Gift_Link withheld; no other field is touched (2.4). |
| `born=` wrong shape, repeated, empty, padded, or oversized | `date.js` `birthDateFromHash` | `null`; the rest of the link (`year`, `for`, `msg`, `bday`) reads exactly as without `born=` (6.2, 6.7, 6.8). |
| `born=`'s year ≠ `year=` | `date.js` `birthDateFromHash` | `null`, same fallback as above (6.6, D3). |
| 29 February with a non-leap `born=` year | `date.js` `isRealDate` | `null`; never remapped to 28 Feb or 1 Mar (6.4, D5). |
| `year=` itself not accepted by the dial | existing `yearFromSearch` (unchanged) | Existing bad-link landing; `birthDateFromHash` is never even reached, since `giftFromSearch` short-circuits on `birthdayFromSearch` returning `null` first (6.9). |
| Any query string, including adversarial ones | `date.js`, `birthday.js`, `link.js` | Every function returns a value; none throws (6.11, 12.8). |
| Clipboard API and select-fallback both fail | `gift-flow.js`, reusing `copyText` | Status announces "Unable to copy. Select and copy the link."; the link field is selected (3.4 — unchanged from the existing `copyText` behaviour `mountSharePrompt` already relies on). |
| Building the Day_Card throws | `board.js`, around the one-shot decision | Caught, reported through the existing `report()` helper (`globalThis.reportError` or `console.error`); the board continues with no Day_Card and no text to the Recipient; the one-way latch (`dayCardDecided`) means it is never retried (9.9). |
| One or two of music/movies/events missing or failed | `board.js` → `day-card.js` | The missing topic's array is simply empty (`files.get(topic)?.data?.artifacts ?? []`); `selectDayCardItems` builds from whatever remains with no special-casing (8.12). |
| No item within the 14-day window | `day-card.js` → `board.js` | `selectDayCardItems` returns `[]`; `board.js` appends no node at all — no empty frame, no gap, no "no data" text (8.10). |
| Gift_Flow itself fails to open (an error inside `mountGiftFlow`) | `scene.js`/`flow.js`'s `onGift` | Caught at the call site; the Title_Card's existing three buttons stay usable; reported through the existing error path (11.5). |

Every row above is a concrete, already-named failure mode rather than a generic `try/catch` wrapped around unrelated code — in particular, the Day_Card's one `try/catch` wraps only the few lines that build and insert the card, not the rest of `render()`, so a Day_Card failure can never mask or suppress a pin-loading failure or vice versa.

## Copy, privacy wording and docs changes

Every new visible string gets a row in the Copy_Table (Requirement 14.7). The same file also holds the `src/` copy keyed by those ids, so the strings and the table are checked against each other.

### How the copy table is keyed

The copy tables use ids of the form `<KIND>_<AREA>_<NN>` (`TXT_ENTRY_01`, `BTN_ENTRY_02`, `BTN_SHARE_01`), and a few named ids (`TXT_SHARE_OK`, `TXT_BDAY_CARD`, `LBL_SHARE_NAME`). The title card rows are in the title-card table and use the area `ENTRY`. Reading the file again before writing this: `TXT_ENTRY_01` to `TXT_ENTRY_04` and `BTN_ENTRY_01` to `BTN_ENTRY_02` are the only `ENTRY` ids anywhere in the repository, so `BTN_ENTRY_03` and `TXT_ENTRY_05` are the next free ids, and nothing uses `BTN_ENTRY_04` or later.

- **Gift_Action and Gift_Flow strings** are keyed `BTN_ENTRY_nn` and `TXT_ENTRY_nn`, continuing from the free ids, because the flow opens from the title card and Requirement 14.7 names these ids. Their rows go in the title-card table, after `BTN_ENTRY_02`.
- **Day_Card strings** are board strings, not title card strings, so they follow the board birthday card's precedent, `TXT_BDAY_CARD` (board table): area `BDAY`, with a `DAY` word and a number, `TXT_BDAY_DAY_01` and `TXT_BDAY_DAY_02`. Their rows go in the board table, after `TXT_BDAY_CARD`. Neither id exists today.
- **Strings the flow shares with the postcard keep their ids and get no new row**: `BTN_SHARE_01` (Copy Invitation Link), `BTN_SHARE_02` (Share…), `TXT_SHARE_OK`, `TXT_SHARE_FAIL`, `LBL_SHARE_NAME` (the name label), and the invitation lines `TXT_INVITE_*` and `OP_BDAY_01` that the Gift_Preview shows through `invitation()`.

Each row has four cells, and the copy cell is in backticks, because the existing tests read the table with the pattern ``\| `ID` \| [^|]+ \| `([^`]+)` \|`` (`tests/entrance/title-card.test.js`, `tests/boot/loading-markup.test.js`). A surface cell therefore never contains a `|`.

### New visible strings

| Id | Text | Where it is used | Source file for the string |
|---|---|---|---|
| `BTN_ENTRY_03` | `Gift a birth year` | The Gift_Action button on the Title_Card, in both the WebGL entrance and the 2D fallback | `src/entrance/copy.js`, read by `src/entrance/title-card.js` |
| `TXT_ENTRY_05` | `Gift a birth year` | The Gift_Flow dialog's heading, and its accessible name | `src/share/copy.js` (`giftTitle`) |
| `TXT_ENTRY_06` | `Birth date` | Label of the date field | `src/share/copy.js` (`giftDateLabel`) |
| `TXT_ENTRY_07` | `Enter a birth date between 1940 and 2025.` | Date error: the field is empty | `src/share/copy.js` (`giftDateEmpty`) |
| `TXT_ENTRY_08` | `That date is not on the calendar. Use a year from 1940 to 2025.` | Date error: not a real date, including 29 February in a non-leap year | `src/share/copy.js` (`giftDateUnreal`) |
| `TXT_ENTRY_09` | `The year must be from 1940 to 2025.` | Date error: a real date in a year outside the dial's range | `src/share/copy.js` (`giftDateRange`) |
| `TXT_ENTRY_10` | `Their name and birth date are in the link. Anyone with the link can see them.` | The privacy line, linked to the name and date fields (5.1, 5.2) | `src/share/copy.js` (`giftPrivacy`) |
| `BTN_ENTRY_04` | `Preview Invitation` | Opens the Gift_Preview | `src/share/copy.js` (`previewOpen`) |
| `BTN_ENTRY_05` | `Close Preview` | Closes the Gift_Preview and returns to the form | `src/share/copy.js` (`previewClose`) |
| `TXT_ENTRY_11` | `How the invitation will look` | The accessible name of the preview region (not drawn on screen) | `src/share/copy.js` (`giftPreviewLabel`) |
| `TXT_BDAY_DAY_01` | `Around the day you were born` | The Day_Card heading on the Recipient_Board | `src/board/copy.js` (`dayCardHeading`) |
| `TXT_BDAY_DAY_02` | `on the day you were born` | Beside a Day_Card item that is an Exact_Match | `src/board/copy.js` (`dayCardExact`) |

The three date errors each name their own problem and the supported years (Requirement 2.4). The form picks between `TXT_ENTRY_07` and `TXT_ENTRY_08` from the date input's `validity.badInput`, which is true for a value the browser could not turn into a date, and picks `TXT_ENTRY_09` when the value is a real date outside 1940 to 2025. The Gift_Flow's Close button reuses the existing `close` string (`Close`), which has no row in the table today. That gap predates this feature and is left alone.

**Changes in `src/`.** `src/entrance/copy.js` gains `BTN_ENTRY_03: 'Gift a birth year'`, after `BTN_ENTRY_02`, in the same id-keyed form. `src/share/copy.js` gains the camel-case keys in the table above, each with its id in a comment, the way its birthday strings already carry theirs (`// TXT_SHARE_PRIVACY`). `src/board/copy.js` gains `dayCardHeading` and `dayCardExact` the same way.

**Tests for the table.** `tests/entrance/title-card.test.js` adds `BTN_ENTRY_03` to its `LINES` list, so the button text is checked against its title-card row character for character. A new `tests/share/gift-copy.test.js` (not in this repository) reads the same table with the same row pattern and checks every `src/share/copy.js` gift string and both `src/board/copy.js` Day_Card strings against their rows. It also fails if one of the ids in the table above is missing from the table or appears twice.

### Privacy wording

**`src/settings/credits-text.js`**, the Privacy list, last item. It replaces the line that today reads "A birthday link holds the name you typed. It sits in the link itself, so anyone you send the link to can read it." The new text is exactly the wording of Requirement 5.3:

```
A birthday link holds the name and the chosen message, and a gift link from the title card also holds the birth date. They sit in the link itself, so anyone you send it to can read them.
```

A link made from the board's share postcard carries no birth date, so the birth date clause applies only to gift links made from the title card. The sentence names the chosen message as well as the name, because a birthday link carries `msg` as well as `for`. `tests/settings/credits-section.test.js` keeps its word checks and gains one `assert.equal` of this item's text against the sentence above (Requirement 14.6). The same sentence, character for character, is the text the Share_Docs use where they say what a link holds (5.4).

**The share postcard's own privacy line (5.7)** is unchanged. `TXT_SHARE_PRIVACY` (`The name is in the link. Anyone with the link can see it.`) is shown only when Birthday is ticked, which is the only time the postcard's link carries a personal detail, and the postcard gets no Birth_Date field (D6, D8).

### Share_Docs

It gains four things:

1. A row in the URL-rules table for `born`: `YYYY-MM-DD`, kept only while `year` stays the same, dropped with `for`, `msg` and `bday` when the year changes or the link is bad (5.4, 14.5).
2. A "Gift flow" section describing the Gift_Action, the Gift_Flow, the Gift_Preview, the fallback rules of Requirement 6, the 14-day Window, the ranking and the Day_Card. It states that the Birth_Date is read only from the URL, drawn as text, and never stored, logged, put in history state or sent (5.4, 14.3).
3. The privacy sentence above, in the "what a link holds" statement, and the postcard's privacy line.
4. A "Share check" section: the two hooks, `npm run test:share` by hand, the sentence that Kiro loads hooks at session start so a new hook takes effect in the next session, the sentence that it runs only in a trusted workspace, and the version note (tested with Kiro CLI 3.6.0; recheck on upgrade) (13.11).

**The coverage sentence (Requirement 14.4)**, final wording, with the facts the owner gave:

> With the `data/` folder as it is in this build, 91.0% of birth dates from 1940 to 2025 get a Day_Card: the owner measured it on 25 November 2026, when `data/` had last changed on 20 November 2026 (commit 76dca02), by taking every birth date from 1940-01-01 to 2025-12-31 (31,412 dates) and counting a Day_Card whenever at least one full `YYYY-MM-DD` item in `music.json`, `movies.json` or `events.json` lies within 14 days either side of the date, the card then showing at most 3 of those items.

This criterion needs no new tool, script or test, so the sentence is documentation only.

## Performance and resource notes

- **No new network request.** `date.js`, `day-card.js` and `link.js`/`birthday.js` are pure functions over data already in memory. `day-card.js` reads `files.get(topic)?.data?.artifacts`, the same topic files `board.js` already fetched for its pins — nothing is fetched twice, and nothing is fetched earlier than the board already fetches it today (8.11, 11.2).
- **Gift_Flow opens fast with no network.** `mountGiftFlow` loads no module, image or font beyond what the entrance/fallback page already has in memory (the same `shell.js`, `objects.js`, `copy.js` the existing share dialogs already pulled in) — opening it is DOM construction plus one `showModal()` call, well inside the 300 ms bound (11.1).
- **No continuous timer or frame loop.** Neither the Gift_Flow nor the Day_Card registers a `requestAnimationFrame` or `setInterval`; the only motion either uses is the existing one-shot Web Animations calls already in `arrival.js`/`shell.js` (`animate(...)`, fire-and-forget), which is what "a single transition" means for the Day_Card's entrance (9.11, 11.6).
- **No growth from repeated use.** Opening and closing Gift_Flow 50 times must leave `document`/`window` listener counts and node counts unchanged (11.4); because `mountGiftFlow` is built on `openShell`/`finish()`, the same teardown (`node.close(); node.remove();`) every other S08 dialog already relies on, and every listener it adds is added to the dialog node itself (which is removed, not to `document`/`window`), this follows the existing, already-tested pattern rather than introducing a new lifecycle to get right. The unit test for this (11.4) runs on `tests/share/fake-dom.js`'s existing `walk` helper and a counting stand-in the test supplies for `document`/`window` listeners, exactly as specified — no new test infrastructure.
- **The Day_Card selection is cheap by construction.** `selectDayCardItems` is one pass to filter plus one `Array.prototype.sort` over at most 150 artifacts (the schema's 50-per-topic cap across 3 topics) and a `slice(0, 3)` — comfortably inside the 10 ms bound on Node (8.14), with no DOM, no I/O and no allocation beyond the small candidate array.
- **Memory.** `dayCardDecided` and the selection result (`dayCard`, the DOM node) live in `board.js`'s existing per-year closure and are torn down exactly when the rest of the board is — `dispose()` already removes `scene.root`, which contains the Day_Card node, so there is nothing extra to clean up.

## Accessibility and responsive approach

- **Gift_Flow is a fourth S08 dialog, not a new accessibility surface.** Built on `openShell` (`src/share/shell.js`), it inherits: a native modal `<dialog>` (focus containment and background inertness are the browser's job, as for the other three dialogs), `onEscape` routed to a close handler, `stopPropagation` on `keydown` so keys never reach the room (10.1, 10.2), and the shared reduced-motion fade timings (`timingFor(reduced)`, 10.7). The one new control that needs its own focus story is the native `<input type="date">`, which is reachable and operable by keyboard exactly like any other input — no custom widget to make accessible.
- **Keyboard and touch.** Every Gift_Flow control is a native `<input>`, `<button>` or radio `<label>` (via the shared `message-picker.js`/`name-field.js` helpers), so Tab order, Enter/Space activation and arrow-key radio navigation are all native behaviour, matching the existing postcard's message picker exactly (10.3). Touch targets reuse the postcard's existing 44–48 px control heights (`.sd-bday-toggle`, `.sd-stamp-btn`, `.en-enter`/`.en-muted` are already ≥ 44 px; the new Gift_Action button and Gift_Flow controls are styled to the same minimum), comfortably over the 24×24 px floor (10.4).
- **Text-only information.** The date error, the privacy line, and the Day_Card's items are all plain text nodes (`el(..., { text })`), never conveyed by colour or icon alone (10.5); the Day_Card in particular draws every title and date as `textContent` (9.2).
- **Captions.** The existing Operator-line/caption behaviour for a birthday link is untouched; a Gift_Link is still a birthday link underneath (`bday=1`), so `BOARD_COPY.birthday`'s caption plays exactly as it does today, governed by the existing Captions setting (10.6).
- **Reduced motion.** The Gift_Flow's open/close fades reuse `timingFor(reduced)` unchanged (≤ 150 ms reduced-motion fades are already the shared default); the Gift_Preview, built from the same `invitation()` object `shell.js` already fades, needs no separate reduced-motion path; the Day_Card's one-shot `drop()`/fade-in reuses `arrival.js`'s existing reduced-motion branch (a plain 150 ms fade, no stagger) (10.7).
- **320/390 px widths.** The Gift_Flow's field/button layout follows the existing postcard's `@media (max-width: 760px)` stacking rules (`app/main/share/birthday.css`) rather than inventing new breakpoints, and the date/name/message controls are full-width below that breakpoint so nothing needs horizontal scrolling (10.8). The Day_Card's phone/tall layout joins the existing `.yb` grid exactly as `.slot--bday` already does in `layout.css`, so it inherits the same column span and gap rules.
- **axe at the five fixed viewports.** The browser a11y suite (`tests/browser/a11y/`) gains the Gift_Flow, the Gift_Preview and a Recipient_Board with a Day_Card to its existing scene list (`scenes.mjs`/`fallback.mjs` pattern), audited with the same `AXE_TAGS` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `tools/browser/axe.mjs`) at 320 px and 390 px (10.9, 10.10), and the Day_Card's placement (9.6) is checked at the four sizes the requirement names — 320×568, 390×844, 768×1024, 1280×800 — the same pattern `boards.mjs` already uses for the prices footnote's no-overlap check.

## Testing Strategy

**Dual approach.** Unit tests (Node's test runner, `tests/share/fake-dom.js` for anything with a DOM) cover specific examples, UI wiring and edge cases. Each of the eleven properties above is one property-based test, written with the shared helper below. Unit tests stay few and targeted. The property tests give the date, link and Day_Card logic its wide coverage.

**Property-based test helper.** No PBT framework is added (Requirement 12.1 forbids adding a package). The seeded generator and the `PBT_SEED` handling live once, in `tests/share/pbt.js`. Domain generators (dates, names, message ids, corrupted links, artifacts) live once, in `tests/share/gen.js`. Neither file ends in `.test.js`, so neither is picked up as a test: `test:share` runs `tests/share/*.test.js` and `npm test` runs `tests/**/*.test.js`, and a file is run by those globs only when its name ends in `.test.js`. Both names also avoid the patterns Node's own no-argument discovery would pick up (`test.js`, `test-*.js`, `*-test.js`, `*_test.js`), although the scripts always pass a glob.

Three files use the helper for the pure logic, and are the property test files of this feature:

1. `tests/share/birthday.property.test.js`: Properties 1, 4, 5, 6 and 7 (link round trip, year mismatch, corrupted links, never throws, `urlWithYear`).
2. `tests/share/date.property.test.js`: Properties 2, 3 and 8 (invalid dates, leap-year agreement with an independent reference, day distance across time zones).
3. `tests/share/day-card.property.test.js`: Property 9 (the Day_Card selection).

Properties 10 and 11 range over sequences of clicks on fake DOM. They sit with the component tests they belong to, `tests/share/gift-flow.test.js` and `tests/entrance/title-card.test.js`, and import the same `forAll` from `../share/pbt.js`. The second of those is outside `test:share` and runs with `npm test`.

`tests/share/pbt.js` API (about 80 lines):

```js
export const DEFAULT_SEED = 293;   // fixed, so npm test and the Share_Check give the same result every run (12.3)
export const MIN_CASES = 200;      // forAll throws if asked for fewer (12.11)

// PBT_SEED: unset -> DEFAULT_SEED. Set -> must match /^-?\d+$/ and be a safe integer, else this throws
// Error('PBT_SEED must be an integer, got "<value>"'). An empty value is "set", so it throws too (12.4).
export function seed(env = process.env)

// A small deterministic generator (mulberry32, 32-bit state). Any integer seed maps to a state with `>>> 0`.
export function rng(seed) // -> { seed, next(), int(lo, hi), bool(), pick(list), string(alphabet, min, max), shuffle(list) }

// Runs `cases` generated inputs. gen(r) builds an input from the generator; prop(input) throws, or returns false, to fail.
// opts: { seed = seed(), shrink }. shrink(input) returns simpler candidates; the helper keeps the first one that still
// fails and repeats, up to 500 steps, so the reported counterexample is a small one. Synchronous properties only.
export function forAll(name, cases, gen, prop, opts)

export const shrinkString, shrinkList // ready-made shrinkers: drop halves, then single items
```

On a failure, `forAll` throws one error whose message is:

```
PBT_FAIL seed=1234 case=17/300 property="round trip" input=["2000-02-29","Zoë",3]
  first failing input: [...]            (only when shrinking changed it)
  cause: <the first line of the assertion message>
  Reproduce: PBT_SEED=1234 npm run test:share
```

The seed and the counterexample are in the thrown message, so every reporter shows them (12.5), and the Share_Check reads the `PBT_FAIL seed=` marker from it. The input is printed with `JSON.stringify`, falling back to `util.inspect`, and is cut at 2,000 characters. `PBT_SEED=<seed>` replays the same sequence, because `gen` receives the one seeded generator and nothing else is random.

`tests/share/gen.js` (about 90 lines) exports: `EDGE_DATES`, `birthDate(r)`, `name(r)`, `messageId(r)`, `giftParts(r)`, `corruptLink(r, link)`, `queryString(r)` and `artifacts(r, birthDate)`. `birthDate` picks from `EDGE_DATES` a quarter of the time and otherwise a random real date from 1940 to 2025, built from its own table of month lengths, which is a second implementation next to `date.js` (the leap-year reference in `date.property.test.js` is a third, built on `Date.UTC`). The helper has its own unit test, `tests/share/pbt.test.js`: unset seed gives `DEFAULT_SEED`, a set seed is used, `abc`, `1.5` and an empty value throw with `PBT_SEED` in the message, the same seed gives the same sequence, `forAll` below `MIN_CASES` throws, and a failing property reports the seed, the case and a shrunk input.

**Test naming.** Each property test is titled `Feature: birthday-gift, Property <n>: <title>`, so the Share_Check report names the property that failed.

**Cases and time.** Each property runs 200 or more cases (300 for the cheap ones), and the property tests are expected to finish well inside the 3 s total of Requirement 12.11. The 150-artifact Day_Card inputs and the plain string and date generators cost about as much as the 6,000-tick loop in `tests/motion/tween.test.js`, which runs in a few milliseconds. The total is measured once by running `node --test tests/share/*.property.test.js` when the tests are written.

**Generator notes (12.10).** `EDGE_DATES` always contains 1940-01-01, 2025-12-31, 29 February 1944 and 2000 (leap), 29 February 1950 and 1999 (non-leap), and the last day of every month in a sampled year. `name` draws accented names (`Zoë`, `D'Arcy`, `José`) from the same alphabet `cleanName`'s existing tests use.

**Property → test file mapping.**

| Property | Test (all use `forAll` from `tests/share/pbt.js`) |
|---|---|
| 1 Round trip | `tests/share/birthday.property.test.js`, generated birth dates × names × message ids |
| 2 Invalid Birth_Date rejected | `tests/share/date.property.test.js`; concrete examples for the error-text wiring are in `date.test.js` (new) |
| 3 Leap-year reference agreement | `tests/share/date.property.test.js`, independent `Date.UTC`-based reference |
| 4 Year mismatch | `tests/share/birthday.property.test.js` |
| 5 Tampered param never changes the rest | `tests/share/birthday.property.test.js`, `corruptLink` over a real built link |
| 6 Never throws | `tests/share/birthday.property.test.js`, `queryString` and `corruptLink`, asserting no throw across every function in the chain |
| 7 Router strips together | `tests/share/birthday.property.test.js` |
| 8 Day_Distance / time zone | `tests/share/date.property.test.js` |
| 9 Day_Card invariant | `tests/share/day-card.property.test.js` |
| 10 Rapid Copy presses | `tests/share/gift-flow.test.js` (new), using `fake-dom.js`'s synchronous `dispatch`, no real timers needed |
| 11 Repeated Gift_Action | `tests/entrance/title-card.test.js` (existing file, extended) |

**Unit tests (new or extended files, all on `tests/share/fake-dom.js` where DOM is involved).**

- `date.test.js` — the 2.4 error-text wiring, `isRealDate`/`birthDateFromHash` concrete examples mirroring the style of the existing `birthday.test.js`.
- `day-card.test.js` — a handful of concrete selections (the README-style worked example: three items within 14 days, one exact match, one topic missing).
- `gift-form.test.js`, `gift-flow.test.js`, `gift-preview.test.js` — field wiring, focus order, the 3-action path (3.6), the preview showing the same words as a real `invitation()` call for a fixed example, Copy/Share wiring reusing the existing `copyText` tests' fake clipboard pattern from `link.test.js`.
- `tests/entrance/title-card.test.js` (existing, extended) — the new Gift_Action button's presence, its aria-disabled interaction with `press()`, and focus order (1.1–1.7).
- `tests/board/day-card.test.js` (new) — the board-side DOM: heading text, no focusable element, the "once settled" latch across a few representative topic-settlement sequences (all ready; one missing; one failed-then-recovered-late via a simulated `online()` round) (9.1–9.4, 9.8, 9.9).
- `tests/settings/credits.test.js`/`credits-section.test.js` (existing, extended) — the new Privacy wording, compared with `assert.equal` against the sentence of Requirement 5.3 (14.6).
- `tests/share/gift-copy.test.js` (new, not in this repository) — every new gift and Day_Card string equals its row in the Copy_Table, and each new id is in the table once (14.7).
- `tests/share/pbt.test.js` (new) — the helper itself: default seed, `PBT_SEED` override, a bad value naming `PBT_SEED`, same seed same sequence, the `MIN_CASES` guard, the failure message.
- `tests/share/share-check.test.js` (new, not in this repository) — the Share_Check tool and the hook file, described under "Share_Check hook" above (13.13).

**Browser suite additions (`tests/browser/`, outside `npm test`, run with `npm run test:browser`).**

- A `gift-flow` a11y scene (axe, focus walk, 320/390 px reflow), following `fallback.mjs`'s existing structure (10.9, 10.10).
- The existing `shared/birthday.mjs` end-to-end helper gains a Gift_Link case: open a `born=` link, confirm the Day_Card appears with no pin/tape/year-card/share-envelope overlap, at the four fixed viewports (9.6), using the same `CARD_HITS`-style overlap check already written for the cake card.
- `fallback.browser.mjs` gains one step opening a `?nowebgl` Gift_Link, confirming the same Day_Card appears (9.10).
- **Visual review captures (10.11).** A new step in the shared suite, `tests/browser/shared/gift-shots.mjs`, saves screenshots for the owner to approve before merge. It follows the convention of the accessibility suites, which write evidence JPEGs through `saveJpeg` (`tests/browser/a11y/shots.mjs`) into the git-ignored `screenshots/` folder and let an environment variable pick another folder (`A11Y_OUT`). The new step writes to **`screenshots/gift/`** (`screenshots/` is in `.gitignore`, so nothing is committed), or to the folder in `GIFT_SHOTS_OUT`. The files are:

| File | What it shows |
|---|---|
| `day-card-320x568.jpg` | The Recipient_Board with a Day_Card at 320×568 |
| `day-card-390x844.jpg` | The same at 390×844 |
| `day-card-768x1024.jpg` | The same at 768×1024 |
| `day-card-1280x800.jpg` | The same at 1280×800 |
| `gift-flow-390.jpg` | The Gift_Flow, with a valid date entered and the link shown, at 390 px wide |

The Day_Card shots use one fixed Gift_Link whose birth date has three items inside the Window, one of them an Exact_Match, chosen from `data/` when the test is written, so the card shows the "on the day you were born" note. Run them with `npm run test:browser -- --only shared`. The suite prints the folder it wrote to. The worker attaches these images to the pull request, and the owner approves the Day_Card's seat values, its skin-neutral paper and the Gift_Flow's look from them. The seat estimate in "Board wiring" stays an estimate until then.

**CI integration.** `npm test` already runs every `tests/**/*.test.js` file including the new ones (Requirement 14.1). `npm run test:share` is the same tests scoped to `tests/share/` (the glob `tests/share/*.test.js`, which includes `pbt.test.js`, the three `*.property.test.js` files and `share-check.test.js`), for the Share_Check and for a maintainer's fast local loop (Requirement 13.12); the full `npm test` run already covers its tests.

## File-by-file summary

| File | Status | What it does | ~Lines | Requirements |
|---|---|---|---|---|
| `src/share/date.js` | new | Calendar validity, leap rule, `born=` reading, time-zone-independent day distance | 70 | 2.4, 6.2–6.7, 8.4, 12.7, 12.9 |
| `src/share/day-card.js` | new | Pure Day_Card item selection: window, tie-break, cap, exact flag | 45 | 8.1–8.3, 8.5–8.7, 8.9, 8.10, 8.12, 8.13, 12.9 |
| `src/share/link.js` | changed | Drop the fragment's `born` with the `BIRTHDAY` query keys when the year changes | +5 | 6.10, 7.4, D3 |
| `src/share/birthday.js` | changed | `giftFromSearch`, `giftLink`; existing exports unchanged | +25 | 2.7, 3.1–3.2, 6.1, 6.6, 6.8, 6.9, 7.3, 7.5 |
| `src/share/name-field.js` | new | Shared name-input builder (factored out of `birthday-form.js`) | 15 | 2.5 |
| `src/share/message-picker.js` | new | Shared message-radio-group builder (factored out of `birthday-form.js`) | 20 | 2.6 |
| `src/share/gift-form.js` | new | Date + name + message fields, validation wiring | 90 | 2.1–2.8, 5.1, 5.2 |
| `src/share/gift-preview.js` | new | Read-only preview reusing `objects.js`'s `invitation()` | 25 | 4.1–4.7 |
| `src/share/gift-flow.js` | new | Mounts the modal (via `shell.js`), wires form/preview/copy/share | 70 | 1.5, 1.7, 3.1–3.7, 4.1–4.6, 10.1–10.5, 10.7–10.8, 11.1–11.5 |
| `src/share/copy.js` | changed | New Gift_Flow strings (`giftTitle`, `giftDateLabel`, three date errors, `giftPrivacy`, `previewOpen`, `previewClose`, `giftPreviewLabel`), each with its id in a comment | +14 | 2.4, 4.1, 4.5, 5.1, 14.7 |
| `src/entrance/title-card.js` | changed | Third button, Gift_Action, wired to `onGift` | +15 | 1.1, 1.3–1.4, 1.6–1.7 |
| `src/entrance/copy.js` | changed | `BTN_ENTRY_03: 'Gift a birth year'` | +1 | 1.1, 14.7 |
| `src/entrance/scene.js` | changed | `giftOpen` guard, mounts/unmounts Gift_Flow (1.8) | +10 | 1.2, 1.5, 1.7, 1.8 |
| `src/fallback/flow.js` | changed | Same `giftOpen` guard for the 2D path | +10 | 1.2, 1.5, 1.7, 1.8 |
| `src/board/board.js` | changed | `birthDate` param, once-settled Day_Card decision, error containment, `fixed` list | +25 | 8.11, 9.4, 9.7–9.9, 9.12, 11.6 |
| `src/board/day-card.js` | new | Day_Card DOM: heading, items, exact flag | 35 | 9.1–9.6, 9.10, 9.11 |
| `src/board/day-card.css` | new | Layout per breakpoint, no-overlap seat, skin-neutral paper | 45 | 9.5, 9.6 |
| `src/board/copy.js` | changed | `dayCardHeading`, `dayCardExact` strings (`TXT_BDAY_DAY_01`, `TXT_BDAY_DAY_02`) | +2 | 8.9, 9.1, 14.7 |
| `src/scene/board-entry.js` | changed | Computes and passes `birthDate` alongside existing `birthday` | +3 | 9.10 |
| `app/main/share/gift.css` | new | Gift_Flow field/button styling, reusing postcard tokens | 60 | 10.4, 10.8 |
| `src/settings/credits-text.js` | changed | Privacy item: the exact wording of Requirement 5.3 | ~1 (edit) | 5.3, 14.6 |
| Share_Docs (not in this repository) | changed | `born` row, Gift flow section, privacy sentence, Share check section, 14.4 coverage sentence | +~50 | 5.4, 13.11, 14.3–14.5 |
| Copy_Table (not in this repository) | changed | Copy table rows: `BTN_ENTRY_03` to `BTN_ENTRY_05`, `TXT_ENTRY_05` to `TXT_ENTRY_11` (title card), `TXT_BDAY_DAY_01`, `TXT_BDAY_DAY_02` (board) | +14 | 14.7 |
| `package.json` | changed | `test:share` script | +1 | 13.12 |
| `.kiro/hooks/share-tests.json` | new | Share_Check: the "Share edit noted" `PostFileSave` hook and the "Share tests before stopping" `Stop` hook (`timeout` 30) | 17 | 13.1–13.8, 13.10 |
| `tools/share-check-rules.mjs` | new | `parseInput`, `isShareFile`, `note`, `stop`, `parseFailures`, `runShareTests`; all dependencies injected | ~150 | 13.1–13.9, 13.13 |
| `tools/share-check.mjs` | new | Thin CLI: reads stdin, calls `note` or `stop`, sets the exit code, never blocks on its own error | ~20 | 13.1, 13.2, 13.4 |
| `tests/share/pbt.js` | new | Helper (not a test): `seed`, `rng`, `forAll`, shrinkers, `DEFAULT_SEED`, `MIN_CASES` | ~80 | 12.1–12.5, 12.11 |
| `tests/share/gen.js` | new | Helper (not a test): `EDGE_DATES`, `birthDate`, `name`, `messageId`, `giftParts`, `corruptLink`, `queryString`, `artifacts` | ~90 | 12.10 |
| `tests/share/pbt.test.js` | new | Unit tests of the helper | ~50 | 12.2–12.5, 12.11 |
| `tests/share/birthday.property.test.js` | new | Properties 1, 4, 5, 6, 7, with `forAll` | ~150 | 2.7, 3.1, 3.2, 6.1, 6.2, 6.6–6.11, 7.3, 7.4, 12.6, 12.8 |
| `tests/share/date.property.test.js` | new | Properties 2, 3, 8, with `forAll` | ~90 | 2.4, 6.3–6.5, 8.4, 12.7 |
| `tests/share/day-card.property.test.js` | new | Property 9, with `forAll` | ~90 | 8.1–8.3, 8.5–8.7, 8.9, 8.10, 8.12, 8.13, 12.9 |
| `tests/share/share-check.test.js` (not in this repository) | new | The tool's logic with an injected temp folder and a fake runner, and the hook file | ~150 | 13.1–13.9, 13.13 |
| `tests/share/gift-copy.test.js` (not in this repository) | new | New strings equal their copy-table rows | ~40 | 14.7 |
| `tests/share/date.test.js` | new | Unit examples for `date.js` | 40 | 2.4 |
| `tests/share/day-card.test.js` | new | Unit examples for `day-card.js` | 40 | 8.8 |
| `tests/share/gift-form.test.js` | new | Field wiring, validation | 90 | 2.1–2.8 |
| `tests/share/gift-flow.test.js` | new | Dialog wiring, copy/share, 3-action path; Property 10 with `forAll` | 110 | 3.1–3.7, 11.1, 11.3–11.5 |
| `tests/share/gift-preview.test.js` | new | Preview content equals a real invitation | 40 | 4.1–4.7 |
| `tests/entrance/title-card.test.js` | changed | Gift_Action presence, disabling, focus, `BTN_ENTRY_03` copy check; Property 11 with `forAll` | +45 | 1.1–1.8, 14.7 |
| `tests/board/day-card.test.js` | new | DOM shape, settlement-sequence examples, error containment | 70 | 9.1–9.4, 9.8, 9.9 |
| `tests/settings/credits-section.test.js` | changed | Exact Privacy wording | +2 | 5.3, 14.6 |
| `tests/browser/a11y/gift-flow.mjs` | new | axe, focus walk, reflow for the Gift_Flow/Preview | 40 | 10.9, 10.10 |
| `tests/browser/shared/gift-shots.mjs` | new | Saves the Day_Card screenshots at four sizes and the Gift_Flow at 390 px to `screenshots/gift/` (or `GIFT_SHOTS_OUT`) for owner approval | ~50 | 10.11 |
| `tests/browser/shared/birthday.mjs` | changed | Day_Card overlap check at 4 viewports | +30 | 9.6 |
| `tests/browser/fallback.browser.mjs` | changed | Day_Card in the 2D fallback | +10 | 9.10 |

Every new file stays under roughly 150 lines, in line with the rest of `src/share/`'s existing files (the largest today, `dialogs.js`, is under 90).

## Requirement-to-design traceability

| Requirement | Design element |
|---|---|
| 1.1–1.8 | `title-card.js` third button; `scene.js`/`flow.js` `giftOpen` guard; Property 11 |
| 2.1–2.8 | `gift-form.js`; `date.js` validation; Property 1, Property 2 |
| 3.1–3.7 | `gift-flow.js` (link display, Copy/Share reusing `copyText`), Property 1, Property 10; no-persistence by construction |
| 4.1–4.7 | `gift-preview.js` reusing `objects.js`'s `invitation()` |
| 5.1–5.7 | `copy.js` (`giftPrivacy`, `TXT_ENTRY_10`), `credits-text.js` (5.3 wording), Share_Docs (5.4); postcard (D6) unchanged, `TXT_SHARE_PRIVACY` kept (5.6, 5.7) |
| 6.1–6.11 | `date.js` (`birthDateFromHash`, `isRealDate`), `birthday.js` (`giftFromSearch`), `link.js` (`BIRTHDAY` list); Property 2–7 |
| 7.1–7.5 | Unchanged signatures/return shapes in `birthday.js`/`link.js`; existing test files run unmodified |
| 8.1–8.14 | `day-card.js` (pure selection); Property 8, Property 9 |
| 9.1–9.12 | `board/day-card.js` (DOM), `board.js` (once-settled latch, `fixed` list, error containment) |
| 10.1–10.11 | Reuse of `shell.js`/`onEscape`; native form controls; existing reduced-motion timings; browser a11y suite additions; the visual review captures in `screenshots/gift/` (`gift-shots.mjs`) |
| 11.1–11.6 | `gift-flow.js` built on `openShell`/`finish()`; Property 10; no timers added |
| 12.1–12.12 | `tests/share/pbt.js` and `gen.js`; the three `*.property.test.js` files; `pbt.test.js`; Property 1–9 (Properties 10 and 11 use the same helper) |
| 13.1–13.13 | `.kiro/hooks/share-tests.json` (the two hooks), `tools/share-check-rules.mjs`, `tools/share-check.mjs`, `tests/share/share-check.test.js` (not in this repository), `npm run test:share`, the "Share check" section of the Share_Docs |
| 14.1–14.7 | `npm test` (already covers the new tests); Share_Docs (14.3–14.5, with the coverage sentence in 14.4); `credits-text.js` (14.6); the Copy_Table and `tests/share/gift-copy.test.js` (not in this repository) (14.7) |

| Decision | Design element |
|---|---|
| D1 (tie-break order) | `day-card.js`'s sort comparator; Property 9 |
| D2 (cap of 3, no quota) | `day-card.js`'s `slice(0, MAX_ITEMS)`; Property 9 |
| D3 (year from Birth_Date; mismatch ignored) | `giftLink`'s year derivation; `birthDateFromHash`'s year check; Property 4 |
| D4 (bad date ignored alone) | `birthDateFromHash` returning `null` while `birthdayFromSearch` still resolves; Property 5 |
| D5 (no remapping for 29 Feb) | `isRealDate`'s table-driven check, no `Date` auto-rollover; Property 2, Property 3 |
| D6 (share postcard unchanged) | No change to `birthday-form.js`'s postcard wiring or `mountSharePrompt` |
| D7 (cake + Day_Card both show, informational) | `board.js` mounts both; `day-card.js`'s DOM has no focusable control |
| D8 (no year-only gift from the title card) | `gift-form.js` has no "skip the date" path; `giftLink` always requires a `birthDate` argument |
| D9 (decide once, after settlement) | `board.js`'s `dayCardDecided` one-way latch |
| D10 (preview shows Invitation only) | `gift-preview.js` has no import of `day-card.js` or the year-data layer at all |
| D11 (fixed default seed, `PBT_SEED` override) | `DEFAULT_SEED` and `seed()` in `tests/share/pbt.js`, used by every property test |
| D12 (Share_Check runs when the agent ends a turn, gives up after 3 failed stops, 30 s timeout) | The `Stop` hook and `stop()` in `tools/share-check-rules.mjs` (`MAX_BLOCKS`, `TEST_BUDGET_MS`); the `PostFileSave` hook and `note()` record the edit |
| D13 (one privacy wording) | The sentence in "Privacy wording", used in `credits-text.js`, the Share_Docs and the credits test |
| D14 (copy ids and visual review) | The new-strings table and the copy-table rows; `gift-shots.mjs` and `screenshots/gift/` |

## Notes for review

- **Day_Card seat and paper are pending the owner's visual approval.** The seat (`--x: 4; --y: 66; --w: 16; --h: 26`, see "Board wiring") is an estimate, and the Day_Card uses one skin-neutral paper style instead of six skin-specific blocks like the cake card's `birthday-skins.css`. Neither is something the requirements decide. The screenshots in `screenshots/gift/` (four board sizes, plus the Gift_Flow at 390 px) are what the owner approves before merge (Requirement 10.11).
- **Rollout: the Share_Check starts in the next session.** Kiro loads hooks at session start, so `.kiro/hooks/share-tests.json` does nothing in the session that adds it, and takes effect only in a new session in a trusted workspace. The behaviour was confirmed with Kiro CLI 3.6.0 and should be rechecked in the IDE build and when upgrading. Until then, `npm run test:share` is the check.
- **Hook coverage of other editing tools is untested.** The owner confirmed that `PostFileSave` fires on the agent's `fs_write`. Whether `str_replace`, `fs_append` and other edit tools fire it too was not part of that test. If one does not, an edit made only with that tool leaves no note, and the Share_Check does not run for it. `npm run test:share` by hand still covers that case. Recheck this with Kiro CLI 3.6.0 and with the IDE build before relying on 13.1 for every kind of edit.
- **A `Stop` hook can keep the agent working only once per turn.** Kiro CLI 3.6.0 runs it once per turn, and Kiro's hook reference says the same. `MAX_BLOCKS` (3) stays as it is and now counts across turns. The agent is blocked at most once per turn, so the 3-failure guard stays safe, and the report reaches the agent less often.
- **Where `timeout` goes in the hook file.** The design puts `"timeout": 30` on the hook object, as the owner specified. The hook schema was not available to check it, so the Share_Check tests assert the file as written, and a first run in a new session shows whether Kiro accepts it. Without it the Stop hook falls back to the 60 s default, which the tool's own 25 s bound still keeps under control.
- **The three date error strings are this design's wording** (`TXT_ENTRY_07` to `TXT_ENTRY_09`), as are the two preview button labels. The requirements fix the meaning (2.4, 4.5), not the words, so the owner may want to edit them when the Gift_Flow screenshot is reviewed.
- **Three strings the flow reuses have no copy-table row today**: the `Close` button, the `Invitation link` field label, and the postcard's `LBL_SHARE_MSG` and `OPT_SHARE_MSG_NONE` (named in `src/share/copy.js` comments only). That gap predates this feature and is left alone.
- **`giftLink`/`giftFromSearch` naming.** The requirements use "Gift_Link" and "Gift_Flow" as glossary terms; this design turns them into `giftLink`/`giftFromSearch` function names by the same convention `birthdayLink`/`birthdayFromSearch` already use. No functional ambiguity, just naming for the implementer to keep or rename consistently.
- **Everything in Requirement 7 (existing links keep working) is satisfied by *not* touching `birthdayFromSearch`'s shape, rather than by new code.** This is called out explicitly because it is the one place in this design where "doing less" is the correctness-critical choice: any temptation to fold `birthDate` directly into `birthdayFromSearch`'s return object, however natural it looks, would break the existing `assert.deepEqual` checks in `tests/share/birthday.test.js` that Requirement 7.5 names directly.
