# Implementation Plan: birthday-gift

## Overview

This plan builds the Gift_Flow on the title card, the `born=` link parameter, the Day_Card on the Recipient_Board and the Share_Check, in the order the design builds them. The implementation language is JavaScript (ES modules, Node 22 test runner), as the design uses it throughout.

**Read this first: hooks load at session start.** Task 1 adds the Share_Check hook (`.kiro/hooks/share-tests.json`). Kiro loads hooks when a session starts, so the hook does nothing in the session that creates it. Run Tasks 2 onward in a new session started after Task 1 lands, in a trusted workspace. From then on, each time an agent ends a turn after editing under `src/share/`, the hook runs `npm run test:share` and blocks the stop (up to 3 times) on a failure. So every task must leave `tests/share/` green when it ends, and must never leave a test file that imports a module that does not exist yet.

Every task ends with `npm test` passing. A task that edits `src/share/` or `tests/share/` also ends with `npm run test:share` passing. Tasks that touch the browser suite name the browser command as well. No test task is optional. Do not change `data/`, add a dependency, or touch the call sequence (S04, S05).

## Tasks

- [x] 1. Share_Check: `test:share`, the rules module, the CLI, the hook, and their tests
  - Note: the hook this task adds is inactive until the next session starts (see the top of this plan). Start Task 2 in a new session.
  - [x] 1.1 Add the `test:share` script and `tools/share-check-rules.mjs`
    - In `package.json` `scripts`, add `"test:share": "node --test \"tests/share/*.test.js\""`. It matches only the files that exist now plus later `.test.js` files in that folder, so it works from this task on.
    - Create `tools/share-check-rules.mjs` with the exports in the design: `SHARE_TEST_GLOBS`, `MAX_BLOCKS` (3), `TEST_BUDGET_MS` (25 000), `STALE_MS` (12 h), `parseInput`, `isShareFile`, `note`, `stop`, `parseFailures`, `runShareTests`. All dependencies (tmp folder, clock, runner, stderr, spawn) are injected.
    - `note` records one JSON file per session under `<tmpdir>/dial-a-year-share-check/`, written to a temp name then renamed, keeps `blocks` on refresh, and deletes stale notes. A session id outside `^[A-Za-z0-9_-]{1,64}$` becomes `h-` plus 32 hex characters of its SHA-256.
    - `stop` follows the design order: no note, corrupt note or stale note exits 0 without running tests; `blocks` at 3 deletes the note and exits 0; a pass deletes the note; a fail or a runner error increments `blocks`, writes the report to stderr and returns 1.
    - `parseFailures` reads TAP (deepest failing names only, `# SKIP`/`# TODO` ignored), falls back to spec-reporter lines, then to the last 40 lines capped at 4 000 characters, and collects each distinct `PBT_FAIL seed=(-?\d+)` with the rest of its line cut at 300 characters.
    - `runShareTests` spawns `process.execPath --test --test-reporter=tap tests/share/*.test.js` with no shell, kills the process group at the budget on POSIX, and caps output at 200 KB.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.12_
    - Decisions: D12.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 1.2 Add the thin CLI `tools/share-check.mjs`
    - Read stdin (empty when it is a TTY or closed), call `note` or `stop` by the first argument, set `process.exitCode`, and on any internal error write `share-check: internal error, not blocking: <message>` to stderr and exit 0.
    - _Requirements: 13.1, 13.2, 13.4, 13.9_
    - Final step: `echo '' | node tools/share-check.mjs note; echo $?` prints 0, and `npm test` passes.

  - [x] 1.3 Add the hook file `.kiro/hooks/share-tests.json`
    - Write the file exactly as the design shows: hook "Share edit noted" (`PostFileSave`, matcher `(^|[\\/])src[\\/]share[\\/]`, command `node tools/share-check.mjs note`) and hook "Share tests before stopping" (`Stop`, `"timeout": 30`, command `node tools/share-check.mjs stop`).
    - _Requirements: 13.1, 13.8, 13.10_
    - Final step: `npm test` passes.

  - [x] 1.4 Write unit tests for `note`, `parseInput`, `isShareFile` and session ids in `tests/share/share-check.test.js` (not in this repository)
    - Use `fs.mkdtempSync` for the injected `tmpDir` and a fake `runTests`. No real test run, browser or network.
    - `note`: empty, whitespace, non-JSON, a JSON array and a missing `session_id` write nothing and return 0. A file under `src/share/` writes one note. `tests/share/x.test.js`, `src/shared/x.js`, `docs/share.md` and a path outside `cwd` write nothing. Windows separators and drive-letter case read like POSIX. `..` segments are normalised first.
    - Session ids `../../etc/passwd`, `a b`, a 500-character id and an id with a NUL byte stay inside the temp folder (list the folder), and two different unsafe ids never share a file.
    - _Requirements: 13.1, 13.4, 13.6, 13.9, 13.13_
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 1.5 Write unit tests for `stop` and the 3-failure guard in `tests/share/share-check.test.js` (not in this repository)
    - No note returns 0 and `runTests` is not called. A pass deletes the note. A fail returns 1, writes names and seed to the fake stderr, and keeps the note with `blocks` 1.
    - Three failures return 1, 1, 1 and the fourth stop returns 0 with the note deleted and `runTests` called 3 times. A pass between failures resets the counter. A note older than `STALE_MS` is ignored and deleted. A throwing runner and a `timedOut` runner count as failures and say `timed out`. A corrupt note returns 0. Session A's note does not make session B's `stop` run tests.
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.13_
    - Decisions: D12.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 1.6 Write unit tests for `parseFailures`, `runShareTests`, the script drift guard and the hook file in `tests/share/share-check.test.js` (not in this repository)
    - `parseFailures`: nested TAP failures keep only the leaf, `# SKIP` is ignored, spec-reporter output is read, two different seeds are both kept, and unrecognised output falls back to the tail.
    - `runShareTests` with a fake `spawn`: called with `process.execPath`, `--test`, the TAP reporter and the globs; a child that never exits is killed at a short `timeoutMs`.
    - Drift guard: `SHARE_TEST_GLOBS` equals the globs in the `test:share` script read from `package.json`.
    - Hook file: parse `.kiro/hooks/share-tests.json`, assert both hooks, triggers, commands and `"timeout": 30` on the Stop hook, and check the matcher regex from the file against the design's path table (six paths).
    - _Requirements: 13.2, 13.7, 13.8, 13.10, 13.12, 13.13_
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 2. Property-test helper and generators (start this task in a new session)
  - [x] 2.1 Create `tests/share/pbt.js`
    - Export `DEFAULT_SEED` (293), `MIN_CASES` (200), `seed(env)` (unset gives the default; a set value must match `/^-?\d+$/` and be a safe integer, else throw `PBT_SEED must be an integer, got "<value>"`; an empty value is "set" and throws), `rng(seed)` (mulberry32 with `next`, `int`, `bool`, `pick`, `string`, `shuffle`), `forAll(name, cases, gen, prop, opts)` with up to 500 shrink steps, and `shrinkString`, `shrinkList`.
    - `forAll` throws if `cases` is below `MIN_CASES`. A failure throws one error whose message has the marker line `PBT_FAIL seed=<n> case=<i>/<n> property=<json> input=<json>`, the optional first failing input, `cause:` and `Reproduce: PBT_SEED=<n> npm run test:share`. Inputs print with `JSON.stringify`, fall back to `util.inspect`, and are cut at 2 000 characters.
    - The file name does not end in `.test.js`, so no glob runs it as a test.
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.11_
    - Decisions: D11.
    - Final step: `npm test` passes.

  - [x] 2.2 Create `tests/share/gen.js`
    - Export `EDGE_DATES` (1940-01-01, 2025-12-31, 29 Feb 1944 and 2000, 29 Feb 1950 and 1999 as rejected-date examples kept in a separate list, the last day of every month in a sampled year), `birthDate(r)` (a quarter edge cases, otherwise a real date 1940 to 2025 built from its own month-length table), `name(r)` (including accented names such as `Zoë`, `D'Arcy`, `José`), `messageId(r)` from the 12 ids in `src/share/messages.js`, `giftParts(r)`, `corruptLink(r, link)` (changed digit, dropped, repeated, padded, non-ASCII or control characters, mismatched year), `queryString(r)` (long, Unicode, malformed percent-encoding, repeated keys) and `artifacts(r, birthDate)` (up to 50 per topic with full dates, bare years, year-month and missing dates, some inside the 14-day window).
    - _Requirements: 12.10_
    - Final step: `npm test` passes.

  - [x] 2.3 Write unit tests for the helper in `tests/share/pbt.test.js`
    - Unset seed gives `DEFAULT_SEED`; a set seed is used; `abc`, `1.5` and an empty value throw with `PBT_SEED` in the message; the same seed gives the same sequence; `forAll` below `MIN_CASES` throws; a failing property reports seed, case and a shrunk input; `EDGE_DATES` contains the dates required by 12.10.
    - Integration: pass a real `forAll` failure message through `parseFailures` from `tools/share-check-rules.mjs` and assert the seed is extracted.
    - _Requirements: 12.2, 12.3, 12.4, 12.5, 12.10, 12.11, 13.2_
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 3. Birth_Date module `src/share/date.js`
  - [x] 3.1 Create `src/share/date.js`
    - Export `isLeapYear`, `isRealDate(year, month, day)` (table-driven, no `Date` object), `dayDistance(a, b)` (built on `Date.UTC(...) / 86400000`, whole days, no local-time API) and `birthDateFromHash(search, year)` exactly as the design shows (`getAll('born').length !== 1`, length 10, `^\d{4}-\d{2}-\d{2}$`, real date, year equal to `year`).
    - Also export one pure form check, `checkBirthDate(value, { badInput })`. It returns the date when it is a real date from 1940 to 2025, and otherwise the error id: `TXT_ENTRY_07` when empty, `TXT_ENTRY_08` when `badInput` is set or the date is not on the calendar, `TXT_ENTRY_09` when it is a real date outside 1940 to 2025. This keeps the range rule in one pure place that Property 2 can test (see the inconsistency list in the hand-off message).
    - _Requirements: 2.4, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 8.4, 12.7_
    - Decisions: D3, D5.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 3.2 Write unit tests in `tests/share/date.test.js`
    - Concrete examples: 2023-02-30, 1985-13-01, 1985-00-10 rejected; 29 Feb 1944 and 2000 accepted; 29 Feb 1950, 1999 and 1900-style non-leap rejected without remapping; repeated, empty, padded, 11-character and wrong-shape `born` values return `null`; a year mismatch returns `null`; `checkBirthDate` returns the right error id for empty, badInput, unreal and out-of-range values.
    - _Requirements: 2.4, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7_
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 3.3 Write property test for invalid Birth_Date rejection in `tests/share/date.property.test.js`
    - **Property 2: Invalid Birth_Date is always rejected, never silently fixed**
    - Use `forAll` with generated empty, wrong-shape, unreal and out-of-range inputs; assert `checkBirthDate` and `birthDateFromHash` reject and never return a neighbouring date. Title it `Feature: birthday-gift, Property 2: ...`.
    - **Validates: Requirements 2.4, 6.3, 6.4**
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 3.4 Write property test for the leap-year rule in `tests/share/date.property.test.js`
    - **Property 3: The leap-year rule matches an independent calendar reference**
    - Compare `isRealDate` with a reference written in the test file on `Date.UTC` round-tripping (not `isRealDate` and not a wrapper). Cover every month/day for years 1940 to 2025 with edge years 1944, 1950, 1999, 2000.
    - **Validates: Requirements 6.4, 6.5, 12.7**
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 3.5 Write property test for Day_Distance in `tests/share/date.property.test.js`
    - **Property 8: Day_Distance is a whole number of calendar days, independent of time zone**
    - For generated date pairs, assert a non-negative integer equal to the Gregorian day difference, and that the value is unchanged after setting `process.env.TZ` to two different offsets (restore it afterwards).
    - **Validates: Requirements 8.4, 12.9**
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 4. Link reading and writing: `born`, `giftFromSearch`, `giftLink`
  - [x] 4.1 Change `src/share/link.js` and `src/share/birthday.js`
    - `link.js`: `const BIRTHDAY = ['for', 'msg', 'bday'];` and `urlWithYear` also drops `born` from the fragment when the year changes or goes. The birth date is read from `location.hash` only (`#born=`), set in `giftLink` with `url.hash`; a `born` in the query is ignored (owner decision, no fallback).
    - `birthday.js`: add `giftFromSearch(search)` and `giftLink(href, birthDate, name, messageId)` as in the design. Leave `cleanName`, `birthdayFromSearch`, `birthdayFor`, `birthdayLink` and `NAME_MAX` unchanged in signature and return shape. Import `birthDateFromHash` from `date.js`.
    - `tests/share/birthday.test.js`, `link.test.js` and `router.test.js` must pass unmodified.
    - _Requirements: 2.7, 3.1, 3.2, 6.1, 6.6, 6.8, 6.9, 6.10, 7.3, 7.5_
    - Decisions: D3, D4, D5.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 4.2 Write unit examples for existing-link compatibility in `tests/share/gift-link.test.js`
    - A birthday link without `born` reads as before (no birth date); a plain `/?year=YYYY` link reads as before; a Gift_Link read by `birthdayFromSearch` gives the same `{ year, name, message }` as an old build would; `birthdayLink` output is unchanged and has no `born`; a bad `year` gives `null` from `giftFromSearch` without reading `born`; a bad `born` leaves valid `for`, `msg` and `bday=1` intact.
    - _Requirements: 6.8, 6.9, 7.1, 7.2, 7.3, 7.4, 7.5_
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 4.3 Write property test for the link round trip in `tests/share/birthday.property.test.js`
    - **Property 1: Birth_Date round trip through a Gift_Link**
    - Generated birth dates, accepted names and message ids (or none): decoding `giftLink(...)` with `giftFromSearch` returns the same year, birth date, name and message.
    - **Validates: Requirements 2.7, 3.1, 3.2, 12.6**
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 4.4 Write property test for year mismatch in `tests/share/birthday.property.test.js`
    - **Property 4: A year mismatch between `born=` and `year=` always drops only the Birth_Date**
    - **Validates: Requirements 6.1, 6.6**
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 4.5 Write property test for tampered `born` in `tests/share/birthday.property.test.js`
    - **Property 5: A tampered or malformed Birth_Date never changes how the rest of the link reads**
    - Use `corruptLink`; compare against decoding the same link with `born` removed.
    - **Validates: Requirements 6.2, 6.6, 6.7, 6.8, 7.3**
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 4.6 Write property test for never throwing in `tests/share/birthday.property.test.js`
    - **Property 6: Decoding never throws, for any query string**
    - Cover `giftFromSearch`, `birthdayFromSearch`, `birthDateFromHash` and `urlWithYear`; any returned `birthDate` re-validates against the returned `year`.
    - **Validates: Requirements 6.11, 12.8**
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 4.7 Write property test for `urlWithYear` in `tests/share/birthday.property.test.js`
    - **Property 7: Dropping or changing the year drops the Birth_Date with the rest of the birthday params**
    - **Validates: Requirements 6.10, 7.4**
    - Final step: `npm run test:share` and `npm test` pass. Check the total time of the three `*.property.test.js` files stays under 3 s (`node --test tests/share/*.property.test.js`).

- [x] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run test:share` and `npm test`. Confirm the property tests finish inside 3 s together (12.11).

- [x] 6. Day_Card selection `src/share/day-card.js`
  - [x] 6.1 Create `src/share/day-card.js`
    - Export `WINDOW_DAYS` (14), `MAX_ITEMS` (3) and `selectDayCardItems(birthDate, itemsByTopic)` as in the design: only the three topics, only full 10-character dates, distance of 14 or less, sort by distance, then earlier date, then music/movies/events, then file order, slice to 3, `exact` when distance is 0.
    - _Requirements: 8.1, 8.2, 8.3, 8.5, 8.6, 8.7, 8.9, 8.10, 8.12, 8.13_
    - Decisions: D1, D2.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 6.2 Write unit tests in `tests/share/day-card.test.js`
    - Worked example: three items inside the window, one exact; one topic missing or an undefined topic array; no item inside the window returns `[]`; `YYYY` and `YYYY-MM` dates and items from other topics never qualify; a tie across all four tie-break levels; a 150-artifact input finishes within 10 ms.
    - _Requirements: 8.2, 8.6, 8.8, 8.10, 8.12, 8.14_
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 6.3 Write property test for the selection in `tests/share/day-card.property.test.js`
    - **Property 9: Day_Card selection: window, ordering, cap and exact-match flag**
    - Use `artifacts(r, birthDate)`; assert window, cap, tie-break order against an independent sort in the test, `exact` iff distance is 0, and determinism on a second call.
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.5, 8.6, 8.7, 8.9, 8.10, 8.12, 8.13, 12.9**
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 7. Copy strings and the copy table
  - [x] 7.1 Add the strings to `src/entrance/copy.js`, `src/share/copy.js` and `src/board/copy.js`
    - `src/entrance/copy.js`: `BTN_ENTRY_03: 'Gift a birth year'` after `BTN_ENTRY_02`.
    - `src/share/copy.js`: `giftTitle`, `giftDateLabel`, `giftDateEmpty`, `giftDateUnreal`, `giftDateRange`, `giftPrivacy`, `previewOpen`, `previewClose`, `giftPreviewLabel`, each with its id in a comment, with the exact texts of the design's new-strings table (`TXT_ENTRY_05` to `TXT_ENTRY_11`, `BTN_ENTRY_04`, `BTN_ENTRY_05`).
    - `src/board/copy.js`: `dayCardHeading` (`TXT_BDAY_DAY_01`) and `dayCardExact` (`TXT_BDAY_DAY_02`).
    - _Requirements: 1.1, 2.4, 4.1, 4.5, 5.1, 8.9, 9.1, 14.7_
    - Decisions: D14.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 7.2 Add the rows to the project's copy tables (not in this repository)
    - Title card table, after `BTN_ENTRY_02`: `BTN_ENTRY_03` to `BTN_ENTRY_05` and `TXT_ENTRY_05` to `TXT_ENTRY_11`. Board table, after `TXT_BDAY_CARD`: `TXT_BDAY_DAY_01`, `TXT_BDAY_DAY_02`. Four cells per row, copy cell in backticks, no `|` in the surface cell. Confirm first that none of these ids is already used.
    - _Requirements: 14.7_
    - Decisions: D14.
    - Final step: `npm test` passes.

  - [x] 7.3 Write the copy-table test `tests/share/gift-copy.test.js` (not in this repository)
    - Read the table with the existing row pattern ``\| `ID` \| [^|]+ \| `([^`]+)` \|``. Check each new `src/share/copy.js` gift string and both `src/board/copy.js` Day_Card strings against their rows, and fail if a new id is missing or appears twice. The `BTN_ENTRY_03` check against `src/entrance/copy.js` is added to `tests/entrance/title-card.test.js` in Task 12.
    - _Requirements: 14.7_
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 8. Shared name and message helpers
  - [x] 8.1 Extract `src/share/name-field.js` and `src/share/message-picker.js`
    - Move the name input (the `NOT_NAME` filter, `maxLength`, `NAME_MAX`) and the 12-slip radio group out of `src/share/birthday-form.js` into the two helpers, and make `birthday-form.js` use them. Behaviour, ids, labels and tab order of the postcard stay identical.
    - _Requirements: 2.5, 2.6, 5.6, 7.4_
    - Decisions: D6.
    - Final step: `npm run test:share` and `npm test` pass; `tests/share/birthday-dialogs.test.js` and `dialogs.test.js` pass unmodified.

  - [x] 8.2 Extend `tests/share/birthday-dialogs.test.js` to pin the postcard
    - Assert the postcard link has no `born` parameter with and without Birthday ticked, the postcard has no date field, and its privacy line (`TXT_SHARE_PRIVACY`) shows only when Birthday is ticked.
    - _Requirements: 5.6, 5.7, 7.4_
    - Decisions: D6.
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 9. Gift form `src/share/gift-form.js`
  - [x] 9.1 Create `src/share/gift-form.js`
    - `giftFormControls({ id, onChange })`: a date input (`type="date"`, `min` 1940-01-01, `max` 2025-12-31), the shared name field and message picker, a `role="alert"` error `<p>` linked by `aria-describedby`, and the privacy line (`giftPrivacy`) linked to the date and name fields. On `input`/`change`, validate with `checkBirthDate(value, { badInput: date.validity.badInput })`, show the matching error text, and call `onChange({ birthDate | null, name, messageId })`. No "skip the date" path and no tick box.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.8, 5.1, 5.2_
    - Decisions: D8.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 9.2 Write unit tests in `tests/share/gift-form.test.js` on `tests/share/fake-dom.js`
    - Empty, unreal, 29 Feb non-leap and out-of-range values each show their own error text and call `onChange` with a null date; a valid date clears the error; name filter and 20-character limit match `cleanName`; the message list has No message plus the 12 lines and no free-text field; the error and privacy lines are linked with `aria-describedby`; `onChange` fires within the same event as each field change.
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6, 2.8, 5.1, 5.2_
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 10. Gift preview `src/share/gift-preview.js`
  - [x] 10.1 Create `src/share/gift-preview.js`
    - `giftPreview({ id, year, name, message, art })` builds the Invitation with `invitation()` from `src/share/objects.js`, disables `enter` and `explore` (`disabled`, `tabIndex = -1`), and wraps it in a `div` labelled with `giftPreviewLabel`. It imports nothing from `day-card.js` or the year-data layer.
    - _Requirements: 4.1, 4.2, 4.4, 4.7_
    - Decisions: D10.
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 10.2 Write unit tests in `tests/share/gift-preview.test.js`
    - The preview text equals what a real `invitation()` call gives for the same `{ year, name, message }`; Enter and Explore are disabled and a click sends nothing and navigates nowhere; the preview mentions no Day_Card.
    - _Requirements: 4.2, 4.4, 4.7_
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 11. Gift flow dialog `src/share/gift-flow.js`
  - [x] 11.1 Create `src/share/gift-flow.js`
    - `mountGiftFlow({ href, preference, onClose, parent, navigator, art })` on `openShell` and `onEscape` from `src/share/shell.js`: the form, a read-only link field, Copy Invitation Link and Share… (only when `navigator.share` exists) wired through `copyText` from `link.js`, a status region, a preview toggle that opens and closes `giftPreview` in place and returns focus to the toggle, and Close. `update()` shows or withholds the link, enables or disables Copy and the toggle, and re-renders an open preview. Focus starts on the date field. Nothing is written to storage, history or the network.
    - _Requirements: 2.8, 3.1, 3.2, 3.3, 3.4, 3.5, 3.7, 4.1, 4.3, 4.5, 4.6, 10.1, 10.2, 10.3, 11.2_
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 11.2 Add `app/main/share/gift.css` and link it
    - Field and button layout reusing the postcard tokens and its `@media (max-width: 760px)` stacking; controls full width below that; touch targets at least 44 px (24 px is the floor); visible focus. Add the `<link rel="stylesheet">` to `app/main/index.html` next to `share/birthday.css`, and check `tools/build-site.mjs` and its tests (`tests/site/`) still pass with the new stylesheet.
    - _Requirements: 10.3, 10.4, 10.8_
    - Final step: `npm test` passes.

  - [x] 11.3 Write unit tests in `tests/share/gift-flow.test.js`
    - Opens with focus on the date field; a blank-name, blank-message gift reaches a copied link in 3 Actions (open, date, copy); Copy copies exactly the displayed link and announces `TXT_SHARE_OK`; a failed copy announces `TXT_SHARE_FAIL` and selects the field; Share… appears only with `navigator.share`; the link is withheld and Copy disabled while the date is invalid; the preview opens, follows name and message changes, and closes with values kept and focus on its toggle; Escape closes and calls `onClose`; keydown does not bubble out; no `localStorage`, `sessionStorage`, `history` or `fetch` is touched (stub them to throw); opening makes no network call.
    - Leak test: open and close the Gift_Flow 50 times on the fake DOM and assert the same node count (`walk`) and the same `document`/`window` listener counts, using a counting stand-in the test supplies.
    - _Requirements: 3.1, 3.3, 3.4, 3.5, 3.6, 3.7, 4.3, 4.5, 4.6, 10.1, 10.2, 11.1, 11.2, 11.4, 11.6_
    - Final step: `npm run test:share` and `npm test` pass.

  - [x] 11.4 Write property test for rapid Copy presses in `tests/share/gift-flow.test.js`
    - **Property 10: Rapid repeated Copy presses announce once each and never change the link**
    - Generate sequences of 1 to 50 presses on the fake DOM with the synchronous `dispatch`; assert one announcement per press and an unchanged link field.
    - **Validates: Requirements 3.3, 11.3**
    - Final step: `npm run test:share` and `npm test` pass.

- [x] 12. Gift action on the title card, in both mount points
  - [x] 12.1 Change `src/entrance/title-card.js`
    - Add the `gift` button (text `COPY.BTN_ENTRY_03`) in `.en-actions` beside `enter` and `muted`, and return it as `gift`. Its click handler calls `onGift()` directly when no choice has been made, with no `press(...)`, no `dataset.leaving` and no change to the other buttons. `press(mute)` also sets `aria-disabled` on `gift`. Initial focus stays on Enter the Room. `titleCard({ onChoose, onGift, reduced })` gets a no-op default for `onGift`.
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6_
    - Final step: `npm test` passes.

  - [x] 12.2 Wire the Gift_Flow in `src/entrance/scene.js`
    - Add the `giftOpen` flag and `onGift`: ignore a second activation while open or closing, call `mountGiftFlow({ href: location.href, preference: { reduced }, onClose })`, and on close clear the flag and return focus to `card.gift`. Wrap the mount in `try/catch` that clears the flag and reports through the existing error path. Send nothing to the experience and do not touch the call or sound.
    - _Requirements: 1.2, 1.5, 1.7, 1.8, 11.5_
    - Final step: `npm test` passes.

  - [x] 12.3 Wire the Gift_Flow in `src/fallback/flow.js`
    - The same `giftOpen` guard, `onGift`, focus return and error containment for the 2D fallback, including the title card shown again after Leave the Room.
    - _Requirements: 1.2, 1.5, 1.7, 1.8, 11.5_
    - Final step: `npm test` passes.

  - [x] 12.4 Extend `tests/entrance/title-card.test.js`
    - The gift button exists with the `BTN_ENTRY_03` text, checked against its copy-table row by adding `BTN_ENTRY_03` to the file's `LINES` list; it follows Enter and Continue Muted in tab order; Enter keeps initial focus; pressing Enter or Muted sets `aria-disabled` on all three buttons and keeps the pressed button focused; pressing gift calls `onGift` only, sets no `dataset.leaving`, and leaves the other buttons enabled.
    - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6, 14.7_
    - Final step: `npm test` passes.

  - [x] 12.5 Write property test for repeated activation in `tests/entrance/title-card.test.js`
    - **Property 11: Repeated Gift_Action activation never produces more than one Gift_Flow**
    - Generate click sequences, including clicks during the close animation, against the scene or flow guard with the fake DOM; assert at most one Gift_Flow dialog node at any point. Import `forAll` from `../share/pbt.js`.
    - **Validates: Requirements 1.8**
    - Final step: `npm test` passes.

  - [x] 12.6 Extend the scene and fallback tests for the mount points
    - In `tests/entrance/scene.test.js` and the fallback flow test (find it under `tests/fallback/`): activating gift mounts one Gift_Flow; closing returns focus to the gift button; after close Enter and Continue Muted still work; opening sends no event to the experience; a `mountGiftFlow` that throws leaves the card usable and reports the error.
    - _Requirements: 1.2, 1.5, 1.7, 1.8, 11.5_
    - Final step: `npm test` passes.

- [x] 13. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run test:share` and `npm test`.

- [x] 14. Day_Card on the Recipient_Board
  - [x] 14.1 Create `src/board/day-card.js` and `src/board/day-card.css`
    - `dayCardNode(items)` builds `.slot.slot--day-card` with a tack and a `.day-card.paper` holding an `<h3>` (`BOARD_COPY.dayCardHeading`) and a `<ul>` of items. Each item has the title (`displayTitle`), the date (`shortDate`, both from `src/artifacts/format.js`) and, only for an exact match, the `dayCardExact` text. Text content only; no button, no `tabindex`, no per-frame animation.
    - `day-card.css`: the seat `--x: 4; --y: 66; --w: 16; --h: 26` as an estimate for the wide layout, the tall and phone layouts joining the `.yb` grid as `.slot--bday` does, one skin-neutral `.paper` style, long titles wrapping at word boundaries, no overflow at 320 and 390 px. Add the `<link>` to `app/main/index.html` next to `birthday.css`.
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.11_
    - Decisions: D7.
    - Final step: `npm test` passes.

  - [x] 14.2 Wire the decision in `src/board/board.js` and `src/scene/board-entry.js`
    - `board-entry.js`: read `giftFromSearch(location.search)` and pass `birthDate: gift?.year === year ? gift.birthDate : null` to `mount` next to `birthday`.
    - `board.js`: accept `birthDate`; add the one-way `dayCardDecided` latch checked in `render()` after `quiet.update(state)`: when `birthDate` is set, `state.indexed` is true and music, movies and events are each settled (`ready`, `missing`, or `failed` while `!quiet.retrying`), run `selectDayCardItems` on `files.get(topic)?.data?.artifacts ?? []`, append the node beside the year card, play the one-shot `drop`, and add the node to `createFit`'s `fixed` list. Wrap only the build-and-insert lines in `try/catch` that reports through `report()` and shows nothing. The cake card stays unchanged and both can show. Nothing renders before the decision, and the board removes the node with its root on dispose.
    - _Requirements: 8.11, 8.12, 9.4, 9.7, 9.8, 9.9, 9.10, 9.12_
    - Decisions: D7, D9.
    - Final step: `npm test` passes.

  - [x] 14.3 Write unit tests in `tests/board/day-card.test.js` (using `tests/board/setup.js`)
    - DOM shape: heading text, list order nearest first, exact label only on an exact match, no focusable element, titles drawn as text (a title containing `<b>` stays text).
    - Latch: card appears only after all three topics settle; with all ready, with one missing, with one failed after the quiet retry, and with one failed then recovered late through `quiet.online()` the items never change; nothing is added when no item is in the window; a throw while building leaves the board running and reports once; both the cake card and the Day_Card show for a Gift_Link; a plain birthday link and a plain year link show no Day_Card; no timer or frame loop is registered; dispose removes the node.
    - _Requirements: 7.1, 7.2, 8.10, 8.12, 9.1, 9.2, 9.3, 9.4, 9.7, 9.8, 9.9, 9.11, 9.12_
    - Final step: `npm test` passes.

- [x] 15. Credits wording and docs
  - [x] 15.1 Change the Privacy item in `src/settings/credits-text.js` and its test
    - Replace the last Privacy item with exactly: `A birthday link holds the name and the chosen message, and a gift link from the title card also holds the birth date. They sit in the link itself, so anyone you send it to can read them.` In `tests/settings/credits-section.test.js` add an `assert.equal` of that item's text against the same sentence. Keep the file's existing word checks.
    - _Requirements: 5.3, 14.6_
    - Decisions: D13.
    - Final step: `npm test` passes.

  - [x] 15.2 Update the sharing notes (not in this repository)
    - Add a `born` row to the URL-rules table (`YYYY-MM-DD`, kept only while `year` stays the same, dropped with `for`, `msg` and `bday`). Add a "Gift flow" section: the Gift_Action, the Gift_Flow, the Gift_Preview, the fallback rules of Requirement 6, the 14-day Window, the ranking and the Day_Card; state that the Birth_Date is read only from the URL, drawn as text and never stored, logged, put in history state or sent. Use the 5.3 sentence character for character where it says what a link holds, and keep the postcard's privacy line.
    - Add the coverage sentence from design, character for character: "With the `data/` folder as it is in this build, 91.0% of birth dates from 1940 to 2025 get a Day_Card: the owner measured it on 25 November 2026, when `data/` had last changed on 20 November 2026 (commit 76dca02), by taking every birth date from 1940-01-01 to 2025-12-31 (31,412 dates) and counting a Day_Card whenever at least one full `YYYY-MM-DD` item in `music.json`, `movies.json` or `events.json` lies within 14 days either side of the date, the card then showing at most 3 of those items."
    - Add a "Share check" section: the two hooks, `npm run test:share` by hand, "Kiro loads hooks at session start, so a new or changed hook takes effect in the next session", "the hook runs only in a trusted workspace", and "tested with Kiro CLI 3.6.0; recheck on upgrade". Mention that other edit tools (`str_replace`, `fs_append`) were not tested for `PostFileSave`.
    - _Requirements: 5.3, 5.4, 13.11, 14.3, 14.4, 14.5_
    - Decisions: D12, D13.
    - Final step: `npm test` passes.

- [x] 16. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.
  - Run `npm run test:share` and `npm test`.

- [x] 17. Browser suite additions
  - Browser runs are opt-in and outside `npm test`. One Chrome at a time: `tools/browser-tests.mjs` holds the shared lock and waits for it.
  - [x] 17.1 Add the Gift_Flow and Day_Card accessibility scenes
    - Create `tests/browser/a11y/gift-flow.mjs` following `fallback.mjs`'s structure, and add it to the array in `tests/browser/a11y.browser.mjs`. Scenes: the Gift_Flow with a valid date and link shown, the Gift_Preview open, and a Recipient_Board opened from a Gift_Link with a Day_Card. Audit with `AXE_TAGS` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `tools/browser/axe.mjs`) at 320 px and 390 px wide: no axe violation, no horizontal overflow, every control reachable by vertical scroll, no cut-off text.
    - Cover: keyboard-only walk (open, fill, preview, copy, Escape, focus returns to the gift button, no trap, visible focus), touch targets of at least 24 by 24 px, reduced motion on (only instant changes or fades of 150 ms or less), and no information carried by colour or sound alone.
    - Run: `npm run test:browser -- --only a11y` (suite name `a11y gift-flow` for this one).
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.7, 10.8, 10.9, 10.10_
    - Final step: the browser command above passes and `npm test` passes.

  - [x] 17.2 Extend `tests/browser/shared/birthday.mjs` for the Day_Card
    - Pick the test birth date by scanning `data/` at test time with `selectDayCardItems` for a date that has three items in the window and one exact match, so the test does not hard-code a date that data refreshes can change. Open the Gift_Link and assert: the Day_Card appears with heading "Around the day you were born", the cake card and Day_Card both show, and at 320x568, 390x844, 768x1024 and 1280x800 the Day_Card overlaps no pin, year card, share envelope, handset or other control (reuse the cake card's `CARD_HITS`-style check) and causes no horizontal overflow or cut-off date. Also assert: a plain birthday link and an old-style link show no Day_Card; with reduced motion on the card only fades; the birthday Operator caption follows the Captions setting for a Gift_Link; a Day_Card item cannot be focused or activated.
    - Run: `npm run test:browser -- --only shared`.
    - _Requirements: 7.1, 7.2, 9.3, 9.4, 9.5, 9.6, 9.12, 10.6, 10.7, 10.10_
    - Final step: the browser command above passes and `npm test` passes.

  - [x] 17.3 Extend `tests/browser/fallback.browser.mjs`
    - In the `?nowebgl` 2D fallback: the title card shows the gift button; activating it opens the Gift_Flow without starting the call; closing returns focus to it; a `?nowebgl` Gift_Link shows the same Day_Card items, dates and wording as the WebGL path.
    - Run: `npm run test:browser -- --only fallback`.
    - _Requirements: 1.2, 1.5, 1.7, 9.10_
    - Final step: the browser command above passes and `npm test` passes.

- [ ] 18. Screenshots and owner review
  - [x] 18.1 Create `tests/browser/shared/gift-shots.mjs` and call it from `tests/browser/shared-links.browser.mjs`
    - Save JPEGs with `saveJpeg` (`tests/browser/a11y/shots.mjs`) into `screenshots/gift/` (git-ignored) or the folder in `GIFT_SHOTS_OUT`: `day-card-320x568.jpg`, `day-card-390x844.jpg`, `day-card-768x1024.jpg`, `day-card-1280x800.jpg` (Recipient_Board with a Day_Card, using the same date selection as Task 17.2, with an exact match visible) and `gift-flow-390.jpg` (Gift_Flow with a valid date and the link shown). Print the folder written.
    - _Requirements: 10.11_
    - Decisions: D14.
    - Final step: `npm test` passes.

  - [x] 18.2 Run the screenshot step and publish the images
    - Run `npm run test:browser -- --only shared`. Check that the five files exist and are not blank. Attach them to the PR's Screenshots section (laptop and phone sizes; reduced motion on and off for the Gift_Flow).
    - _Requirements: 10.11_
    - Decisions: D14.
    - Final step: `npm test` passes.

  - [x] 18.3 Owner review gate: the owner approves or rejects the Day_Card seat and paper
    - This step is the owner's decision, not the agent's. Show the five screenshots inline in chat and ask the owner two questions: (1) is the Day_Card seat estimate (`--x: 4; --y: 66; --w: 16; --h: 26`) approved; (2) are the skin-neutral paper and the Gift_Flow's look approved. Record each answer, Approved or Changes required, with the owner's words, in the PR's "Designer review" section.
    - If the owner asks for changes, edit only the seat values or styles in `src/board/day-card.css` or `app/main/share/gift.css`, rerun 17.2 and 18.2, and ask again. Do not mark this step done and do not merge until the owner says Approved.
    - _Requirements: 10.11, 9.6_
    - Decisions: D14.
    - Final step: `npm test` passes, and the browser command `npm run test:browser -- --only shared` passes after any change.

- [x] 19. Final check: run the checks and record the result
  - Run `npm test`, `node tools/check-data.mjs` and `npm audit --audit-level=high` (needs network). Expect all three to pass.
  - Confirm no change to `data/` and no new dependency: `git diff --stat -- data package.json package-lock.json` shows only the `test:share` line in `package.json`.
  - Record the result in the PR description. If `npm audit` cannot reach the network, say so in the PR.
  - Also record in the PR's Trade-offs section: the Day_Card seat and paper were approved by the owner (Task 18.3); the Share_Check hook needs a new session; other edit tools were not tested for `PostFileSave`.
  - _Requirements: 14.1, 14.2, 12.12_
  - Final step: all three exit 0.

- [x] 20. Code review round 2
  - [x] 20.1 Date errors: the year segment fires `input` per digit, so a wrong date is announced only on change or blur; `input` clears a showing error and keeps the link in step. Test in `tests/share/gift-form.test.js` failed before the fix. _Requirements: 1.4, 3.8_
  - [x] 20.2 One year range: `src/share/date.js` takes `FIRST_YEAR` and `LAST_YEAR` from `src/dial/year.js`; a test ties the input's min and max, the checker and the copy strings to them.
  - [x] 20.3 `born` moves from the query to the fragment (`#born=`), read from `location.hash` only, no fallback. Spec, sharing notes, property tests and browser helpers updated. _Requirements: 6.10, 6.12, 7.3_
  - [x] 20.4 Share_Check note folder is created with mode 0700, with a test.

## Notes

- Every test task is required. No task or sub-task is optional.
- Each task references its requirements for traceability; Decisions D1 to D14 are named where they apply.
- Each property test is its own sub-task, titled in the file `Feature: birthday-gift, Property <n>: <title>`, so the Share_Check report names the failing property.
- Property tests use `forAll` from `tests/share/pbt.js` and run at least 200 cases. Replay a failure with `PBT_SEED=<seed> npm run test:share`.
- Checkpoints at Tasks 5, 13 and 16 ensure all tests pass before the next group starts.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3"] },
    { "id": 2, "tasks": ["1.4"] },
    { "id": 3, "tasks": ["1.5"] },
    { "id": 4, "tasks": ["1.6"] },
    { "id": 5, "tasks": ["2.1"] },
    { "id": 6, "tasks": ["2.2"] },
    { "id": 7, "tasks": ["2.3"] },
    { "id": 8, "tasks": ["3.1"] },
    { "id": 9, "tasks": ["3.2", "3.3", "4.1"] },
    { "id": 10, "tasks": ["3.4", "4.2", "4.3"] },
    { "id": 11, "tasks": ["3.5", "4.4"] },
    { "id": 12, "tasks": ["4.5"] },
    { "id": 13, "tasks": ["4.6"] },
    { "id": 14, "tasks": ["4.7"] },
    { "id": 15, "tasks": ["5"] },
    { "id": 16, "tasks": ["6.1", "7.1", "8.1"] },
    { "id": 17, "tasks": ["6.2", "6.3", "7.2", "8.2"] },
    { "id": 18, "tasks": ["7.3", "9.1", "10.1"] },
    { "id": 19, "tasks": ["9.2", "10.2"] },
    { "id": 20, "tasks": ["11.1"] },
    { "id": 21, "tasks": ["11.2", "11.3"] },
    { "id": 22, "tasks": ["11.4"] },
    { "id": 23, "tasks": ["12.1"] },
    { "id": 24, "tasks": ["12.2", "12.3"] },
    { "id": 25, "tasks": ["12.4", "12.6"] },
    { "id": 26, "tasks": ["12.5"] },
    { "id": 27, "tasks": ["13"] },
    { "id": 28, "tasks": ["14.1", "15.1", "15.2"] },
    { "id": 29, "tasks": ["14.2"] },
    { "id": 30, "tasks": ["14.3"] },
    { "id": 31, "tasks": ["16"] },
    { "id": 32, "tasks": ["17.1", "17.2", "17.3"] },
    { "id": 33, "tasks": ["18.1"] },
    { "id": 34, "tasks": ["18.2"] },
    { "id": 35, "tasks": ["18.3"] },
    { "id": 36, "tasks": ["19"] },
    { "id": 37, "tasks": ["20.1", "20.2", "20.3", "20.4"] }
  ]
}
```
