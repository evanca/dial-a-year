# Requirements Document

## Introduction

This spec covers the feature request "Gift a birth year from the title card, with an exact-birthday card". It makes the birthday gift the front door of Dial a Year. A sender can gift a birth year from the title card without entering the call, previews the invitation the recipient will see, and copies a link. The recipient opens the existing birthday route and the board adds an "Around the day you were born" card built from that year's dated songs, films and events already in `data/`.

Baseline today, from the code:

- The title card (`src/entrance/title-card.js`) has two buttons, Enter the Room and Continue Muted. Two places mount it: the WebGL entrance (`src/entrance/scene.js`) and the 2D fallback (`src/fallback/flow.js`).
- The Birthday option exists only inside the board's share postcard (`mountSharePrompt` in `src/share/dialogs.js`, controls in `src/share/birthday-form.js`). A sender needs 7 actions and about 78 seconds to reach it.
- A birthday link is `/?year=YYYY&for=Name&msg=N&bday=1` (`src/share/birthday.js`). `for` is 1 to 20 letters, spaces, hyphens and apostrophes. `msg` is one of 12 fixed ids (`src/share/messages.js`), so a link never carries free text.
- The recipient sees the birthday invitation, then the board with the Operator line and a "MANY UNHAPPY RETURNS" cake card (`src/board/birthday.js`). The board never shows the name.
- Year data has up to 50 artifacts per topic. Each artifact has an optional `date` of the form `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (`backend/schema/topic.schema.json`). Music items often carry only a year or a month.
- The privacy line (`COPY.privacy`) and the Credits Privacy note (`src/settings/credits-text.js`) mention the name only.
- `tests/share/fake-dom.js` already exists. Its `createFakeDocument()` gives elements with children, text, attributes, bubbling `dispatch`, `click`, `focus`, `<dialog>` `showModal`/`close`, optional Web Animations, and helpers `walk`, `find`, `byId`, `button`, `focusables` and `spokenText`. It has no `document` or `window` listener registry, so a test that counts those listeners supplies its own counting stand-in.
- `package.json` has `npm test` (all of `tests/**/*.test.js`) and no script for the share tests alone.

Measured coverage of the Day_Card. The owner measured every birth date from 1940-01-01 to 2025-12-31 (31,412 dates) against the full `YYYY-MM-DD` dates in `music.json`, `movies.json` and `events.json`:

- With a Window of 14 days either side, 91.0% of birth dates get a Day_Card. On average 2.43 items fall inside the Window and 2.04 are shown with the cap of 3. 8.1% of birth dates have an item on the exact day.
- Items inside the Window: none for 9.0% of dates, one for 21.6%, two for 25.4%, three for 20.9%, four or more for 23.1%.
- With a Window of 7 days either side, for comparison, 71.6% of birth dates get a Day_Card.
- So the Day_Card is usually present. 44.0% of dates have three or more candidates, so the ranking decides which items show.

Decisions made by the owner are listed in the Decisions section at the end and are written into the acceptance criteria below.

## Glossary

- **Title_Card**: The S01 entrance page built by `titleCard()` in `src/entrance/title-card.js`, showing Enter the Room and Continue Muted.
- **Gift_Action**: The button on the Title_Card labelled "Gift a birth year".
- **Gift_Flow**: The dialog opened by the Gift_Action, where the Sender enters a Birth_Date, an optional name and an optional message, previews the Invitation and copies the Gift_Link.
- **Gift_Preview**: The view inside the Gift_Flow that shows the Invitation as the Recipient will see it.
- **Sender**: The person who creates and sends a gift.
- **Recipient**: The person who opens a Gift_Link.
- **Birth_Date**: A calendar date written `YYYY-MM-DD`.
- **Valid_Birth_Date**: A Birth_Date that is a real Gregorian calendar date, has a year from 1940 to 2025 inclusive (the dial's range), and has a year equal to the `year` parameter of the same link. A 29 February is real only in a leap year (divisible by 4, except century years not divisible by 400).
- **Gift_Link**: A URL on the site root that carries `year`, `bday=1`, and optionally `for` and `msg` in the query, and the Birth_Date in the fragment (`#born=YYYY-MM-DD`). The host still sees the birth year in `year`; only the month and day stay out of its reach. No link with the Birth_Date in the query was ever shipped, so the Share_Code reads it from the fragment only.
- **Birthday_Link**: Any URL with `bday=1`, including links made before this spec.
- **Invitation**: The Recipient's shared-entry dialog (`mountSharedEntry` in `src/share/dialogs.js`).
- **Share_Code**: The code in `src/share/` that builds, reads and routes links.
- **Recipient_Board**: The year corkboard (`src/board/board.js`) opened from a Birthday_Link.
- **Dated_Item**: An artifact in `data/<year>/music.json`, `movies.json` or `events.json` whose `date` is a full `YYYY-MM-DD`.
- **Day_Distance**: The absolute number of whole calendar days between a Dated_Item's date and the Birth_Date.
- **Window**: Every date with a Day_Distance of 14 or less from the Birth_Date, inclusive, limited to the birth year.
- **Exact_Match**: A Dated_Item whose date equals the Birth_Date (Day_Distance 0).
- **Day_Card**: The card headed "Around the day you were born" that the Recipient_Board shows for a Valid_Birth_Date.
- **Action**: One press, click or tap, or one completed entry in a field (typing or selecting a date counts as one Action).
- **Reduced_Motion**: The state where the player's motion setting or the system's `prefers-reduced-motion` asks for less motion (`preference.reduced`).
- **Credits_Privacy_Note**: The Privacy list in the Credits section of Settings (`src/settings/credits-text.js`).
- **Share_Docs**: the project's sharing notes (not in this repository).
- **Gift_Tests**: The automated tests under `tests/share/` for this feature, including the property-based tests.
- **Share_Check**: The automatic light check, a Kiro project hook, that runs the share tests when an agent ends a turn in which it edited or created a file under `src/share/`.
- **Copy_Table**: The project's copy tables (not in this repository), where every visible string has an id of the form `BTN_<AREA>_<NN>` or `TXT_<AREA>_<NN>`. The title card strings use the area `ENTRY`: the table lists `TXT_ENTRY_01` to `TXT_ENTRY_04` and `BTN_ENTRY_01` to `BTN_ENTRY_02`, so the next free ids are `BTN_ENTRY_03` and `TXT_ENTRY_05`.
- **CI_Script**: `npm test`, the repository's test gate.

## Requirements

### Requirement 1: Gift action on the title card

**User Story:** As a sender, I want a clear gift action on the title card, so that I can start a gift without entering the call.

#### Acceptance Criteria

1. WHEN the Title_Card is shown, THE Title_Card SHALL display the Gift_Action labelled "Gift a birth year" alongside Enter the Room and Continue Muted.
2. THE Title_Card SHALL show the Gift_Action in both the WebGL entrance and the 2D fallback, including the title card shown again after Leave the Room.
3. WHEN the player presses Enter the Room or Continue Muted, THE Title_Card SHALL behave as it does today: the same choice reaches the experience, both original buttons become aria-disabled, and the pressed button keeps focus while the card fades.
4. WHEN the Title_Card is shown, THE Title_Card SHALL give initial keyboard focus to Enter the Room.
5. WHEN the player activates the Gift_Action, THE Gift_Flow SHALL open without sending an event to the experience, without starting the call, and without starting, stopping or changing sound.
6. WHEN the player has pressed Enter the Room or Continue Muted, THE Title_Card SHALL mark the Gift_Action aria-disabled as well.
7. WHEN the Gift_Flow closes, THE Title_Card SHALL return focus to the Gift_Action and accept Enter the Room, Continue Muted and the Gift_Action as before.
8. WHEN the Gift_Action is activated while a Gift_Flow is open or closing, THE Title_Card SHALL keep exactly one Gift_Flow in the document.

### Requirement 2: Gift form

**User Story:** As a sender, I want to enter a birth date with an optional name and message, so that the gift feels personal to the recipient's exact birthday.

#### Acceptance Criteria

1. THE Gift_Flow SHALL require a Valid_Birth_Date, and SHALL accept an optional name and an optional message.
2. THE Gift_Flow SHALL offer no year-only gift, so that every Gift_Link made from the Title_Card carries a Birth_Date. A year-only birthday link stays available through the existing share postcard.
3. THE Gift_Flow SHALL accept the Birth_Date by typing and by selecting, using the keyboard or touch, and SHALL NOT require a pointer-only control.
4. IF the entered Birth_Date is empty, not a real calendar date, a 29 February in a non-leap year, or in a year outside 1940 to 2025, THEN THE Gift_Flow SHALL show a text error that names the problem and the supported years, SHALL link the error to the date field for assistive technology, and SHALL withhold the Gift_Link.
5. THE Gift_Flow SHALL apply the existing name rules from `cleanName` in `src/share/birthday.js`: 1 to 20 letters, spaces, hyphens and apostrophes, with at least one letter.
6. THE Gift_Flow SHALL offer the message as a choice of No message or one of the 12 fixed lines in `src/share/messages.js`, and SHALL offer no free-text message field.
7. THE Gift_Flow SHALL write the `year` of the Gift_Link from the year of the Birth_Date and SHALL NOT ask for the year separately.
8. WHEN the Sender changes the Birth_Date, name or message, THE Gift_Flow SHALL update the displayed Gift_Link, or withhold it, within the same interaction.

### Requirement 3: Create and copy the gift link

**User Story:** As a sender, I want to copy the gift link straight from the title card, so that I can send it without going through the call.

#### Acceptance Criteria

1. WHEN the Birth_Date is a Valid_Birth_Date, THE Gift_Flow SHALL display the Gift_Link in a read-only field and enable Copy Invitation Link.
2. THE Gift_Flow SHALL build the Gift_Link on the site root, so that the link reads `/?year=YYYY&for=Name&msg=N&bday=1#born=YYYY-MM-DD`, with `for` and `msg` present only when valid.
3. WHEN the Sender activates Copy Invitation Link, THE Gift_Flow SHALL copy exactly the displayed Gift_Link and SHALL announce "Invitation link copied." in a status region.
4. IF the Clipboard API and the select-and-copy fallback both fail, THEN THE Gift_Flow SHALL announce "Unable to copy. Select and copy the link." and SHALL select the link field.
5. WHERE the browser provides the Web Share API, THE Gift_Flow SHALL offer a Share… button that shares the displayed Gift_Link.
6. WHEN the Sender leaves name and message blank, THE Gift_Flow SHALL let the Sender reach a copied link from the Title_Card in 3 Actions or fewer: open the Gift_Action, enter the Birth_Date, copy.
7. THE Gift_Flow SHALL keep the Birth_Date, name and message in memory only, and SHALL NOT write them to storage, history state, logs or the network.

### Requirement 4: Preview the invitation

**User Story:** As a sender, I want to preview what the recipient will see, so that I can check the gift before I send it.

#### Acceptance Criteria

1. WHEN the Birth_Date is a Valid_Birth_Date, THE Gift_Flow SHALL offer a Gift_Preview of the Invitation.
2. THE Gift_Preview SHALL show the heading, door picture, year and message line that the Invitation shows for the same Gift_Link, using the same words.
3. WHEN the Sender changes the name or message while the Gift_Preview is shown, THE Gift_Preview SHALL update to match.
4. WHILE the Gift_Preview is shown, THE Gift_Flow SHALL leave the experience state unchanged, and any Enter or Explore control in the preview SHALL NOT navigate or send an event.
5. WHEN the Sender closes the Gift_Preview, THE Gift_Flow SHALL return to the form with every entered value kept and focus on the control that opened the preview.
6. THE Gift_Flow SHALL let the Sender copy the Gift_Link without opening the Gift_Preview.
7. THE Gift_Preview SHALL show the Invitation only, and SHALL NOT tell the Sender whether the Recipient will see a Day_Card.

### Requirement 5: Privacy disclosure

**User Story:** As a sender, I want to know what the link reveals, so that I can decide what to put in it.

#### Acceptance Criteria

1. WHILE the name field or the Birth_Date field is visible in the Gift_Flow, THE Gift_Flow SHALL show a line saying that the name and birth date are in the link and visible to anyone who has the link.
2. THE Gift_Flow SHALL link the privacy line to the name field and the Birth_Date field for assistive technology.
3. THE Credits_Privacy_Note SHALL use this wording exactly: "A birthday link holds the name and the chosen message, and a gift link from the title card also holds the birth date. They sit in the link itself, so anyone you send it to can read them." A postcard link carries no birth date, so the birth date clause applies only to gift links made from the Title_Card.
4. THE Share_Docs SHALL describe the Birth_Date parameter, the privacy line and the Credits_Privacy_Note, SHALL use the wording of criterion 5.3 exactly where it states what a link holds, and SHALL state that the Birth_Date is read only from the URL, drawn as text and never stored, logged, put in history state or sent.
5. THE Share_Code SHALL keep history state limited to `{ dialAYear, year }`.
6. THE share postcard on the board SHALL keep its current behaviour: it makes a plain year link, or a year-only birthday link when Birthday is ticked, and it SHALL get no Birth_Date field.
7. THE share postcard SHALL show a privacy line that matches what its link carries, which is the name when Birthday is ticked and no personal detail otherwise.

### Requirement 6: Read the gift link and fall back safely

**User Story:** As a recipient, I want any link I open to work, so that a mistyped or tampered link never breaks my visit.

#### Acceptance Criteria

1. WHEN a Birthday_Link has a year the dial accepts and a Valid_Birth_Date, THE Share_Code SHALL give the Birth_Date to the Recipient_Board for that year only.
2. IF the Birth_Date parameter is not written exactly as four ASCII digits, a hyphen, two digits, a hyphen and two digits, THEN THE Share_Code SHALL ignore the Birth_Date.
3. IF the Birth_Date is not a real calendar date, such as 2023-02-30, 1985-13-01 or 1985-00-10, THEN THE Share_Code SHALL ignore the Birth_Date.
4. IF the Birth_Date is 29 February and the year is not a leap year, THEN THE Share_Code SHALL ignore the Birth_Date, and SHALL NOT map it to 28 February, 1 March or any other day.
5. WHEN the Birth_Date is 29 February and the year is a leap year, THE Share_Code SHALL accept the Birth_Date.
6. IF the year of the Birth_Date differs from the `year` parameter, THEN THE Share_Code SHALL ignore the Birth_Date.
7. IF the Birth_Date parameter is repeated, empty, padded with spaces, or longer than 10 characters, THEN THE Share_Code SHALL ignore the Birth_Date.
8. IF the Birth_Date is ignored, THEN THE Share_Code SHALL ignore only the Birth_Date and read the link as it would read the same URL without the Birth_Date parameter, so that a valid `for`, a valid `msg` and `bday=1` still play the existing birthday experience, a link without `bday=1` plays as a plain year link, and the Recipient sees no error text.
9. IF the `year` parameter is not accepted by the dial, THEN THE Share_Code SHALL show the existing bad-link landing, as today, and SHALL read no Birth_Date.
10. WHEN the router drops or changes the year in the URL, THE Share_Code SHALL drop the Birth_Date fragment parameter together with `for`, `msg` and `bday`. WHILE the year stays, the board's one history entry SHALL keep it.
11. THE Share_Code SHALL return a result without throwing for every possible query string and fragment, including very long values and non-ASCII characters.
12. THE Share_Code SHALL read the Birth_Date from `location.hash` only and SHALL ignore a `born` in the query.

### Requirement 7: Existing links keep working

**User Story:** As a recipient of an older link, I want it to play exactly as before, so that gifts already sent are not broken.

#### Acceptance Criteria

1. WHEN a Birthday_Link has no Birth_Date parameter, THE Recipient_Board SHALL show the Operator line, the "MANY UNHAPPY RETURNS" card and the Invitation exactly as today, and SHALL show no Day_Card.
2. WHEN a plain `/?year=YYYY` link is opened, THE system SHALL play it as today, with no birthday copy and no Day_Card.
3. THE Gift_Link SHALL include `year`, `bday=1` and the valid `for` and `msg` values, so that a build that does not know the Birth_Date parameter reads the Gift_Link as an existing birthday link.
4. WHEN the Birthday option of the existing share postcard is used with the same inputs as before, THE postcard SHALL produce the same link as before, with no Birth_Date parameter.
5. THE existing expectations in `tests/share/birthday.test.js`, `tests/share/link.test.js` and `tests/share/router.test.js` about existing links SHALL continue to pass without change.

### Requirement 8: Choose the nearest dated items

**User Story:** As a recipient, I want the card to show things from around my exact birthday, so that the board feels personal to my day.

#### Acceptance Criteria

1. WHEN the Recipient_Board is shown for a Birthday_Link with a Valid_Birth_Date, THE Day_Card SHALL be built only from Dated_Items in that year's `music.json`, `movies.json` and `events.json`.
2. THE Day_Card SHALL leave out items whose `date` is only `YYYY` or `YYYY-MM`, and items from `news`, `people`, `prices` and `mystery` data.
3. THE Day_Card SHALL include a Dated_Item only when its Day_Distance is 14 or less.
4. THE Day_Card SHALL count Day_Distance in whole calendar days, with the same result in every time zone and across daylight-saving changes.
5. THE Day_Card SHALL consider only the birth year's own data, so that a Window that extends into the previous or next year adds no items.
6. THE Day_Card SHALL rank items by ascending Day_Distance, so that the nearest item comes first, and SHALL break a tie in this order: the earlier date first, then music before movies before events, then the order of the items in the data file.
7. THE Day_Card SHALL show at most 3 items, taken as the nearest 3 across all three topics, with no quota per topic.
8. THE Day_Card SHALL show each item's own date from the data, formatted as the board formats dates elsewhere (for example "10 Oct 1985"), and SHALL NOT show an approximated or rewritten date.
9. THE Day_Card SHALL show the words "on the day you were born" beside an item if and only if the item is an Exact_Match.
10. IF no Dated_Item falls inside the Window, THEN THE Recipient_Board SHALL omit the Day_Card, with no empty frame, no gap and no text about missing data.
11. THE Day_Card SHALL use only the year data the Recipient_Board already loads, SHALL make no new network request, and SHALL add no new data file or data source.
12. WHERE a topic has no data or has failed to load, THE Day_Card SHALL be built from the remaining topics, and the Recipient SHALL see no error text.
13. WHEN the same Birth_Date and the same data are given twice, THE Day_Card SHALL choose the same items in the same order.
14. THE Day_Card selection SHALL finish within 10 ms for 150 artifacts (the schema maximum of 50 per topic across 3 topics) on the Node test runner.

### Requirement 9: Show the day card on the board

**User Story:** As a recipient, I want the card to fit the board and read well, so that it adds to the board without getting in the way.

#### Acceptance Criteria

1. THE Day_Card SHALL be headed "Around the day you were born".
2. THE Day_Card SHALL draw every title and date with text content only, never as markup.
3. THE Day_Card SHALL be readable by a screen reader as a heading followed by its items in nearest-first order, with each item's title and date.
4. THE Day_Card SHALL contain no interactive control and SHALL NOT take keyboard focus.
5. WHILE the Recipient_Board is shown at 320 px and at 390 px wide, THE Day_Card SHALL cause no horizontal overflow, SHALL cut off no date, and SHALL wrap or shorten a long title at a word boundary.
6. WHILE the Recipient_Board is shown at each of 320x568, 390x844, 768x1024 and 1280x800 CSS px, which are the viewport sizes the browser suite checks, THE Day_Card SHALL NOT overlap or hide a pin, the year card, the share envelope, the handset or any other control.
7. THE Day_Card SHALL appear with the other board objects, and SHALL be removed with the board when the player dials another year.
8. THE Recipient_Board SHALL decide the Day_Card once, after the music, movies and events topics have each settled (ready, no data, or failed after the quiet retry), SHALL show nothing and no loading text before then, and SHALL NOT add, remove or reorder its items afterwards, so that the board does not shift while the Recipient looks at it.
9. IF building the Day_Card raises an error, THEN THE Recipient_Board SHALL continue without the Day_Card and SHALL report the error through the board's existing error path, with no error text shown to the Recipient.
10. THE Day_Card SHALL work in the 2D fallback (`?nowebgl`) with the same items, dates and wording.
11. THE Day_Card SHALL add no per-frame animation, and any entrance motion SHALL be a single transition.
12. WHEN the Recipient_Board is shown for a Gift_Link whose Birth_Date is a Valid_Birth_Date and the Day_Card is present, THE Recipient_Board SHALL show both the "MANY UNHAPPY RETURNS" cake card, unchanged, and the Day_Card.

### Requirement 10: Accessibility, motion and responsive layout of the flow

**User Story:** As a sender or recipient who uses a keyboard, a touch screen, captions or reduced motion, I want the whole gift flow to work for me, so that no one is left out of the gift.

#### Acceptance Criteria

1. THE Gift_Flow SHALL be a modal dialog that moves focus inside when it opens, keeps focus inside, closes on Escape, and returns focus to the Gift_Action on close.
2. THE Gift_Flow SHALL keep keys pressed inside it from reaching the room behind it.
3. THE Gift_Flow SHALL be fully operable by keyboard alone, with a visible focus indicator on every control and no keyboard trap.
4. THE Gift_Flow SHALL give every control a touch target of at least 24 by 24 CSS px.
5. THE Gift_Flow SHALL convey every piece of information as text and SHALL carry no information in audio alone or in colour alone.
6. WHERE the Operator birthday line plays on a Birthday_Link with a Valid_Birth_Date, THE Recipient_Board SHALL show its caption according to the Captions setting, as today.
7. WHILE Reduced_Motion is on, THE Gift_Flow, THE Gift_Preview and THE Day_Card SHALL show no animation other than an instant state change or a fade of 150 ms or less.
8. WHILE the viewport is 320 px or 390 px wide, THE Gift_Flow SHALL cause no horizontal scrolling, SHALL keep every control reachable by scrolling vertically, and SHALL cut off no text.
9. THE Gift_Flow, THE Gift_Preview and THE Recipient_Board with a Day_Card SHALL produce no axe violation under the `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa` and `wcag22aa` rules the accessibility audit uses (`tools/browser/axe.mjs`).
10. THE browser accessibility suite SHALL cover the Gift_Flow, the Gift_Preview and a Recipient_Board with a Day_Card at 320 px and 390 px wide, and THE browser suite SHALL check the Day_Card placement of criterion 9.6 at 320x568, 390x844, 768x1024 and 1280x800.
11. THE browser suite SHALL save screenshots of the Recipient_Board with a Day_Card at 320x568, 390x844, 768x1024 and 1280x800, and of the Gift_Flow at 390 px wide, so that the owner can approve the look before the change is merged.

### Requirement 11: Performance and reliability

**User Story:** As a sender on a weak phone or an old laptop, I want the gift flow to open fast and stay stable, so that rapid taps and repeated use never leave it broken.

#### Acceptance Criteria

1. WHEN the player activates the Gift_Action, THE Gift_Flow SHALL be in the document and hold focus within 300 ms, with no network request.
2. THE Gift_Flow SHALL load no new network resource beyond the code and art the site already serves.
3. WHEN the Sender presses Copy Invitation Link several times in quick succession, THE Gift_Flow SHALL announce one result per press and SHALL keep the displayed Gift_Link unchanged.
4. WHEN the Gift_Flow is opened and closed 50 times, THE Title_Card SHALL leave the document with the same number of nodes and the same number of listeners on `document` and `window` as before the first opening. A unit test SHALL check this on the existing `tests/share/fake-dom.js`, counting nodes with its `walk` helper and counting `document` and `window` listeners through a counting stand-in that the test supplies, and no browser SHALL be needed.
5. IF opening the Gift_Flow raises an error, THEN THE Title_Card SHALL stay usable with Enter the Room and Continue Muted unchanged, and SHALL report the error through the existing error path.
6. THE Gift_Flow and THE Day_Card SHALL add no continuous timer or frame loop.

### Requirement 12: Property-based tests for links and dates

**User Story:** As a maintainer, I want property-based tests for the link round trip and date validity, so that edge cases such as leap days are found by the tests instead of by Recipients.

#### Acceptance Criteria

1. THE Gift_Tests SHALL include property-based tests that use only Node's built-in test runner and a small seeded random generator, and SHALL add no package to `package.json`.
2. WHEN the environment variable `PBT_SEED` holds an integer, THE Gift_Tests SHALL use that integer as the seed.
3. WHEN `PBT_SEED` is not set, THE Gift_Tests SHALL use a fixed default seed, so that `npm test` and the Share_Check give the same result on every run.
4. IF `PBT_SEED` is set to a value that is not an integer, THEN THE Gift_Tests SHALL fail with a message naming `PBT_SEED`, and SHALL NOT ignore the value.
5. IF a property fails, THEN THE Gift_Tests SHALL print the seed and the failing input, so that `PBT_SEED=<seed>` reproduces the failure.
6. FOR ALL generated Valid_Birth_Dates, names that `cleanName` accepts and message ids on the list, decoding the link built by the Gift_Flow SHALL return the same year, Birth_Date, name and message (round-trip property).
7. FOR ALL generated years from 1940 to 2025 and month and day values, including 29 February in leap, non-leap and century years, the Valid_Birth_Date check SHALL agree with an independent calendar reference (model-based property).
8. FOR ALL generated query strings built by corrupting a Gift_Link (changed digits, dropped or repeated parameters, mismatched year, extra characters), decoding SHALL return without throwing, and SHALL return no Birth_Date unless the result is a Valid_Birth_Date (error-condition property).
9. FOR ALL generated sets of Dated_Items and Birth_Dates, the Day_Card selection SHALL return only items with a Day_Distance of 14 or less, in non-decreasing Day_Distance order, from the given input, and SHALL mark an item "on the day you were born" if and only if its Day_Distance is 0 (invariant property).
10. THE generator SHALL produce edge cases on purpose, including 1940-01-01, 2025-12-31, 29 February in leap years 1944 and 2000, 29 February in non-leap years 1950 and 1999, the last day of every month, and names with accents.
11. THE Gift_Tests SHALL run each property for at least 200 generated cases, and the property-based tests SHALL finish within 3 s in total on a developer laptop.
12. THE Gift_Tests SHALL run as part of `npm test`.

### Requirement 13: Automatic light check on share code edits

**User Story:** As a maintainer working with an agent, I want share code checked automatically after every edit, so that a break in links or dialogs is caught at once without a browser.

#### Acceptance Criteria

1. WHEN an agent ends a turn in which it edited or created a file under `src/share/`, THE Share_Check SHALL run the share unit tests and property tests before the agent stops.
2. IF those tests fail, THEN THE Share_Check SHALL keep the agent working and give it the names of the failing tests and, for a property test, the seed that reproduces the failure.
3. WHEN those tests pass, THE Share_Check SHALL let the agent stop and forget the edit.
4. WHEN an agent ends a turn without having edited or created a file under `src/share/`, THE Share_Check SHALL do nothing and let the agent stop at once.
5. WHEN the agent has been kept working by 3 failed stops in a row in one session, THE Share_Check SHALL forget the edit and let the agent stop, so that a failure the agent cannot fix does not loop forever.
6. WHEN an agent edits or creates a file outside `src/share/`, including a file under `tests/share/` or `src/shared/`, THE Share_Check SHALL NOT treat that edit as a trigger.
7. THE Share_Check SHALL run the tests with Node's test runner, SHALL NOT launch Chrome or any other browser, and SHALL NOT need the network.
8. THE Share_Check SHALL complete within 30 s, the timeout set on the hook, on a developer laptop.
9. THE Share_Check SHALL leave every file tracked by git unchanged.
10. THE Share_Check SHALL be a Kiro project hook committed in the repository, so that every agent working in a trusted checkout gets it without per-user setup.
11. THE Share_Docs SHALL state that Kiro loads hooks at session start, so that a new or changed Share_Check takes effect in the next session, and that the hook runs only in a trusted workspace.
12. THE project SHALL provide the same check to run by hand as `npm run test:share`, which runs the share unit tests and property tests with Node's test runner, launches no browser and needs no network.
13. THE decision logic of the Share_Check (whether to run, to block, to allow, and when to forget the edit) SHALL have unit tests that use an injected temporary folder and a fake test runner, so that no real test run, browser or network is needed to test it.

### Requirement 14: CI and documentation

**User Story:** As a maintainer, I want the feature to pass the project's checks and be documented, so that it can ship and the next engineer can extend it.

#### Acceptance Criteria

1. WHEN the CI_Script runs, THE CI_Script SHALL pass, including `npm test`, `node tools/check-data.mjs` and `npm audit --audit-level=high`.
2. THE feature SHALL change nothing in `data/` and SHALL add no runtime or development dependency.
3. THE Share_Docs SHALL describe the Gift_Action, the Gift_Flow, the Gift_Preview, the Birth_Date parameter, the fallback rules, the Window, the ranking and the Day_Card.
4. THE Share_Docs SHALL state in one sentence the share of Birth_Date and year combinations from 1940 to 2025 that get a Day_Card with the data in `data/`, the date of that data, and how the figure was measured. The sentence SHALL give these facts: the figure is 91.0%; the data was measured on 25 November 2026; `data/` last changed on 20 November 2026 (commit 76dca02); and the method was to take every birth date from 1940-01-01 to 2025-12-31 (31,412 dates) and count a Day_Card when at least one full `YYYY-MM-DD` date in music, movies or events lies within 14 days. This criterion needs no new tool, script or test.
5. THE Share_Docs SHALL keep its URL-rules table correct for the Birth_Date parameter.
6. THE Credits_Privacy_Note and the test that checks the Credits strings SHALL match the privacy wording of criterion 5.3 exactly.
7. THE feature SHALL add every new visible string, including the Gift_Action label and the Gift_Flow labels, buttons, errors, status lines and privacy line, to the Copy_Table, using the next free ids in the existing scheme (`BTN_ENTRY_03` and `TXT_ENTRY_05` onward for the Title_Card area) and no id that is already used.

## Out of scope

- New data sources, new data files, or any change to `data/`.
- Accounts, sign-in, analytics, tracking or storing a gift anywhere.
- New haunt ideas.
- Any change to the existing call sequence (S04 and S05) or to the state machine's call path.
- Free-text messages. Links carry only an id from the fixed list.
- Showing the Recipient's Birth_Date as such on the board.
- Making Day_Card items open their artifact panels.
- Changing the board's own share postcard beyond the privacy line of 5.7. It keeps its current behaviour (a plain year link, or a year-only birthday link when Birthday is ticked) and gets no Birth_Date field.

## Traceability

| # | Product acceptance criterion | Requirements |
|---|---|---|
| P1 | The title card shows a clear gift action, and "Enter the Room" keeps working as it does today. | 1 (1.1 to 1.8) |
| P2 | A sender can create and copy a gift link from the title card without entering the call. | 1.5, 2 (2.1 to 2.8), 3 |
| P3 | The sender can preview the recipient's invitation before copying. | 4 (4.1 to 4.7) |
| P4 | The birthday card picks the nearest dated items and shows their real dates. It says "on the day you were born" only for an exact date match. | 8.3, 8.6, 8.7, 8.8, 8.9, 8.13, 9.1, 9.12, 12.9 |
| P5 | The card uses no new data source. If no item falls inside the window, the card is left out with no "missing data" text. | 8.1, 8.2, 8.10, 8.11, 8.12, 9.8, 14.2, 14.4 |
| P6 | Invalid dates, leap-day edge cases, a date that disagrees with the year, and tampered params fall back safely to the normal year link. | 2.4, 6 (6.1 to 6.11), 12.6 to 12.8 |
| P7 | Existing `?year=YYYY&for=Name&msg=N&bday=1` links keep working. | 7 (7.1 to 7.5), 6.8 |
| P8 | The form says the name and birth date are in the link and visible to anyone who has it. The Credits privacy note and the Share_Docs match. | 5 (5.1 to 5.7), 14.3, 14.5, 14.6 |
| P9 | Keyboard, touch, captions and reduced motion work through the new flow, with no new axe violations and no horizontal overflow at 320 and 390 px. | 9.3 to 9.6, 9.10, 9.11, 10 (10.1 to 10.11), 11.1 |
| P10 | `npm test` passes. | 14.1, 14.2, 12.12 |

Owner decisions and additional requirements:

| Item | Requirements |
|---|---|
| Window of 14 days either side, using full `YYYY-MM-DD` dates in music, movies and events, nearest first with real dates | 8.1 to 8.9 |
| Out of scope: new data sources, accounts, analytics, new haunt ideas, changes to the call sequence | Out of scope section, 8.11, 14.2 |
| Property-based tests for the link round trip and date validity, with `PBT_SEED` | 12 |
| Automatic light check when an agent ends a turn after editing under `src/share/`, as a committed Kiro project hook that keeps the agent working on failure (3-failure guard), also run by hand as `npm run test:share`, with no Chrome and its decision logic unit-tested | 13 (13.1 to 13.13) |
| Hooks load at session start and run only in a trusted workspace, stated in the docs | 13.11 |
| Measured coverage of the Day_Card (91.0% at 14 days, data measured 25 November 2026, `data/` last changed 20 November 2026) stated in the Share_Docs | Introduction, 14.4 |
| Privacy wording "A birthday link holds the name and the chosen message, and a gift link from the title card also holds the birth date. ..." used in the Credits note, the docs and the tests; a postcard link carries no birth date | 5.3, 5.4, 14.6 |
| New visible strings go in the Copy_Table with the next free `BTN_ENTRY` / `TXT_ENTRY` ids | 14.7 |
| Visual review screenshots of the Day_Card (4 viewport sizes) and the Gift_Flow (390 px) for owner approval before merge | 10.11 |
| The 50-open/close node and listener check as a unit test on `tests/share/fake-dom.js` | 11.4 |
| Technical quality bar (performance, graceful failure, reliability, reduced motion) | 8.14, 9.9, 9.11, 10.7, 11 |
| Owner decisions D1 to D14 | Decisions section |

## Decisions

The owner decided the following. Each is written into the acceptance criteria named at the end of its line.

- **D1 Ties:** items rank by nearer first, then earlier date, then music, movies, events, then the order in the data file (8.6, 8.13, 12.9).
- **D2 Item count:** the Day_Card shows at most 3 items, the nearest overall, with no quota per topic (8.7).
- **D3 Year and date:** the Gift_Flow writes `year` from the Birth_Date, and the Share_Code ignores a Birth_Date whose year differs from `year` (2.7, 6.6).
- **D4 Bad date:** a bad Birth_Date is ignored on its own, and `for`, `msg` and `bday=1` still play the existing birthday experience (6.8).
- **D5 29 February:** no mapping is needed because the Day_Card uses only the birth year's own data, and a 29 February in a non-leap year is invalid and falls back (2.4, 6.4, 6.5).
- **D6 Share postcard:** the board's existing share postcard keeps working with the same links, gets no date field, and keeps an accurate privacy line (5.6, 5.7, 7.4).
- **D7 Day card and cake card:** both show, the cake card unchanged, and the Day_Card is informational with no controls (9.4, 9.12).
- **D8 No year-only gift:** the title card offers no year-only gift and the Birth_Date is required. A year-only birthday link stays available through the postcard (2.1, 2.2).
- **D9 When the card is decided:** once, after the music, movies and events topics have each settled, with nothing shown before then (8.12, 9.8).
- **D10 Preview scope:** the Gift_Preview shows the Invitation only and does not tell the Sender whether the Day_Card will appear (4.1, 4.7).
- **D11 Seed:** `PBT_SEED` has a fixed default seed so that CI is reproducible, and the variable overrides it (12.2, 12.3).
- **D12 Share_Check timing:** the owner tested the Kiro hook runtime (Kiro CLI 3.6.0). After a file save, no hook exit code or output reaches the agent, but a Stop hook can keep the agent working with a reason. So the Share_Check runs when the agent ends a turn, not after each save, gives up after 3 failed stops in a row, and has a 30 s timeout (13.1 to 13.8).
- **D13 Privacy wording:** one wording is used for the Credits note, the docs and the tests: "A birthday link holds the name and the chosen message, and a gift link from the title card also holds the birth date. They sit in the link itself, so anyone you send it to can read them." A postcard link carries no birth date (5.3, 5.4, 14.6).
- **D14 Copy and visual review:** new strings go in the Copy_Table with the next free ids, and the Day_Card and Gift_Flow get screenshots for owner approval before merge (10.11, 14.7).
