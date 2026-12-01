# Requirements Document

> Status: superseded. A parallel prompt-by-prompt build made the whole S04–S05 call (`src/call/scene.js`, `src/call/timing.js`), so tasks 1–7 and 9–12 will not be built. Task 8 (`src/call/script.js`) is built, and the call scene reads it.

## Introduction

### Purpose
### Scope

**In scope:**
- Pure JavaScript ES module generating timed beat lists
- Implementation of the hold rule formula: `max(2600, 60 × characters + 800)` ms
- Per-state beat timeline generation for all call states
- Muted variant support (C05 buttons enable at 3200 ms)
- Captions-off variant support
- Repeat-call title handling (`OP_REPEAT_01`)
- Skip and Escape event mapping with one skip per state

**Out of scope:**
- DOM manipulation or UI rendering
- Three.js camera movements
- Audio playback or sound file loading
- Audio wiring implementation
- Changes to `src/reactions/phone.js` (WHISPER_02 removal)
- Prototypes, board files, dare files, CI/hooks, GitHub workflows

### Stakeholders

- **Primary user:** PhoneCallDirector module
- **Design source:** the S04–S05 call design (not in this repository)
- **State machine:** `src/experience/machine.js`
- **Testing framework:** Node.js built-in test runner (`node --test`)

---

## Glossary

| Term | Definition |
|---|---|
| **Beat** | A single timed event in the call sequence containing a cue ID and timestamp |
| **Cue** | An identifier for a specific action (voice line, camera move, dialog display, sound effect) |
| **Hold** | The duration a voice line or caption remains visible, calculated by the hold rule |
| **Hold rule** | Formula: `max(2600, 60 × character_count + 800)` milliseconds |
| **State** | One of the experience machine states: `FINAL_WARNING`, `CALL_CONNECTING`, `CALLER_PROMPT`, `WRONG_NUMBER`, `CHOSEN_CONFIRMED` |
| **Timeline** | Ordered sequence of beats for a specific state and path through the call |
| **Muted variant** | Timeline modification when audio is disabled (affects timing of interactive elements) |
| **Captions-off variant** | Timeline modification when captions are disabled (omits caption-only cues) |
| **Repeat call** | Second or subsequent call in the same session (uses `OP_REPEAT_01` instead of `OP_CALL_01`) |
| **Skip** | User action to advance through automatic sequences; one skip allowed per state |
| **Escape** | User action (typically Escape key) to exit or go back; mapped per state |

---

## Requirements

### Requirement 1: Hold Rule Calculation

**User Story:** As the PhoneCallDirector, I want to calculate how long each voice line or caption should remain visible, so that users have sufficient time to read the content regardless of sound settings.

#### Acceptance Criteria

1. THE system SHALL apply the formula `max(2600, 60 × character_count + 800)` milliseconds.
2. THE system SHALL count all characters in the string (letters, spaces, punctuation), THE system SHALL count them accurately.
3. IF the calculated duration is less than 2600 ms, THEN, THE system SHALL return 2600 ms as the minimum hold.
4. IF the calculated duration exceeds 2600 ms, THEN, THE system SHALL return the calculated value.
5. THE system SHALL expose a pure function `calculateHold(text: string): number` that implements this calculation.

#### Correctness Properties

1. **Minimum guarantee:** For any input string, `calculateHold(text) >= 2600`
2. **Monotonicity:** For strings where `text1.length <= text2.length`, then `calculateHold(text1) <= calculateHold(text2)`
3. **Formula precision:** `calculateHold(text) === Math.max(2600, 60 * text.length + 800)`

---

### Requirement 2: FINAL_WARNING State Timeline

**User Story:** As the PhoneCallDirector, I want a complete beat timeline for the `FINAL_WARNING` state, so that I can sequence the warning dialog, ambient changes, and user choices.

#### Acceptance Criteria

1. WHILE in state `FINAL_WARNING`, THE system SHALL generate a timeline starting at time 0.
2. WHEN the timeline reaches 2400 ms, THE timeline SHALL include an ambience duck of 6 dB over 1200 ms.
3. THE timeline SHALL include a beat for camera move `S04_phone` at time 2400 ms with duration 1800 ms.
4. THE timeline SHALL include a beat for dialog `C04` display at time 4200 ms.
5. THE C04 dialog beat SHALL include `data.year` property for year display.
6. THE timeline SHALL include a beat for focus assignment to button `Call the Number` at time 4200 ms.
7. THE timeline SHALL include a beat for starting `horror/warning_heartbeat_low` loop at time 2400 ms.
8. THE timeline SHALL include a 400 ms input guard preventing button activation immediately after dialog appearance.
9. WHEN the user triggers `SCARED` event, THE system SHALL include beats for: dialog dismissal, `OP_ABORT_01` voice for its hold duration, camera move from `S04_phone` to `S03_dial` (1400 ms dolly), heartbeat fade out over 800 ms, and ambient restoration over 1200 ms.
10. WHEN the user triggers `BACK` event, THE system SHALL use the same sequence as `SCARED` but omit the `OP_ABORT_01` voice line.
11. WHEN the user triggers `CALL` event, THE system SHALL indicate transition to `CALL_CONNECTING` state.

#### Correctness Properties

1. **Timeline ordering:** All beats SHALL be ordered by ascending timestamp.
2. **Time non-negativity:** All beat timestamps SHALL be >= 0.
3. **State consistency:** All cues in the timeline SHALL be valid for the `FINAL_WARNING` state per the design spec.

---

### Requirement 3: CALL_CONNECTING State Timeline

**User Story:** As the PhoneCallDirector, I want a complete beat timeline for the `CALL_CONNECTING` state, so that I can orchestrate the receiver lift, dial tone, ring sequence, and call answer.

#### Acceptance Criteria

1. WHILE in state `CALL_CONNECTING`, THE system SHALL generate a timeline starting at time 0.
2. THE timeline SHALL include a beat for status text `TXT_CONNECT_01` display at time 0.
3. THE timeline SHALL include a beat for receiver tremble effect at time 0 with duration 600 ms.
4. THE timeline SHALL include a beat for sound cue `sfx/phone_line_connect` at time 0.
5. THE timeline SHALL include a beat for receiver lift (`call` reaction) at time 800 ms with duration 1600 ms.
6. THE timeline SHALL include a beat for camera move `S05_receiver` at time 800 ms with duration 2400 ms.
7. THE timeline SHALL include a beat for sound cue `sfx/phone_dial_tone` at time 2600 ms with duration 1200 ms.
8. THE timeline SHALL include beats for three ring sequences at times 4200 ms, 6600 ms, and 9000 ms.
9. WHEN each ring occurs, THE system SHALL include beats for dial-face glow (15% rise/fall, 400 ms) and sound cue `sfx/phone_ring_line_01`.
10. THE timeline SHALL include a beat for ambient duck to -30 dB at time 9500 ms over 300 ms.
11. THE timeline SHALL include beats for sound cues `horror/operator_static_entry` and `sfx/phone_pickup_click` at time 11500 ms.
12. THE timeline SHALL indicate transition to `CALLER_PROMPT` state via `ANSWERED` event at time 11500 ms.
13. WHEN the user triggers `SKIP` event, THE system SHALL provide an immediate transition to `CALLER_PROMPT`.
14. WHERE Skip is triggered in `CALL_CONNECTING`, THE essential cues SHALL be: stop rings and dial tone, camera move to `S05_receiver` via 300 ms fade, receiver to floating rest position, then immediate `CALLER_PROMPT` state entry.

#### Correctness Properties

1. **Ring sequence integrity:** The three rings SHALL occur at exactly 4200 ms, 6600 ms, and 9000 ms.
2. **Total duration:** The unskipped `CALL_CONNECTING` timeline SHALL span 11500 ms.
3. **Skip availability:** The skip target SHALL be defined for this state.

---

### Requirement 4: CALLER_PROMPT State Timeline

**User Story:** As the PhoneCallDirector, I want timelines for both the first call and repeat call variants of the `CALLER_PROMPT` state, so that the Operator's question and button enablement are correctly timed.

#### Acceptance Criteria

1. WHILE in state `CALLER_PROMPT` and it is the first call, THE system SHALL generate a timeline using cue `OP_CALL_01`.
2. WHILE in state `CALLER_PROMPT` and it is a repeat call in the same session, THE system SHALL generate a timeline using cue `OP_REPEAT_01` instead.
3. THE timeline SHALL include a beat for dialog `C05` display at time 0.
4. THE timeline SHALL include a beat for eyebrow text `TXT_CALL_01` at time 0.
5. THE timeline SHALL include a beat for the Operator voice cue (`OP_CALL_01` or `OP_REPEAT_01`) at time 0.
6. THE timeline SHALL include a beat for button state change from `aria-disabled` to enabled.
7. WHERE audio is enabled, THE system SHALL set button enable time to trigger on a `voiceEnd` signal from the director.
8. WHERE audio is muted, THE system SHALL set button enable time to 3200 ms.
9. THE timeline SHALL include a beat for focus assignment to button `I am the chosen one!` when buttons are enabled.
10. WHEN the user triggers `WRONG` event (including via Escape key), THE system SHALL indicate transition to `WRONG_NUMBER` state.
11. WHEN the user triggers `CHOSEN` event, THE system SHALL indicate transition to `CHOSEN_CONFIRMED` state.

#### Correctness Properties

1. **Muted timing guarantee:** When muted, buttons SHALL always enable at exactly 3200 ms.
2. **Voice-based timing:** When unmuted, button enable time SHALL be determined by a `voiceEnd` signal from the director.
3. **Repeat call detection:** The system SHALL provide a mechanism to distinguish first vs. repeat calls.

---

### Requirement 5: WRONG_NUMBER State Timeline

**User Story:** As the PhoneCallDirector, I want a complete beat timeline for the `WRONG_NUMBER` state, so that I can execute the operator's angry response, receiver slam, and return to dial interface.

#### Acceptance Criteria

1. WHILE in state `WRONG_NUMBER`, THE system SHALL generate a timeline starting at time 0.
2. THE timeline SHALL include a beat for dialog `C05` dismissal at time 0.
3. THE timeline SHALL include a beat for Operator voice cue `OP_WRONG_01` at time 0 with its calculated hold duration.
4. THE timeline SHALL include a beat for the Operator text display in the live region at time 0.
5. THE timeline SHALL include a beat for the `slam` reaction (receiver slams onto cradle) at time 2400 ms.
6. THE timeline SHALL include beats for sound cues `SFX_SLAM_01` and `sfx/phone_line_disconnect` at time 2400 ms.
7. THE timeline SHALL include a beat for ambient restoration to bed level at time 3000 ms over 1500 ms.
8. THE timeline SHALL include beats for dialog display with `TXT_WRONG_01` body text and `BTN_WRONG_01` button at time 3000 ms.
9. THE timeline SHALL include a beat for focus assignment to `Try calling again` button at time 3000 ms.
10. WHERE the user triggers `DONE` or `SKIP` events, THE system SHALL indicate transition to `PHONE_READY` state (S03) with cleared year.
11. WHEN the user triggers `SKIP` event via Escape key, THE system SHALL use the same transition as `DONE`.

#### Correctness Properties

1. **State cleanup:** The transition SHALL indicate that the selected year must be cleared.
2. **Focus restoration:** The target state SHALL receive focus on the dial panel section.
3. **Slam timing:** The slam reaction SHALL occur at exactly 2400 ms after state entry.

---

### Requirement 6: CHOSEN_CONFIRMED State Timeline

**User Story:** As the PhoneCallDirector, I want a complete beat timeline for the `CHOSEN_CONFIRMED` state, so that I can sequence the three Operator lines, the whisper, the chuckle, and the Continue button.

#### Acceptance Criteria

1. WHILE in state `CHOSEN_CONFIRMED`, THE system SHALL generate a timeline starting at time 0.
2. THE timeline SHALL include a beat for dialog `C05` dismissal at time 0.
3. THE timeline SHALL include sequential beats for Operator voice cues `OP_CHOSEN_01`, `OP_CHOSEN_02`, and `OP_CHOSEN_03`.
4. WHEN each Operator cue is displayed, THE system SHALL use its calculated hold duration plus 600 ms spacing between lines.
5. THE timeline SHALL calculate time T1 as the end of `OP_CHOSEN_03` hold duration plus 400 ms.
6. THE timeline SHALL include a beat for caption `WHISPER_01` at time T1.
7. THE timeline SHALL include beats for sound cues `horror/second_voice_pan` and `WHISPER_01` voice at time T1.
8. THE timeline SHALL calculate time T2 as T1 plus 1400 ms.
9. THE timeline SHALL include a beat for sound cue `horror/operator_chuckle` at time T2.
10. WHERE captions are enabled, THE system SHALL include a beat for caption `CAP_CHUCKLE_01` at time T2.
11. THE timeline SHALL calculate time T3 as T2 plus 1200 ms.
12. THE timeline SHALL include a beat for button `BTN_CALL_03` fade-in at time T3 with 240 ms duration.
13. THE timeline SHALL include a beat for focus assignment to `Continue the call` button at time T3.
14. WHEN the user triggers `Continue the call` button, THE system SHALL include beats for the `stretch` reaction and reverse orchestral phrase.
15. WHEN the user triggers `DONE` event, THE system SHALL indicate transition to `TIME_TUNNEL` state (S06).
16. WHEN the user triggers `SKIP` event, THE system SHALL provide immediate transition to `TIME_TUNNEL` state.
17. WHERE Skip is triggered in `CHOSEN_CONFIRMED`, THE essential cues SHALL be: none of the remaining voice lines, whisper, or chuckle; only the transition to `TIME_TUNNEL`.
18. WHERE captions are disabled, THE timeline SHALL omit caption-only beats (`WHISPER_01` caption, `CAP_CHUCKLE_01`).

#### Correctness Properties

1. **No auto-advance:** The timeline SHALL NOT automatically advance to the next state; user interaction is required.
2. **Whisper exclusion:** The timeline SHALL NOT include `WHISPER_02` cue (that belongs to S06/TIME_TUNNEL).
3. **Caption conditional:** Caption beats SHALL only appear when captions are enabled.
4. **Sequential timing:** Each Operator line SHALL start after the previous line's hold duration plus 600 ms.

---

### Requirement 7: Skip and Escape Event Mapping

**User Story:** As the PhoneCallDirector, I want clear mappings of Skip and Escape events for each state, so that user navigation controls work consistently throughout the call sequence.

#### Acceptance Criteria

1. WHILE in state `FINAL_WARNING`, THE system SHALL NOT provide a Skip mapping (dialog choices are the navigation).
2. WHERE the state is `FINAL_WARNING` and the user triggers Escape, THE system SHALL map to `BACK` event returning to dial with year kept.
3. WHILE in state `CALL_CONNECTING`, THE system SHALL map Skip to immediate transition to `CALLER_PROMPT` state.
4. WHERE the state is `CALL_CONNECTING` and the user triggers Escape, THE system SHALL map to `SKIP` event (same as Skip button).
5. WHILE in state `CALLER_PROMPT`, THE system SHALL NOT provide a Skip mapping (dialog choices are the navigation).
6. WHILE in state `CALLER_PROMPT` and the user triggers Escape, THE system SHALL map to `WRONG` event (decline call).
7. WHILE in state `WRONG_NUMBER`, THE system SHALL map Skip to `SKIP` event returning to dial.
8. WHERE the state is `WRONG_NUMBER` and the user triggers Escape, THE system SHALL map to `SKIP` event (same as Skip button).
9. WHILE in state `CHOSEN_CONFIRMED`, THE system SHALL map Skip to immediate transition to `TIME_TUNNEL` state.
10. WHERE the state is `CHOSEN_CONFIRMED` and the user triggers Escape, THE system SHALL map to `SKIP` event (same as Skip button).
11. THE system SHALL enforce that each state accepts at most one Skip action per state entry.
12. IF a Skip is triggered during a fade or transition, THEN, THE system SHALL ignore duplicate Skip commands until the next state is reached.

#### Correctness Properties

1. **One skip per state:** Each state entry SHALL consume at most one Skip command.
2. **Escape consistency:** Escape SHALL always provide a way out (back or decline) from every state.
3. **Skip exclusivity:** States with dialog choices SHALL NOT offer Skip (dialog buttons are the progression).

---

### Requirement 8: Timeline Data Structure

**User Story:** As the PhoneCallDirector, I want a well-defined data structure for timelines and beats, so that I can parse and execute the script reliably.

#### Acceptance Criteria

1. THE system SHALL define a Beat type with the following properties:
   - `time: number` — milliseconds from state entry
   - `cueId: string` — identifier of the action to execute
   - `duration?: number` — optional duration in milliseconds for timed effects
   - `data?: object` — optional parameters for the cue
2. THE system SHALL define a Timeline type as an array of Beat objects.
3. THE system SHALL sort all generated timelines beats by ascending time.
4. THE system SHALL provide a function `generateTimeline(state, options)` that returns a Timeline.
5. THE options parameter SHALL include:
   - `muted: boolean` — whether audio is disabled
   - `captionsEnabled: boolean` — whether captions are shown
   - `repeatCall: boolean` — whether this is a repeat call in the session
   - `year: number` — the dialed year (only used in C04 beat data)
   - `textMap: object` — mapping of string IDs to text for hold duration calculation
6. THE system SHALL validate that all cueIds reference valid identifiers from the design spec.
7. THE system SHALL provide a function `getSkipTarget(state)` that returns the Skip event and target state, or null if Skip is not available.
8. THE system SHALL provide a function `getEscapeTarget(state)` that returns the Escape event and target state.

#### Correctness Properties

1. **Timeline immutability:** Generated timelines SHALL be immutable (frozen objects or structurally read-only).
2. **Cue ID validity:** All cueIds SHALL match the design spec IDs (no typos or undefined cues).
3. **Time ordering:** For any Timeline, `beats[i].time <= beats[i+1].time` for all valid i.
4. **Non-negative time:** All beat times SHALL be >= 0.

---

### Requirement 9: Reduced Motion Variant

**User Story:** As the PhoneCallDirector, I want to generate timeline variants for reduced motion settings, so that users with motion sensitivity can experience the call with appropriate visual adjustments.

#### Acceptance Criteria

1. THE system SHALL accept a `reducedMotion: boolean` option in timeline generation.
2. WHERE `reducedMotion` is true and a camera move uses `dolly`, THE system SHALL replace it with `fade` transition.
3. WHERE `reducedMotion` is true, THE system SHALL maintain the same cue order and event progression as the standard timeline.
4. THE reduced motion timeline SHALL NOT alter voice line hold durations or button enable timings.
5. THE script SHALL only name the reaction cue; reaction variants (call 400 ms, slam eased, stretch none, no tremble) SHALL be selected by `src/motion/reaction-player.js`.

#### Correctness Properties

1. **Timing preservation:** Audio cues and dialog timings SHALL remain identical between motion variants.
2. **Accessibility equivalence:** Reduced motion SHALL provide the same narrative and interaction points as standard motion.
3. **Reaction delegation:** The script SHALL NOT modify or choose reaction variants; it only names reactions.

---

### Requirement 10: Pure Module Design

**User Story:** As a developer integrating the call script module, I want it to be a pure ES module with no side effects, so that I can test it reliably and use it in any JavaScript environment.

#### Acceptance Criteria

1. THE module SHALL be written as an ES module using `export` syntax.
2. THE module SHALL contain no top-level side effects (no DOM access, no network calls, no timers, no console output).
3. THE module SHALL not import or depend on Three.js, DOM APIs, or audio playback libraries.
4. THE module SHALL export pure functions that return data structures without mutation.
5. THE module SHALL be compatible with Node.js >= 22 when imported with `.js` extension.
6. THE module SHALL be testable using Node.js built-in test runner (`node --test`).
7. WHERE the module references string content, THE system SHALL import it from a separate data module or accept it as parameters.
8. THE module SHALL not read from or write to the filesystem, localStorage, or any persistent storage.
9. THE module SHALL throw descriptive errors for invalid input (unsupported state, missing required options).
10. THE module SHALL include JSDoc comments for all exported functions with parameter types and return types.

#### Correctness Properties

1. **Referential transparency:** Calling `generateTimeline(state, options)` with the same arguments SHALL always return an equivalent timeline.
2. **No side effects:** Calling any exported function SHALL not modify global state, the DOM, or any external system.
3. **Testability:** All exported functions SHALL be unit-testable without mocking DOM or browser APIs.
4. **Type safety:** JSDoc type annotations SHALL accurately describe all function signatures.

---

### Requirement 11: String Content Integration

**User Story:** As the PhoneCallDirector, I want the script module to reference canonical string IDs from the design spec, so that dialogue and UI text remain consistent with the approved copy.

#### Acceptance Criteria

1. THE system SHALL reference string IDs as defined in the call design's string list.
2. WHERE a beat requires display text, THE system SHALL use the exact string ID (e.g., `OP_VALID_01`, `TXT_CONNECT_01`, `BTN_OUT_01`).
3. THE system SHALL NOT embed the actual text content in the timeline; it SHALL use only string IDs.
4. THE system SHALL accept character count for the hold rule via one of:
   - Accept a string lookup function as a parameter, OR
   - Accept pre-calculated hold durations in the options, OR
   - Provide a separate function to pre-calculate holds from a string dictionary
5. THE system SHALL document which string IDs are used by each state's timeline.
6. THE system SHALL ensure all string IDs it matches the approved design spec list.

#### Correctness Properties

1. **Single source of truth:** String content SHALL NOT be duplicated; only IDs are stored in timelines.
2. **ID validity:** All string IDs SHALL be documented in the design spec section 7.
3. **Lookup independence:** The timeline generator SHALL NOT perform string lookups itself; it depends on caller-provided mappings or pre-calculated values.


---

## Open Questions and Conflicts

### 4.1 String Content Sourcing

**Question:** Should the script module import string content from a central strings file, or should it accept a string dictionary as a parameter?

**Conflict:** The design spec lists all string IDs and content, but doesn't specify how the script module should access them. Three options:
1. Import from a shared `src/strings/call.js` module
2. Accept a `strings` parameter in `generateTimeline(state, options)`
3. Accept pre-calculated hold durations in options

**Impact:** Affects module API design and testing strategy.

**Resolution:** The caller SHALL pass a text map (string ID to text) used only for calculating hold durations.

**Status:** Resolved.

---

### 4.2 Repeat Call Detection Mechanism

**Question:** How should the script module determine if this is a repeat call (to use `OP_REPEAT_01` instead of `OP_CALL_01`)?

**Sources:**
- Design spec states: "on a repeat call in the same session"
- Machine.js doesn't track call count in state
- Project spec mentions "Return visit: quicker access" but doesn't specify session tracking

**Conflict:** The state machine (`src/experience/machine.js`) doesn't include a call counter in its state object. The script module needs either:
1. A `repeatCall: boolean` option passed by the director
2. Access to session state (violates pure module design)
3. A `callCount` property added to machine state

**Impact:** Affects whether the script can be purely functional or needs external state.

**Resolution:** A `repeatCall: boolean` option SHALL be passed by the director.

**Status:** Resolved.

---

### 4.3 WHISPER_02 Responsibility

**Question:** Where should `WHISPER_02` ("Remember...") be played?

**Conflict:**
- The design spec states: "remove the cue from `stretch` [reaction], and let S06 fire `WHISPER_02`"
- This requirement spec excludes the WHISPER_02 change in src/reactions/phone.js from scope
- The call script (S04-S05) should NOT include WHISPER_02

**Clarification:** The call script correctly omits WHISPER_02 (it belongs to TIME_TUNNEL/S06). The note in the design spec is a reminder for the reactions file change, which is out of scope for this module.

**Status:** Not a conflict; confirmed exclusion.

---

### 4.4 WRONG_NUMBER Skip Behavior

**Question:** Does `WRONG_NUMBER` state accept Skip?

**Conflict:**
- The design spec's Skip table shows no Skip for `WRONG_NUMBER`
- The design spec states: "Escape and Skip send `SKIP`"
- Machine.js (`src/experience/machine.js`) defines `WRONG_NUMBER: { SKIP: freshPhone }`

**Resolution:** Skip and Escape both send `SKIP` in `WRONG_NUMBER` state, returning to the dial with cleared year. The design's Skip table entry was incomplete.

**Status:** Resolved; both Skip and Escape map to `SKIP` event.

---

### 4.5 Skip During Transitions

**Question:** What exactly constitutes a "transition" or "fade" where Skip should be ignored?

**Design spec:** "A second press during a fade does nothing"

**Ambiguity:** 
- Does this mean any camera move?
- Only opacity fades?
- Dialog animations?
- Any beat with `duration` property?

**Impact:** Affects skip prevention logic and what counts as "in transition."

**Resolution:** The script SHALL allow one Skip per state entry. Ignoring presses during fades is the director\'s responsibility, not the script\'s.

**Status:** Resolved.

---

### 4.6 Camera Move Representation

**Question:** How should camera moves be represented in the beat data structure?

**The design spec references:**
- `S04_phone` (camera target name)
- `dolly` (camera move type)
- Duration in ms
- `fade` for reduced motion

**Options:**
1. Store as string: `cueId: "camera_S04_phone_dolly_1800"`
2. Store as structured data: `{ cueId: "camera", data: { target: "S04_phone", type: "dolly", duration: 1800 } }`
3. Store as separate director command outside beat structure

**Impact:** Affects beat data structure design and director integration.

**Resolution:** Camera beats SHALL use structured data: `{ shot, move, ms }` where `shot` is the target (e.g., "S04_phone"), `move` is the type (e.g., "dolly" or "fade"), and `ms` is duration.

**Status:** Resolved.

---

### 4.7 Ambient Duck Specification

**Question:** How should audio level changes (ambient duck, restoration) be specified?

**Design spec references:**
- "Ambience ducks 6 dB over 1200 ms"
- "Ambience to −30 dB over 300 ms"
- "Ambience back to its bed level over 1500 ms"

**Ambiguity:**
- What is "bed level" in dB?
- Are these absolute levels or relative changes?
- Should the script module specify audio levels, or just cue IDs like `ambient_duck`?

**Impact:** Determines if timeline includes audio engineering details or just semantic cues.

**Resolution:** Audio beats SHALL use semantic cue IDs plus the dB and ms values from the design spec as structured data properties.

**Status:** Resolved.

---

### 4.8 Focus Management

**Question:** Should focus assignment be explicit beats, or implied by dialog/button appearance?

**Design spec includes:** "Focus on `Call the Number`", "focus on the dial panel section"

**Ambiguity:**
- Should the script generate explicit `{ cueId: "focus", data: { target: "btn_call" } }` beats?
- Or is focus management the director's responsibility based on dialog state?

**Impact:** Affects beat count and whether script module needs knowledge of DOM element IDs.

**Resolution:** Focus assignment SHALL be an explicit beat in the timeline.

**Status:** Resolved.

---

### 4.9 Reduced Motion Effect Specifics

**Question:** Exactly which effect cues should be generated for reduced motion?

**The design spec states:** "no camera glide (fades only), no tremble, no stretch, no shake"

**Ambiguity:**
- Should reduced motion timelines include beats for these effects marked as "disabled"?
- Or should those beats be omitted entirely?
- If the `call` reaction has a reduced variant (400 ms), should the beat duration change, or should it include `data: { reduced: true }`?

**Impact:** Affects whether reduced motion is a filter on standard timeline or generates different beats.

**Resolution:** Resolved by R-4. Reduced-motion variants of reactions are chosen by `src/motion/reaction-player.js`. The script only replaces `dolly` camera moves with `fade` transitions; reaction cues remain unchanged.

**Status:** Resolved.

---

### 4.10 Hold Rule for Non-Voice Cues

**Question:** Does the hold rule apply only to voice lines, or also to text-only UI elements?

**Design spec:** Hold rule is mentioned for voice lines and captions

**Ambiguity:**
- Should `TXT_CONNECT_01` ("CONNECTING... DO NOT HANG UP.") use the hold rule?
- What about dialog body text that isn't spoken?

**Observation:** The design spec applies holds to operator lines which ARE displayed as text. But status messages and dialog body text may have different hold requirements.

**Impact:** Affects which cues use `calculateHold()`.

**Resolution:** The hold rule SHALL apply to spoken Operator lines and the `WHISPER_01` caption only. Other UI text elements use fixed timings from the design spec.

**Status:** Resolved.

---

### 4.11 Error Handling Strategy

**Question:** Should timeline generation throw errors for invalid states, or return null/error objects?

**Options:**
1. Throw descriptive errors (matches Requirement 10)
2. Return `{ success: false, error: string }` result objects
3. Return empty timeline and log warnings

**Impact:** Affects error handling in the PhoneCallDirector and testing approach.

**Resolution:** Timeline generation SHALL throw descriptive errors for invalid input (unsupported state, missing required options).

**Status:** Resolved by Requirement 10.

---

## Summary

This requirements document specifies a pure, testable call script module that transforms the S04-S05 design into executable beat timelines. The module outputs cue IDs and timestamps only, delegating all rendering, audio, and DOM work to the PhoneCallDirector.

**Key design decisions:**
- Pure functional module with no side effects
- Hold rule formula: `max(2600, 60 × characters + 800)` ms
- Per-state timeline generation with muted, captions-off, and reduced-motion variants
- Skip and Escape mapping per state
- String ID references only (no embedded content)
- Structured beat data with time, cueId, optional duration and data

**Dependencies:**
- Design spec: the S04–S05 call design (not in this repository)
- State machine: `src/experience/machine.js`
- String definitions: TBD (see open question 4.1)

**Next steps:**
1. Resolve the open questions
2. Design phase: Define API signatures, data structures, and module exports
3. Implementation: Write `src/call/script.js` with full test coverage
