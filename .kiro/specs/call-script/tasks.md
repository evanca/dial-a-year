# Implementation Plan: Call Script Module

> Status: superseded. A parallel prompt-by-prompt build made the whole S04–S05 call (`src/call/scene.js`, `src/call/timing.js`), so tasks 1–7 and 9–12 will not be built. Task 8 (`src/call/script.js`) is built, and the call scene reads it.

## Overview

This implementation plan covers the call script module that generates clock-driven beat timelines for the S04-S05 call sequence. The module consists of three files (hold.js, beats.js, script.js) with comprehensive unit tests. Each task writes its code AND its unit tests together, making it immediately verifiable.

---

## Tasks

- [ ] 1. Create hold.js with calculateHold function and unit tests
  - **Files:** `src/call/hold.js`, `tests/call/hold.test.js`
  - **Requirements:** Req 1.1, Req 1.2, Req 1.3, Req 1.4, Req 1.5
  - **Build:** Export `calculateHold(stringId, textMap)` implementing `max(2600, 60 × character_count + 800)`; throw error if stringId not found; add JSDoc; write unit tests for short text (2600ms), 30-char breakpoint (2600ms), >30 chars (formula), missing ID (error); write property tests for minimum guarantee (>=2600 for 100 random lengths), monotonicity (len1 <= len2 → hold1 <= hold2), formula precision
  - **Verification:** Run `node --test tests/call/hold.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)

- [ ] 2. Create beats.js with helper functions and unit tests
  - **Files:** `src/call/beats.js`, `tests/call/beats.test.js`
  - **Requirements:** Req 8.1
  - **Build:** Internal helpers `beat(time, cueId, data, duration)`, `camera(time, shot, move, ms)`, `audio(time, cueId, audioData)`; add JSDoc; write unit tests for beat() creates correct object with required properties (time, cueId) and omits undefined properties, camera() creates `{shot, move, ms}` structure, audio() creates correct structure with audioData
  - **Verification:** Run `node --test tests/call/beats.test.js` - all tests pass
  - **Screenshot:** Not applicable (helper functions, no UI)

- [ ] 3. Implement buildFinalWarning in beats.js and its unit tests
  - **Files:** `src/call/beats.js`, `tests/call/beats.test.js`
  - **Requirements:** Req 2.1, Req 2.2, Req 2.3, Req 2.4, Req 2.5, Req 2.6, Req 2.7, Req 2.8
  - **Build:** Export `buildFinalWarning(options)` accepting year, reducedMotion, textMap; generate timeline with ambient duck at 2400ms `{db: -6, ms: 1200}`, heartbeat start at 2400ms, camera at 2400ms (dolly or fade), dialog C04 at 4200ms with data.year, input_guard at 4200ms (400ms duration), focus at 4200ms; return sorted beats; add JSDoc; write unit tests for timeline ordering (ascending), non-negative times, C04 at 4200ms with year in data, input_guard at 4200ms with 400ms duration, focus at 4200ms, camera uses "dolly" in standard mode and "fade" in reduced motion, ambient duck and heartbeat at 2400ms
  - **Verification:** Run `node --test tests/call/beats.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)
  - **Dependencies:** Task 2 must complete first

- [ ] 4. Implement buildCallConnecting in beats.js and its unit tests
  - **Files:** `src/call/beats.js`, `tests/call/beats.test.js`
  - **Requirements:** Req 3.1, Req 3.2, Req 3.3, Req 3.4, Req 3.5, Req 3.6, Req 3.7, Req 3.8, Req 3.9, Req 3.10, Req 3.11, Req 3.12, Req 3.13, Req 3.14
  - **Build:** Export `buildCallConnecting(options)` accepting reducedMotion; generate timeline with dialog dismiss C04 at 0, heartbeat stop at 0 `{action: "stop", ms: 600}`, status TXT_CONNECT_01 at 0, receiver tremble at 0 (600ms, omit in reduced motion), connection sound at 0, call reaction at 800ms, SFX_RECEIVER_LIFT_01 at 800ms, camera at 800ms (dolly or fade), dial tone at 2600ms (1200ms duration), three rings at 4200/6600/9000ms with glow (omit glow in reduced motion), ring sounds at same times (third has `{cutAfterMs: 500}`), ambient duck to -30dB at 9500ms, static entry/pickup click at 11500ms, transition to CALLER_PROMPT at 11500ms; return sorted beats; add JSDoc; write unit tests for three rings at exact times (4200, 6600, 9000), third ring has cutAfterMs:500, transition at 11500ms to CALLER_PROMPT, receiver_tremble present in standard absent in reduced, ring beats have glow in standard no glow in reduced, dialog dismiss and heartbeat stop at 0, SFX_RECEIVER_LIFT_01 at 800ms, camera uses dolly/fade
  - **Verification:** Run `node --test tests/call/beats.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)
  - **Dependencies:** Tasks 2 and 3 must complete first

- [ ] 5. Implement buildCallerPrompt in beats.js and its unit tests
  - **Files:** `src/call/beats.js`, `tests/call/beats.test.js`
  - **Requirements:** Req 4.1, Req 4.2, Req 4.3, Req 4.4, Req 4.5, Req 4.6, Req 4.7, Req 4.8, Req 4.9
  - **Build:** Export `buildCallerPrompt(options)` accepting muted, repeatCall, textMap; generate timeline with dialog C05 at 0, eyebrow TXT_CALL_01 at 0, voice at 0 (OP_CALL_01 for first call or OP_REPEAT_01 for repeat call), button enable at voiceEnd placeholder (unmuted) or 3200ms (muted), focus at same time as button enable; use calculateHold for voice duration; return sorted beats; add JSDoc; write unit tests for uses OP_CALL_01 when repeatCall false, OP_REPEAT_01 when repeatCall true, button_enable at 3200ms when muted true, voiceEnd placeholder when muted false, OP_CALL_01 has duration from calculateHold
  - **Verification:** Run `node --test tests/call/beats.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)
  - **Dependencies:** Tasks 1, 2, 3, and 4 must complete first

- [ ] 6. Implement buildWrongNumber in beats.js and its unit tests
  - **Files:** `src/call/beats.js`, `tests/call/beats.test.js`
  - **Requirements:** Req 5.1, Req 5.2, Req 5.3, Req 5.4, Req 5.5, Req 5.6, Req 5.7, Req 5.8, Req 5.9
  - **Build:** Export `buildWrongNumber(options)` accepting reducedMotion, textMap; generate timeline with dialog dismiss C05 at 0, voice OP_WRONG_01 at 0 with hold duration, live_region announcement at 0, slam reaction at 2400ms, SFX_SLAM_01 and line disconnect sounds at 2400ms, ambient restore at 3000ms `{ms: 1500}`, dialog at 3000ms with `{id: "wrong_number", body: "TXT_WRONG_01", button: "BTN_WRONG_01"}`, focus at 3000ms; use calculateHold; return sorted beats; add JSDoc; write unit tests for slam at 2400ms, dialog at 3000ms includes string IDs in data, OP_WRONG_01 has hold duration, live_region beat present at 0
  - **Verification:** Run `node --test tests/call/beats.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)
  - **Dependencies:** Tasks 1, 2, 3, 4, and 5 must complete first

- [ ] 7. Implement buildChosenConfirmed in beats.js and its unit tests
  - **Files:** `src/call/beats.js`, `tests/call/beats.test.js`
  - **Requirements:** Req 6.1, Req 6.2, Req 6.3, Req 6.4, Req 6.5, Req 6.6, Req 6.7, Req 6.8, Req 6.9, Req 6.10, Req 6.11, Req 6.12, Req 6.13, Req 6.17
  - **Build:** Export `buildChosenConfirmed(options)` accepting captionsEnabled, reducedMotion, textMap; generate timeline with dialog dismiss C05 at 0, three Operator lines (OP_CHOSEN_01, OP_CHOSEN_02, OP_CHOSEN_03) with holds and 600ms spacing, live_region for WHISPER_01 at T3 (always), whisper sound setup at T3, WHISPER_01 voice at T3 with hold duration, WHISPER_01 caption at T3 with hold duration (only if captionsEnabled), chuckle sound at T4, CAP_CHUCKLE_01 caption at T4 (only if captionsEnabled), continue button fade-in at T5 (240ms duration), focus at T5; calculate T1=hold1+600, T2=T1+hold2+600, T3=T2+hold3+400, T4=T3+1400, T5=T4+1200; use calculateHold; return sorted beats; add JSDoc; write unit tests for three lines with 600ms spacing, WHISPER_01 voice has hold, live_region always present for WHISPER_01, WHISPER_01 caption present when captionsEnabled true and absent when false, CAP_CHUCKLE_01 present when captionsEnabled true and absent when false, timing T1-T5 correct
  - **Verification:** Run `node --test tests/call/beats.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)
  - **Dependencies:** Tasks 1, 2, 3, 4, 5, and 6 must complete first

- [x] 8. Implement getSkipTarget and getEscapeTarget in script.js and unit tests
  - **Files:** `src/call/script.js`, `tests/call/script.test.js`
  - **Requirements:** Req 7.1, Req 7.2, Req 7.3, Req 7.4, Req 7.5, Req 7.6, Req 7.7, Req 7.8, Req 7.9, Req 7.10
  - **Build:** Export `getSkipTarget(state)` returning null for FINAL_WARNING and CALLER_PROMPT, `{event: "SKIP", target: "CALLER_PROMPT"}` for CALL_CONNECTING, `{event: "SKIP", target: "PHONE_READY"}` for WRONG_NUMBER, `{event: "SKIP", target: "TIME_TUNNEL"}` for CHOSEN_CONFIRMED; export `getEscapeTarget(state)` returning `{event: "BACK", target: "PHONE_READY"}` for FINAL_WARNING, `{event: "SKIP", target: "CALLER_PROMPT"}` for CALL_CONNECTING, `{event: "WRONG", target: "WRONG_NUMBER"}` for CALLER_PROMPT, `{event: "SKIP", target: "PHONE_READY"}` for WRONG_NUMBER, `{event: "SKIP", target: "TIME_TUNNEL"}` for CHOSEN_CONFIRMED; add JSDoc; write unit tests for getSkipTarget returns null for FINAL_WARNING and CALLER_PROMPT, correct mappings for CALL_CONNECTING/WRONG_NUMBER/CHOSEN_CONFIRMED; getEscapeTarget returns correct mappings for all five states
  - **Verification:** Run `node --test tests/call/script.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)

- [ ] 9. Implement generateTimeline with validation in script.js and unit tests
  - **Files:** `src/call/script.js`, `tests/call/script.test.js`
  - **Requirements:** Req 8.1, Req 8.2, Req 8.3, Req 8.4, Req 8.5, Req 8.6, Req 8.7, Req 8.8, Req 10.1, Req 10.2, Req 10.3, Req 10.4, Req 10.5, Req 10.9, Req 7.3 (year validation)
  - **Build:** Export CALL_STATES constant; export `generateTimeline(state, options)` validating state in CALL_STATES, year is integer via Number.isInteger (throw if not), required options per state (FINAL_WARNING: year+textMap, CALLER_PROMPT: muted+textMap, WRONG_NUMBER: textMap, CHOSEN_CONFIRMED: textMap); route to appropriate builder from beats.js; freeze timeline with Object.freeze(); throw descriptive errors; add JSDoc; write unit tests for throws for invalid state name, missing year in FINAL_WARNING, non-integer year (string "1985", float 1985.5), missing muted in CALLER_PROMPT, missing textMap when required; returns frozen timeline (Object.isFrozen), returns equivalent timelines for same inputs (referential transparency), timeline ordering (ascending), all times non-negative, generates valid timeline for each state
  - **Verification:** Run `node --test tests/call/script.test.js` - all tests pass
  - **Screenshot:** Not applicable (pure function, no UI)
  - **Dependencies:** Tasks 3, 4, 5, 6, and 7 must complete first

- [ ] 10. Add reduced motion tests for Property 8
  - **Files:** `tests/call/beats.test.js`
  - **Requirements:** Req 9.1, Req 9.2, Req 9.3, Req 9.4, Req 9.5, Property 8
  - **Build:** Write unit tests comparing standard vs reduced motion timelines for buildFinalWarning, buildCallConnecting, buildWrongNumber, buildChosenConfirmed; assert core beats (sound, text, dialog, focus, transition) are identical in order and timing between variants; assert camera beats change from "dolly" to "fade" with same timing; assert receiver_tremble beat omitted in reduced motion; assert ring beats omit glow data in reduced motion; verify cue order unchanged for non-camera/non-tremble/non-ring beats
  - **Verification:** Run `node --test tests/call/beats.test.js` - all Property 8 tests pass
  - **Screenshot:** Not applicable (automated tests)
  - **Dependencies:** Tasks 3, 4, 6, and 7 must complete first

- [ ] 11. Add cue ID validation tests for Property 13
  - **Files:** `tests/call/script.test.js`
  - **Requirements:** Req 11.1, Req 11.2, Req 11.3, Req 11.5, Req 11.6, Property 13
  - **Build:** Create whitelist of valid cue IDs from design spec section 7 (OP_*, TXT_*, BTN_*, CAP_*, WHISPER_*, SFX_*, sfx/*, horror/*, camera, focus, dialog, ambient_duck, ambient_restore, heartbeat, input_guard, button_enable, live_region, ring, transition, call, slam, stretch); write unit tests that generate timeline for each state (FINAL_WARNING, CALL_CONNECTING, CALLER_PROMPT, WRONG_NUMBER, CHOSEN_CONFIRMED) and assert every beat.cueId is in the whitelist; fail test if unknown cueId found (typo detection)
  - **Verification:** Run `node --test tests/call/script.test.js` - all Property 13 tests pass
  - **Screenshot:** Not applicable (automated tests)
  - **Dependencies:** Task 9 must complete first

- [ ] 12. Run full test suite and verify all correctness properties
  - **Files:** All test files
  - **Requirements:** All Req 1-11, all 13 correctness properties
  - **Build:** No new code; run `node --test tests/call/` to verify all unit tests pass; run `npm test` (the repo gate) to verify integration; verify all 13 correctness properties pass: Property 1 (hold minimum >=2600), Property 2 (hold monotonicity), Property 3 (hold formula precision), Property 4 (timeline ordering), Property 5 (non-negative time), Property 6 (Skip determinism), Property 7 (Escape always defined), Property 8 (reduced motion core beats), Property 9 (muted timing 3200ms), Property 10 (caption-off omits captions keeps live_region), Property 11 (timeline immutability frozen), Property 12 (referential transparency), Property 13 (cueId validity); manual code review for no side effects (no DOM, timers, console, mutations, global state); manual verification all JSDoc annotations present on exported functions
  - **Verification:** Run `node --test tests/call/` passes with no failures; run `npm test` passes; manual code review confirms no side effects; manual verification confirms complete JSDoc
  - **Screenshot:** Not applicable (automated tests and code review)
  - **Dependencies:** All tasks 1-11 must complete first

---

## Task Dependency Graph

```json
{
  "waves": [
    {
      "name": "Foundation",
      "tasks": [1, 2, 8]
    },
    {
      "name": "State Builders (Sequential)",
      "tasks": [3, 4, 5, 6, 7]
    },
    {
      "name": "API Integration",
      "tasks": [9]
    },
    {
      "name": "Validation Tests",
      "tasks": [10, 11]
    },
    {
      "name": "Verification",
      "tasks": [12]
    }
  ]
}
```

**Build order:**
1. Wave 1 (Foundation): Task 1 (hold.js), Task 2 (beat helpers), Task 8 (Skip/Escape) - no dependencies, can be parallel
2. Wave 2 (State Builders): Tasks 3-7 run sequentially (each edits src/call/beats.js) - Task 3 depends on Task 2, each subsequent task depends on all previous
3. Wave 3 (API): Task 9 (generateTimeline) - depends on Tasks 3-8
4. Wave 4 (Validation): Task 10 (Property 8 tests) depends on Tasks 3,4,6,7; Task 11 (Property 13 tests) depends on Task 9 - can be parallel
5. Wave 5 (Verification): Task 12 - depends on all tasks 1-11

---

## Notes

### Test Coverage
- Unit tests written with each implementation task (Tasks 1-9)
- Property-based tests for hold rule (Task 1)
- Reduced motion validation (Task 10, Property 8)
- Cue ID validation (Task 11, Property 13)
- All 13 correctness properties verified (Task 12)

### Sequential State Builder Implementation
Tasks 3-7 must run one at a time because they all edit the same file (src/call/beats.js).

### No UI Components
All verification via unit tests, no screenshots needed for any task.

### Estimated Effort
- Implementation with tests: Tasks 1-9 (~760 lines total: 360 code + 400 tests)
- Validation tests: Tasks 10-11 (~100 lines)
- Verification: Task 12 (code review)

### Completion Criteria
- All 12 tasks checked off
- `node --test tests/call/` passes with no failures
- `npm test` passes (repo gate)
- All JSDoc annotations present
- No side effects in code review
- All requirements (Req 1-11) covered
- All 13 correctness properties verified

---
