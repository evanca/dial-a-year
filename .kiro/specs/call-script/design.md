# Design Document

> Status: superseded. A parallel prompt-by-prompt build made the whole S04–S05 call (`src/call/scene.js`, `src/call/timing.js`), so tasks 1–7 and 9–12 will not be built. Task 8 (`src/call/script.js`) is built, and the call scene reads it.

## Overview

### 1.1 Purpose

This document specifies the technical design for the call script module, a pure JavaScript ES module that generates clock-driven beat timelines for the S04-S05 call sequence. The module transforms the approved call design into executable data structures that the `PhoneCallDirector` will interpret and play.

### 1.2 Design Goals

1. **Purity:** No side effects, no DOM access, no timers, no audio playback
2. **Testability:** All functions unit-testable with Node.js built-in test runner
3. **Clarity:** Beat timelines explicitly defined as data, not hidden in imperative code
4. **Modularity:** Small, focused modules with clear responsibilities
5. **Type safety:** Complete JSDoc annotations for all public interfaces

### 1.3 Scope

**In scope:**
- Hold duration calculation (Req 1)
- Timeline generation for all five call states (Req 2-6)
- Skip and Escape event mapping (Req 7)
- Beat data structures (Req 8)
- Muted, captions-off, and reduced-motion variants (Req 4, 6, 9)
- String ID references with text map for hold calculation (Req 11)

**Out of scope:**
- Beat execution (director's responsibility)
- Audio playback, camera control, DOM manipulation
- String content storage (caller provides text map)
- State machine logic (lives in `src/experience/machine.js`)

### 1.4 Module Structure

The implementation is split into three small modules:

| Module | File | Purpose | Lines (est.) |
|--------|------|---------|--------------|
| Hold calculator | `src/call/hold.js` | Implements the hold rule formula | ~30 |
| Beat builders | `src/call/beats.js` | Constructs beat arrays per state | ~250 |
| Timeline generator | `src/call/script.js` | Public API, orchestrates beat generation | ~80 |

**Test files:**
- `tests/call/hold.test.js` — Hold rule property-based tests
- `tests/call/beats.test.js` — Beat array validation per state
- `tests/call/script.test.js` — Integration tests, Skip/Escape mapping

Total estimated implementation: ~360 lines of code, ~400 lines of tests.

### 1.5 Dependencies

- **Runtime:** None (pure JS, no imports except internal)
- **Development:** `node:test`, `node:assert` (built-in)
- **Node version:** >= 22 (as per project standard)

---

## Architecture

### 2.1 Data Flow

```
┌─────────────────────────────────────────────────────────────┐
│ PhoneCallDirector                                           │
│ (caller)                                                    │
└────────────────┬────────────────────────────────────────────┘
                 │
                 │ calls generateTimeline(state, options)
                 ▼
┌─────────────────────────────────────────────────────────────┐
│ src/call/script.js                                          │
│ • Validates inputs                                          │
│ • Routes to appropriate state builder                       │
│ • Returns immutable Timeline                                │
└────────────┬───────────────────────────────┬────────────────┘
             │                               │
             │ imports                       │ imports
             ▼                               ▼
┌────────────────────────┐    ┌─────────────────────────────┐
│ src/call/hold.js       │    │ src/call/beats.js           │
│ • calculateHold()      │    │ • buildFinalWarning()       │
│                        │    │ • buildCallConnecting()     │
│                        │    │ • buildCallerPrompt()       │
│                        │    │ • buildWrongNumber()        │
│                        │    │ • buildChosenConfirmed()    │
└────────────────────────┘    └─────────────────────────────┘
```

### 2.2 Control Flow

1. **Director calls** `generateTimeline(state, options)` with:
   - `state`: one of `FINAL_WARNING`, `CALL_CONNECTING`, `CALLER_PROMPT`, `WRONG_NUMBER`, `CHOSEN_CONFIRMED`
   - `options`: `{ muted, captionsEnabled, repeatCall, reducedMotion, year, textMap }`

2. **Validator** checks state validity and required options (Req 10)

3. **Router** selects the appropriate builder function from `beats.js`

4. **Builder** constructs beat array:
   - Calls `calculateHold(stringId, textMap)` for voice lines
   - Applies variant logic (muted, captions, reduced motion)
   - Returns beats sorted by time

5. **Freezer** makes timeline immutable (Req 8.1)

6. **Return** Timeline to director for execution

### 2.3 State Mapping

| Experience State | Builder Function | Skip Allowed | Escape Maps To |
|------------------|------------------|--------------|----------------|
| `FINAL_WARNING` | `buildFinalWarning()` | No | `BACK` |
| `CALL_CONNECTING` | `buildCallConnecting()` | Yes → `CALLER_PROMPT` | `SKIP` |
| `CALLER_PROMPT` | `buildCallerPrompt()` | No | `WRONG` |
| `WRONG_NUMBER` | `buildWrongNumber()` | Yes → `PHONE_READY` | `SKIP` |
| `CHOSEN_CONFIRMED` | `buildChosenConfirmed()` | Yes → `TIME_TUNNEL` | `SKIP` |

(Req 7)

### 2.4 Error Handling Strategy

**Fail fast with descriptive errors** (Req 10):
- Invalid state name → `Error: Unsupported state: "${state}". Expected one of: FINAL_WARNING, ...`
- Missing required option → `Error: Missing required option: year`
- Invalid year → `Error: year must be a number between 1940 and 2025, got: ${year}`
- Missing string in textMap → `Error: String ID "${id}" not found in textMap`

All errors thrown synchronously during `generateTimeline()` call.

---
## Components and Interfaces

### 3.1 src/call/hold.js

**Purpose:** Implements the hold rule formula (Req 1).

**Exports:**

```javascript
/**
 * Calculate hold duration for a text string using the hold rule.
 * Formula: max(2600, 60 × character_count + 800) milliseconds
 * 
 * @param {string} stringId - String identifier (e.g., "OP_CALL_01")
 * @param {Object.<string, string>} textMap - Map of string IDs to text content
 * @returns {number} Hold duration in milliseconds (>= 2600)
 * @throws {Error} If stringId not found in textMap
 * 
 * @example
 * const hold = calculateHold("OP_CALL_01", { "OP_CALL_01": "Who is this?" });
 * // Returns: 2600 (minimum)
 */
export function calculateHold(stringId, textMap) { ... }
```

**Implementation notes:**
- Lookup `textMap[stringId]`, throw if not found
- Count `text.length` (all characters including spaces and punctuation)
- Return `Math.max(2600, 60 * text.length + 800)`

**Correctness properties (Req 1):**
1. Minimum guarantee: result >= 2600
2. Monotonicity: longer text → longer or equal hold
3. Formula precision: exact match to spec formula

---

### 3.2 src/call/beats.js

**Purpose:** Constructs beat arrays for each state.

**Exports:**

```javascript
/**
 * Build timeline for FINAL_WARNING state.
 * @param {Object} options
 * @param {number} options.year - Selected year (1940-2025)
 * @param {boolean} options.reducedMotion - Use reduced motion variant
 * @param {Object.<string, string>} options.textMap - String ID to text map
 * @returns {Beat[]} Array of beats sorted by time
 */
export function buildFinalWarning(options) { ... }

/**
 * Build timeline for CALL_CONNECTING state.
 * @param {Object} options
 * @param {boolean} options.reducedMotion - Use reduced motion variant
 * @returns {Beat[]} Array of beats sorted by time
 */
export function buildCallConnecting(options) { ... }

/**
 * Build timeline for CALLER_PROMPT state.
 * @param {Object} options
 * @param {boolean} options.muted - Audio is disabled
 * @param {boolean} options.repeatCall - Is this a repeat call?
 * @param {Object.<string, string>} options.textMap - String ID to text map
 * @returns {Beat[]} Array of beats sorted by time
 */
export function buildCallerPrompt(options) { ... }

/**
 * Build timeline for WRONG_NUMBER state.
 * @param {Object} options
 * @param {boolean} options.reducedMotion - Use reduced motion variant
 * @param {Object.<string, string>} options.textMap - String ID to text map
 * @returns {Beat[]} Array of beats sorted by time
 */
export function buildWrongNumber(options) { ... }

/**
 * Build timeline for CHOSEN_CONFIRMED state.
 * @param {Object} options
 * @param {boolean} options.captionsEnabled - Show captions
 * @param {boolean} options.reducedMotion - Use reduced motion variant
 * @param {Object.<string, string>} options.textMap - String ID to text map
 * @returns {Beat[]} Array of beats sorted by time
 */
export function buildChosenConfirmed(options) { ... }
```

**Internal helpers:**

```javascript
/**
 * Create a beat object.
 * @param {number} time - Milliseconds from state entry
 * @param {string} cueId - Action identifier
 * @param {Object} [data] - Optional cue parameters
 * @param {number} [duration] - Optional duration in ms
 * @returns {Beat}
 */
function beat(time, cueId, data, duration) {
  return { time, cueId, ...(data && { data }), ...(duration && { duration }) };
}

/**
 * Create a camera beat.
 * @param {number} time - Milliseconds from state entry
 * @param {string} shot - Camera target (e.g., "S04_phone")
 * @param {string} move - Move type ("dolly" or "fade")
 * @param {number} ms - Duration in milliseconds
 * @returns {Beat}
 */
function camera(time, shot, move, ms) {
  return beat(time, 'camera', { shot, move, ms });
}

/**
 * Create an audio beat with volume/duration data.
 * @param {number} time - Milliseconds from state entry
 * @param {string} cueId - Audio cue identifier
 * @param {Object} [audioData] - Optional { db, ms } for fades
 * @returns {Beat}
 */
function audio(time, cueId, audioData) {
  return beat(time, cueId, audioData);
}
```

---

### 3.3 src/call/script.js

**Purpose:** Public API for timeline generation (Req 8).

**Exports:**

```javascript
/**
 * Generate a timeline for the given state and options.
 * 
 * @param {string} state - One of: FINAL_WARNING, CALL_CONNECTING, CALLER_PROMPT, WRONG_NUMBER, CHOSEN_CONFIRMED
 * @param {Object} options - Generation options
 * @param {boolean} options.muted - Audio is disabled
 * @param {boolean} options.captionsEnabled - Show captions
 * @param {boolean} options.repeatCall - Is this a repeat call in the session?
 * @param {boolean} options.reducedMotion - Use reduced motion variant
 * @param {number} options.year - Selected year (1940-2025)
 * @param {Object.<string, string>} options.textMap - Map of string IDs to text
 * @returns {Timeline} Immutable array of Beat objects sorted by time
 * @throws {Error} If state is invalid or required options are missing
 */
export function generateTimeline(state, options) { ... }

/**
 * Get Skip mapping for a state.
 * 
 * @param {string} state - Experience state name
 * @returns {{ event: string, target: string } | null} Skip event and target state, or null if Skip not available
 * 
 * @example
 * getSkipTarget("CALL_CONNECTING") // => { event: "SKIP", target: "CALLER_PROMPT" }
 * getSkipTarget("FINAL_WARNING")   // => null (no Skip)
 */
export function getSkipTarget(state) { ... }

/**
 * Get Escape mapping for a state.
 * 
 * @param {string} state - Experience state name
 * @returns {{ event: string, target: string }} Escape event and target state
 * 
 * @example
 * getEscapeTarget("FINAL_WARNING")  // => { event: "BACK", target: "PHONE_READY" }
 * getEscapeTarget("CALLER_PROMPT")  // => { event: "WRONG", target: "WRONG_NUMBER" }
 */
export function getEscapeTarget(state) { ... }
```

**Constants:**

```javascript
/** @type {string[]} Valid call states */
export const CALL_STATES = [
  'FINAL_WARNING',
  'CALL_CONNECTING',
  'CALLER_PROMPT',
  'WRONG_NUMBER',
  'CHOSEN_CONFIRMED'
];
```

**Implementation:**
1. Validate state is in `CALL_STATES`
2. Validate required options (year required for FINAL_WARNING)
3. Route to appropriate builder in `beats.js`
4. Freeze returned array with `Object.freeze()`
5. Return immutable Timeline

---
## Data Models

### 4.1 Beat Type (Req 8.1)

A beat represents a single timed action in the timeline.

```javascript
/**
 * @typedef {Object} Beat
 * @property {number} time - Milliseconds from state entry (>= 0)
 * @property {string} cueId - Action identifier (e.g., "OP_CALL_01", "camera", "focus")
 * @property {Object} [data] - Optional parameters for the cue
 * @property {number} [duration] - Optional duration in milliseconds for timed effects
 */
```

**Examples:**

```javascript
// Voice cue with hold duration
{ time: 0, cueId: "OP_CALL_01", duration: 2600 }

// Camera move with structured data
{ time: 2400, cueId: "camera", data: { shot: "S04_phone", move: "dolly", ms: 1800 } }

// Year display in dialog
{ time: 4200, cueId: "C04", data: { year: 1985 } }

// Focus assignment
{ time: 4200, cueId: "focus", data: { target: "btn_call" } }

// Audio fade with level and duration
{ time: 2400, cueId: "ambient_duck", data: { db: -6, ms: 1200 } }

// Simple effect
{ time: 0, cueId: "receiver_tremble", duration: 600 }
```

### 4.2 Timeline Type (Req 8.2)

A timeline is an immutable array of beats sorted by ascending time.

```javascript
/**
 * @typedef {ReadonlyArray<Beat>} Timeline
 */
```

**Invariants:**
1. All beats have `time >= 0`
2. Beats are sorted: `timeline[i].time <= timeline[i+1].time`
3. Array is frozen (immutable)
4. All `cueId` values are valid per design spec

### 4.3 Options Type (Req 8.5)

Configuration for timeline generation.

```javascript
/**
 * @typedef {Object} TimelineOptions
 * @property {boolean} muted - Audio is disabled
 * @property {boolean} captionsEnabled - Show captions
 * @property {boolean} repeatCall - Is this a repeat call in the session?
 * @property {boolean} reducedMotion - Use reduced motion variant
 * @property {number} year - Selected year (1940-2025)
 * @property {Object.<string, string>} textMap - Map of string IDs to text content
 */
```

**Required vs. Optional by State:**

| State | Required Options | Optional Options |
|-------|-----------------|------------------|
| `FINAL_WARNING` | `year`, `textMap` | `reducedMotion` |
| `CALL_CONNECTING` | none | `reducedMotion` |
| `CALLER_PROMPT` | `muted`, `textMap` | `repeatCall` |
| `WRONG_NUMBER` | `textMap` | `reducedMotion` |
| `CHOSEN_CONFIRMED` | `textMap` | `captionsEnabled`, `reducedMotion` |

### 4.4 Cue ID Conventions

Cue IDs follow these patterns:

| Pattern | Examples | Meaning |
|---------|----------|---------|
| `OP_*` | `OP_CALL_01`, `OP_CHOSEN_01` | Operator voice line |
| `TXT_*` | `TXT_CONNECT_01`, `TXT_WRONG_01` | UI text, status messages |
| `BTN_*` | `BTN_OUT_01`, `BTN_CALL_03` | Button display |
| `CAP_*` | `CAP_CHUCKLE_01` | Caption-only text |
| `WHISPER_*` | `WHISPER_01` | Whisper voice line |
| `SFX_*` | `SFX_SLAM_01` | Sound effect |
| `sfx/*` | `sfx/phone_ring_line_01` | Sound file path |
| `horror/*` | `horror/operator_chuckle` | Horror ambience/stinger |
| Special | `camera`, `focus`, `dialog`, `ambient_duck`, `heartbeat`, `input_guard` | Semantic actions |
| Reactions | `call`, `slam`, `stretch` | Reaction cues (variants chosen by reaction-player.js) |

All IDs match the call design's string list (Req 11).

---
## Beat Timelines Per State

### 5.1 FINAL_WARNING Timeline (Req 2)

**State entry:** User has dialed a valid year (1940-2025).

**Standard motion timeline:**

| Time (ms) | Cue ID | Data | Duration | Notes |
|-----------|--------|------|----------|-------|
| 2400 | `ambient_duck` | `{ db: -6, ms: 1200 }` | — | Ambient duck 6 dB over 1200 ms (Req 2.2) |
| 2400 | `heartbeat` | `{ action: "start", loop: "horror/warning_heartbeat_low" }` | — | Start heartbeat loop (Req 2.7) |
| 2400 | `camera` | `{ shot: "S04_phone", move: "dolly", ms: 1800 }` | — | Camera to phone (Req 2.3) |
| 4200 | `dialog` | `{ id: "C04", year }` | — | Dialog appears (Req 2.4, 2.5) |
| 4200 | `input_guard` | — | 400 | Prevent immediate Enter press (Req 2.8) |
| 4200 | `focus` | `{ target: "btn_call" }` | — | Focus on Call button (Req 2.6) |

**Reduced motion variant (Req 9.2):**
- Camera beat: `{ shot: "S04_phone", move: "fade", ms: 1800 }`

**User events (Req 2.9-2.11):**
- `SCARED` → beats: dialog out, `OP_ABORT_01` (hold), camera `S03_dial` dolly 1400 ms, heartbeat fade 800 ms, ambient restore 1200 ms
- `BACK` → same as `SCARED` but omit `OP_ABORT_01`
- `CALL` → transition to `CALL_CONNECTING`

**Skip/Escape (Req 7.1-7.2):**
- Skip: not available
- Escape: sends `BACK` event

---

### 5.2 CALL_CONNECTING Timeline (Req 3)

**State entry:** User pressed "Call the Number."

**Standard motion timeline:**

| Time (ms) | Cue ID | Data | Duration | Notes |
|-----------|--------|------|----------|-------|
| 0 | `dialog` | `{ id: "C04", action: "dismiss" }` | — | Dismiss C04 dialog |
| 0 | `heartbeat` | `{ action: "stop", ms: 600 }` | — | Stop heartbeat loop |
| 0 | `TXT_CONNECT_01` | — | — | "CONNECTING..." status (Req 3.2) |
| 0 | `receiver_tremble` | — | 600 | Receiver vibration (Req 3.3) |
| 0 | `sfx/phone_line_connect` | — | — | Connection sound (Req 3.4) |
| 800 | `call` | — | — | Receiver lift reaction (Req 3.5) |
| 800 | `SFX_RECEIVER_LIFT_01` | — | — | Receiver lift sound |
| 800 | `camera` | `{ shot: "S05_receiver", move: "dolly", ms: 2400 }` | — | Camera to receiver (Req 3.6) |
| 2600 | `sfx/phone_dial_tone` | — | 1200 | Dial tone (Req 3.7) |
| 4200 | `ring` | `{ glow: true }` | 400 | Ring 1: glow + sound (Req 3.8-3.9) |
| 4200 | `sfx/phone_ring_line_01` | — | — | Ring sound |
| 6600 | `ring` | `{ glow: true }` | 400 | Ring 2 |
| 6600 | `sfx/phone_ring_line_01` | — | — | Ring sound |
| 9000 | `ring` | `{ glow: true }` | 400 | Ring 3 (cut after 500 ms) |
| 9000 | `sfx/phone_ring_line_01` | `{ cutAfterMs: 500 }` | — | Ring sound (cut after 500 ms) |
| 9500 | `ambient_duck` | `{ db: -30, ms: 300 }` | — | Deep ambient duck (Req 3.10) |
| 11500 | `horror/operator_static_entry` | — | — | Static entry (Req 3.11) |
| 11500 | `sfx/phone_pickup_click` | — | — | Pickup click (Req 3.11) |
| 11500 | `transition` | `{ event: "ANSWERED", target: "CALLER_PROMPT" }` | — | State transition (Req 3.12) |

**Reduced motion variant (Req 9.2):**
- Camera beat: `{ shot: "S05_receiver", move: "fade", ms: 2400 }`
- Omit `receiver_tremble` beat
- Omit `ring` glow effects

**Skip sequence (Req 3.13-3.14, Req 7.3-7.4):**
- Stop rings and dial tone immediately
- Camera to `S05_receiver` via 300 ms fade
- Receiver to floating rest position
- Immediate transition to `CALLER_PROMPT`

**Escape:** sends `SKIP` event (same as Skip)

---

### 5.3 CALLER_PROMPT Timeline (Req 4)

**State entry:** Call answered, Operator asks question.

**Standard timeline (first call):**

| Time (ms) | Cue ID | Data | Duration | Notes |
|-----------|--------|------|----------|-------|
| 0 | `dialog` | `{ id: "C05" }` | — | Dialog appears (Req 4.3) |
| 0 | `TXT_CALL_01` | — | — | Eyebrow text (Req 4.4) |
| 0 | `OP_CALL_01` | — | *hold* | Operator voice (Req 4.1, 4.5) |
| *voiceEnd* | `button_enable` | `{ target: "C05_buttons" }` | — | Enable buttons on voiceEnd signal (Req 4.7) |
| *voiceEnd* | `focus` | `{ target: "btn_chosen" }` | — | Focus on "I am the chosen one!" (Req 4.9) |

**Muted variant (Req 4.8):**
- Replace `*voiceEnd*` with fixed time: `3200`
- Buttons enable at 3200 ms exactly

**Repeat call variant (Req 4.2):**
- Replace `OP_CALL_01` with `OP_REPEAT_01`

**User events (Req 4.10-4.11):**
- `WRONG` → transition to `WRONG_NUMBER`
- `CHOSEN` → transition to `CHOSEN_CONFIRMED`

**Skip/Escape (Req 7.5-7.6):**
- Skip: not available
- Escape: sends `WRONG` event

---

### 5.4 WRONG_NUMBER Timeline (Req 5)

**State entry:** User selected "Sorry, wrong number."

**Standard motion timeline:**

| Time (ms) | Cue ID | Data | Duration | Notes |
|-----------|--------|------|----------|-------|
| 0 | `dialog` | `{ id: "C05", action: "dismiss" }` | — | Dismiss C05 (Req 5.2) |
| 0 | `OP_WRONG_01` | — | *hold* | Operator response (Req 5.3) |
| 0 | `live_region` | `{ text: "OP_WRONG_01" }` | — | Announce to screen reader (Req 5.4) |
| 2400 | `slam` | — | — | Receiver slam reaction (Req 5.5) |
| 2400 | `SFX_SLAM_01` | — | — | Slam sound (Req 5.6) |
| 2400 | `sfx/phone_line_disconnect` | — | — | Line disconnect sound (Req 5.6) |
| 3000 | `ambient_restore` | `{ ms: 1500 }` | — | Ambient back to bed level (Req 5.7) |
| 3000 | `dialog` | `{ id: "wrong_number", body: "TXT_WRONG_01", button: "BTN_WRONG_01" }` | — | Show try-again dialog (Req 5.8) |
| 3000 | `focus` | `{ target: "btn_retry" }` | — | Focus on button (Req 5.9) |

**Reduced motion variant (Req 9.2):**
- `slam` reaction uses reduced variant (no camera shake)

**User events (Req 5.10-5.11):**
- `DONE` → transition to `PHONE_READY` with cleared year
- `SKIP` → same as `DONE`

**Skip/Escape (Req 7.7-7.8):**
- Skip: sends `SKIP` event
- Escape: sends `SKIP` event (same)

---

### 5.5 CHOSEN_CONFIRMED Timeline (Req 6)

**State entry:** User selected "I am the chosen one!"

**Standard motion timeline:**

| Time (ms) | Cue ID | Data | Duration | Notes |
|-----------|--------|------|----------|-------|
| 0 | `dialog` | `{ id: "C05", action: "dismiss" }` | — | Dismiss C05 (Req 6.2) |
| 0 | `OP_CHOSEN_01` | — | *hold1* | First Operator line (Req 6.3-6.4) |
| *T1* | `OP_CHOSEN_02` | — | *hold2* | Second line (T1 = hold1 + 600) |
| *T2* | `OP_CHOSEN_03` | — | *hold3* | Third line (T2 = T1 + hold2 + 600) |
| *T3* | `live_region` | `{ text: "WHISPER_01" }` | — | Announce whisper (always, Req 6.6) |
| *T3* | `horror/second_voice_pan` | — | — | Whisper sound setup (Req 6.7) |
| *T3* | `WHISPER_01` | `{ voice: true }` | *hold* | Whisper voice (Req 6.7) |
| *T3* | `WHISPER_01` | `{ caption: true }` | *hold* | Whisper caption (if captions enabled) |
| *T4* | `horror/operator_chuckle` | — | — | Chuckle sound (Req 6.9) |
| *T4* | `CAP_CHUCKLE_01` | — | — | Chuckle caption (if enabled, Req 6.10) |
| *T5* | `BTN_CALL_03` | `{ action: "fade_in" }` | 240 | Continue button appears (Req 6.12) |
| *T5* | `focus` | `{ target: "btn_continue" }` | — | Focus on button (Req 6.13) |

Where:
- `T1 = hold1 + 600`
- `T2 = T1 + hold2 + 600`
- `T3 = T2 + hold3 + 400` (Req 6.5)
- `T4 = T3 + 1400` (Req 6.8)
- `T5 = T4 + 1200` (Req 6.11)

**Captions-off variant (Req 6.17):**
- Omit `WHISPER_01` caption beat (the one with `{ caption: true }`)
- Omit `CAP_CHUCKLE_01` beat
- Keep `live_region` beat for WHISPER_01 (story text, always announced)
- Voice beats remain

**User events (Req 6.14-6.15):**
- Continue button → beats: `stretch` reaction, reverse orchestral phrase, then `DONE` → `TIME_TUNNEL`

**Skip sequence (Req 6.16-6.17, Req 7.9-7.10):**
- Omit remaining voice lines, whisper, chuckle
- Only: transition to `TIME_TUNNEL`

**Escape (Req 7.10):** sends `SKIP` event

---
## Correctness Properties

### 6.1 Hold Rule Properties (Req 1)

**Property 1: Minimum guarantee**
```javascript
∀ text: string, calculateHold(text) >= 2600
```

**Property 2: Monotonicity**
```javascript
∀ text1, text2: string,
  text1.length <= text2.length ⟹ calculateHold(text1) <= calculateHold(text2)
```

**Property 3: Formula precision**
```javascript
∀ text: string,
  calculateHold(text) === Math.max(2600, 60 * text.length + 800)
```

**Test strategy:**
- Property-based tests with random strings (lengths 0-200)
- Edge cases: empty string, single char, exactly 30 chars (2600 ms breakpoint)
- Boundary: `30 * 60 + 800 = 2600`, so < 30 chars → 2600, >= 30 chars → formula

---

### 6.2 Timeline Ordering Properties (Req 8)

**Property 4: Time ordering**
```javascript
∀ timeline: Timeline,
  ∀ i: 0 <= i < timeline.length - 1,
    timeline[i].time <= timeline[i+1].time
```

**Property 5: Non-negative time**
```javascript
∀ timeline: Timeline,
  ∀ beat ∈ timeline,
    beat.time >= 0
```

**Test strategy:**
- Unit test every builder function with standard options
- Assert `timeline[i].time <= timeline[i+1].time` for all i
- Assert all times >= 0

---

### 6.3 State Transition Properties (Req 7)

**Property 6: Skip determinism**
```javascript
∀ state ∈ CALL_STATES,
  getSkipTarget(state) === null ∨ 
  getSkipTarget(state) has exactly one { event, target }
```

Skip is available for: `CALL_CONNECTING`, `WRONG_NUMBER`, `CHOSEN_CONFIRMED` (Req 7.3, 7.7, 7.9)

Skip is NOT available for: `FINAL_WARNING`, `CALLER_PROMPT` (Req 7.1, 7.5)

**Property 7: Escape always defined**
```javascript
∀ state ∈ CALL_STATES,
  getEscapeTarget(state) ≠ null ∧
  getEscapeTarget(state) has exactly one { event, target }
```

Escape mappings:
- `FINAL_WARNING` → `BACK`
- `CALL_CONNECTING` → `SKIP`
- `CALLER_PROMPT` → `WRONG`
- `WRONG_NUMBER` → `SKIP`
- `CHOSEN_CONFIRMED` → `SKIP`

(Req 7.2, 7.4, 7.6, 7.8, 7.10)

**Test strategy:**
- Table-driven tests for all five states
- Assert Skip null or has correct event/target
- Assert Escape always defined with correct event/target

---

### 6.4 Variant Consistency Properties (Req 9)

**Property 8: Reduced motion preserves core beats**
```javascript
∀ state, options,
  let standard = generateTimeline(state, { ...options, reducedMotion: false })
  let reduced = generateTimeline(state, { ...options, reducedMotion: true })
  
  // Core beats (sound, text, dialog, focus, transition) have same order and times
  let coreBeats = (timeline) => timeline.filter(b => 
    !['camera', 'receiver_tremble', 'ring'].includes(b.cueId)
  )
  coreBeats(standard) deep-equals coreBeats(reduced)
  
  // Camera moves: dolly → fade, times unchanged
  ∀ camera beat in standard: if beat.data.move === "dolly"
    then ∃ matching beat in reduced: beat.data.move === "fade" ∧ beat.time === standard.time
  
  // Omitted beats: receiver_tremble, ring glow effects
  ¬∃ beat in reduced: beat.cueId === "receiver_tremble"
  ∀ ring beat in reduced: !ring.data?.glow
```

(Req 9.2: reduced motion only changes camera moves from dolly to fade and omits receiver_tremble and ring glow)

**Property 9: Muted variant timing**
```javascript
∀ options,
  let timeline = generateTimeline("CALLER_PROMPT", { ...options, muted: true })
  ∃ beat ∈ timeline: beat.cueId === "button_enable" ∧ beat.time === 3200
```

(Req 4.8: muted always enables buttons at 3200 ms)

**Property 10: Caption-off omits caption beats but keeps live region**
```javascript
∀ options,
  let timeline = generateTimeline("CHOSEN_CONFIRMED", { ...options, captionsEnabled: false })
  
  // Caption beats omitted
  ¬∃ beat ∈ timeline: beat.cueId === "WHISPER_01" ∧ beat.data?.caption === true
  ¬∃ beat ∈ timeline: beat.cueId === "CAP_CHUCKLE_01"
  
  // Live region for WHISPER_01 always present (story text)
  ∃ beat ∈ timeline: beat.cueId === "live_region" ∧ beat.data?.text === "WHISPER_01"
```

(Req 6.17: captions-off omits caption-only beats; by design WHISPER_01 is story text, always announced via live region)

**Test strategy:**
- Compare standard vs. reduced motion timelines: assert core beats (sound, text, dialog, focus, transition) are identical in order and timing
- Assert camera beats change from dolly to fade with same timing
- Assert receiver_tremble beat is omitted in reduced motion
- Assert ring beats omit glow data in reduced motion
- Test CALLER_PROMPT muted variant, assert button enable at 3200
- Test CHOSEN_CONFIRMED captions-off: assert WHISPER_01 caption and CAP_CHUCKLE_01 omitted, but live_region for WHISPER_01 present

---

### 6.5 Immutability Properties (Req 8.1, Req 10)

**Property 11: Timeline immutability**
```javascript
∀ state, options,
  let timeline = generateTimeline(state, options)
  Object.isFrozen(timeline) === true ∧
  ∀ beat ∈ timeline, Object.isFrozen(beat) === true
```

**Property 12: Referential transparency**
```javascript
∀ state, options,
  generateTimeline(state, options) is deeply equal to
  generateTimeline(state, options)
```

(Same inputs → equivalent outputs)

**Test strategy:**
- Assert `Object.isFrozen(timeline)` after generation
- Call generateTimeline twice with same inputs, deep-equal the results

---

### 6.6 String ID Validity (Req 11)

**Property 13: All cueIds are valid**
```javascript
∀ state, options,
  let timeline = generateTimeline(state, options)
  ∀ beat ∈ timeline,
    beat.cueId ∈ VALID_CUE_IDS
```

Where `VALID_CUE_IDS` = all IDs from the call design's string list plus semantic actions.

**Test strategy:**
- Maintain a whitelist of valid cue IDs
- For each generated timeline, assert every cueId is in the whitelist
- Fail if an unknown cueId appears (typo detection)

---
## Error Handling

### 7.1 Invalid State (Req 10)

**Condition:** `state` is not one of the five valid call states.

**Error:**
```javascript
throw new Error(`Unsupported state: "${state}". Expected one of: ${CALL_STATES.join(', ')}`);
```

**Example:**
```javascript
generateTimeline("PHONE_READY", options);
// Error: Unsupported state: "PHONE_READY". Expected one of: FINAL_WARNING, CALL_CONNECTING, CALLER_PROMPT, WRONG_NUMBER, CHOSEN_CONFIRMED
```

---

### 7.2 Missing Required Options (Req 10)

**Condition:** Required option is missing for the given state.

**Errors:**

```javascript
// FINAL_WARNING requires year
if (state === "FINAL_WARNING" && typeof options.year !== "number") {
  throw new Error("Missing required option: year (required for FINAL_WARNING)");
}

// FINAL_WARNING requires textMap
if (state === "FINAL_WARNING" && !options.textMap) {
  throw new Error("Missing required option: textMap (required for hold calculation)");
}

// CALLER_PROMPT requires muted
if (state === "CALLER_PROMPT" && typeof options.muted !== "boolean") {
  throw new Error("Missing required option: muted (required for CALLER_PROMPT button timing)");
}

// All states with voice lines require textMap
if (["CALLER_PROMPT", "WRONG_NUMBER", "CHOSEN_CONFIRMED"].includes(state) && !options.textMap) {
  throw new Error(`Missing required option: textMap (required for ${state} hold calculation)`);
}
```

---

### 7.3 Invalid Year Type (Req 10)

**Condition:** `year` is provided but not an integer.

**Error:**
```javascript
if (options.year !== undefined && !Number.isInteger(options.year)) {
  throw new Error(`year must be an integer, got: ${typeof options.year === "number" ? options.year : typeof options.year}`);
}
```

**Example:**
```javascript
generateTimeline("FINAL_WARNING", { year: "1985", textMap });
// Error: year must be an integer, got: string

generateTimeline("FINAL_WARNING", { year: 1985.5, textMap });
// Error: year must be an integer, got: 1985.5
```

**Note:** Year range validation (1940-2025) is handled by `src/dial/year.js`, not by the script module.

---

### 7.4 String ID Not Found (Req 11)

**Condition:** A string ID referenced in beats is not found in `textMap`.

**Error (from `calculateHold`):**
```javascript
if (!(stringId in textMap)) {
  throw new Error(`String ID "${stringId}" not found in textMap. Available IDs: ${Object.keys(textMap).slice(0, 10).join(', ')}...`);
}
```

**Example:**
```javascript
calculateHold("OP_CALL_01", { "OP_CHOSEN_01": "..." });
// Error: String ID "OP_CALL_01" not found in textMap. Available IDs: OP_CHOSEN_01
```

---

### 7.5 Error Handling Contract (Req 10.9)

**All errors are thrown synchronously:**
- No async errors, no callbacks, no promises
- Errors thrown during `generateTimeline()` call
- Caller can use try/catch

**Example usage:**
```javascript
try {
  const timeline = generateTimeline(state, options);
  director.play(timeline);
} catch (err) {
  console.error("Timeline generation failed:", err.message);
  showErrorDialog(err.message);
}
```

**No error recovery inside the module:**
- The module does not catch or suppress errors
- Invalid inputs are always rejected
- No silent failures or partial timelines

---
## Testing Strategy

### 8.1 Test Structure

```
tests/call/
├── hold.test.js           # Hold rule unit and property tests
├── beats.test.js          # Per-state beat validation
└── script.test.js         # Integration, Skip/Escape, error handling
```

### 8.2 Hold Rule Tests (`tests/call/hold.test.js`)

**Unit tests:**
```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateHold } from '../../src/call/hold.js';

describe('calculateHold', () => {
  const textMap = {
    "SHORT": "Hi",                                    // 2 chars
    "EXACT": "x".repeat(30),                          // 30 chars → 2600
    "LONG": "Who is this? Only the chosen one...",   // > 30 chars
  };

  it('returns minimum 2600 ms for short text', () => {
    assert.equal(calculateHold("SHORT", textMap), 2600);
  });

  it('returns exactly 2600 ms at 30 char breakpoint', () => {
    assert.equal(calculateHold("EXACT", textMap), 2600);
  });

  it('applies formula for text > 30 chars', () => {
    const text = textMap["LONG"];
    const expected = 60 * text.length + 800;
    assert.equal(calculateHold("LONG", textMap), expected);
  });

  it('throws if string ID not found', () => {
    assert.throws(
      () => calculateHold("MISSING", textMap),
      /String ID "MISSING" not found/
    );
  });
});
```

**Property-based tests:**
```javascript
describe('calculateHold properties', () => {
  it('Property 1: minimum guarantee >= 2600', () => {
    for (let len = 0; len < 100; len++) {
      const text = "x".repeat(len);
      const textMap = { TEST: text };
      assert.ok(calculateHold("TEST", textMap) >= 2600);
    }
  });

  it('Property 2: monotonicity', () => {
    for (let len1 = 0; len1 < 50; len1++) {
      for (let len2 = len1; len2 < 50; len2++) {
        const textMap = {
          SHORT: "x".repeat(len1),
          LONG: "x".repeat(len2)
        };
        const hold1 = calculateHold("SHORT", textMap);
        const hold2 = calculateHold("LONG", textMap);
        assert.ok(hold1 <= hold2, `len ${len1} vs ${len2}`);
      }
    }
  });

  it('Property 3: formula precision', () => {
    for (let len = 0; len < 100; len++) {
      const text = "x".repeat(len);
      const textMap = { TEST: text };
      const expected = Math.max(2600, 60 * len + 800);
      assert.equal(calculateHold("TEST", textMap), expected);
    }
  });
});
```

---

### 8.3 Beat Builder Tests (`tests/call/beats.test.js`)

**Per-state validation:**
```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFinalWarning,
  buildCallConnecting,
  buildCallerPrompt,
  buildWrongNumber,
  buildChosenConfirmed
} from '../../src/call/beats.js';

// Helper: assert timeline ordering
function assertOrdered(timeline) {
  for (let i = 0; i < timeline.length - 1; i++) {
    assert.ok(
      timeline[i].time <= timeline[i+1].time,
      `Beat ${i} time ${timeline[i].time} > beat ${i+1} time ${timeline[i+1].time}`
    );
  }
}

// Helper: assert all times non-negative
function assertNonNegative(timeline) {
  for (const beat of timeline) {
    assert.ok(beat.time >= 0, `Beat ${beat.cueId} has negative time ${beat.time}`);
  }
}

describe('buildFinalWarning', () => {
  const textMap = { OP_ABORT_01: "WISE CHOICE. BUT THE PAST KNOWS YOU TRIED." };
  
  it('generates ordered timeline', () => {
    const timeline = buildFinalWarning({ year: 1985, textMap });
    assertOrdered(timeline);
    assertNonNegative(timeline);
  });

  it('includes C04 dialog at 4200 ms with year', () => {
    const timeline = buildFinalWarning({ year: 1985, textMap });
    const c04 = timeline.find(b => b.cueId === "dialog" && b.data?.id === "C04");
    assert.ok(c04, "C04 dialog not found");
    assert.equal(c04.time, 4200);
    assert.equal(c04.data.year, 1985);
  });

  it('uses fade camera move in reduced motion', () => {
    const timeline = buildFinalWarning({ year: 1985, textMap, reducedMotion: true });
    const camera = timeline.find(b => b.cueId === "camera");
    assert.equal(camera.data.move, "fade");
  });
});

describe('buildCallConnecting', () => {
  it('has three rings at 4200, 6600, 9000 ms', () => {
    const timeline = buildCallConnecting({});
    const rings = timeline.filter(b => b.cueId === "ring");
    assert.equal(rings.length, 3);
    assert.equal(rings[0].time, 4200);
    assert.equal(rings[1].time, 6600);
    assert.equal(rings[2].time, 9000);
  });

  it('transitions to CALLER_PROMPT at 11500 ms', () => {
    const timeline = buildCallConnecting({});
    const transition = timeline.find(b => b.cueId === "transition");
    assert.equal(transition.time, 11500);
    assert.equal(transition.data.target, "CALLER_PROMPT");
  });
});

describe('buildCallerPrompt', () => {
  const textMap = { OP_CALL_01: "Who is this?", OP_REPEAT_01: "YOU AGAIN?" };

  it('uses OP_CALL_01 for first call', () => {
    const timeline = buildCallerPrompt({ muted: false, repeatCall: false, textMap });
    const voice = timeline.find(b => b.cueId === "OP_CALL_01");
    assert.ok(voice, "OP_CALL_01 not found");
  });

  it('uses OP_REPEAT_01 for repeat call', () => {
    const timeline = buildCallerPrompt({ muted: false, repeatCall: true, textMap });
    const voice = timeline.find(b => b.cueId === "OP_REPEAT_01");
    assert.ok(voice, "OP_REPEAT_01 not found");
  });

  it('enables buttons at 3200 ms when muted', () => {
    const timeline = buildCallerPrompt({ muted: true, repeatCall: false, textMap });
    const enable = timeline.find(b => b.cueId === "button_enable");
    assert.equal(enable.time, 3200);
  });
});

describe('buildWrongNumber', () => {
  const textMap = { OP_WRONG_01: "THERE ARE NO WRONG NUMBERS HERE." };

  it('includes slam at 2400 ms', () => {
    const timeline = buildWrongNumber({ textMap });
    const slam = timeline.find(b => b.cueId === "slam");
    assert.equal(slam.time, 2400);
  });
});

describe('buildChosenConfirmed', () => {
  const textMap = {
    OP_CHOSEN_01: "THE CHOSEN ONE? WE SHALL SEE...",
    OP_CHOSEN_02: "HOLD THE LINE. YOUR YEAR IS WAITING.",
    OP_CHOSEN_03: "AND REMEMBER... DO NOT TRUST EVERYTHING YOU SEE."
  };

  it('sequences three Operator lines with 600 ms spacing', () => {
    const timeline = buildChosenConfirmed({ textMap, captionsEnabled: true });
    const op1 = timeline.find(b => b.cueId === "OP_CHOSEN_01");
    const op2 = timeline.find(b => b.cueId === "OP_CHOSEN_02");
    const op3 = timeline.find(b => b.cueId === "OP_CHOSEN_03");
    
    assert.ok(op1.time === 0);
    assert.ok(op2.time > op1.time + op1.duration);
    assert.ok(op3.time > op2.time + op2.duration);
  });

  it('omits captions when captionsEnabled is false', () => {
    const timeline = buildChosenConfirmed({ textMap, captionsEnabled: false });
    const whisperCap = timeline.find(b => b.cueId === "WHISPER_01" && !b.data?.voice);
    const chuckleCap = timeline.find(b => b.cueId === "CAP_CHUCKLE_01");
    
    assert.equal(whisperCap, undefined);
    assert.equal(chuckleCap, undefined);
  });
});
```

---

### 8.4 Integration Tests (`tests/call/script.test.js`)

**API validation:**
```javascript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateTimeline,
  getSkipTarget,
  getEscapeTarget,
  CALL_STATES
} from '../../src/call/script.js';

describe('generateTimeline', () => {
  const textMap = {
    OP_ABORT_01: "Test", OP_CALL_01: "Test", OP_REPEAT_01: "Test",
    OP_WRONG_01: "Test", OP_CHOSEN_01: "Test", OP_CHOSEN_02: "Test", OP_CHOSEN_03: "Test"
  };

  it('throws for invalid state', () => {
    assert.throws(
      () => generateTimeline("INVALID", { textMap }),
      /Unsupported state/
    );
  });

  it('throws for missing year in FINAL_WARNING', () => {
    assert.throws(
      () => generateTimeline("FINAL_WARNING", { textMap }),
      /Missing required option: year/
    );
  });

  it('throws for non-integer year', () => {
    assert.throws(
      () => generateTimeline("FINAL_WARNING", { year: "1985", textMap }),
      /year must be an integer/
    );
    assert.throws(
      () => generateTimeline("FINAL_WARNING", { year: 1985.5, textMap }),
      /year must be an integer/
    );
  });

  it('returns frozen timeline', () => {
    const timeline = generateTimeline("CALL_CONNECTING", {});
    assert.ok(Object.isFrozen(timeline));
  });

  it('returns equivalent timelines for same inputs', () => {
    const opts = { year: 1985, textMap };
    const t1 = generateTimeline("FINAL_WARNING", opts);
    const t2 = generateTimeline("FINAL_WARNING", opts);
    assert.deepEqual(t1, t2);
  });
});

describe('getSkipTarget', () => {
  it('returns null for FINAL_WARNING (no Skip)', () => {
    assert.equal(getSkipTarget("FINAL_WARNING"), null);
  });

  it('returns null for CALLER_PROMPT (no Skip)', () => {
    assert.equal(getSkipTarget("CALLER_PROMPT"), null);
  });

  it('returns SKIP -> CALLER_PROMPT for CALL_CONNECTING', () => {
    const skip = getSkipTarget("CALL_CONNECTING");
    assert.deepEqual(skip, { event: "SKIP", target: "CALLER_PROMPT" });
  });

  it('returns SKIP -> PHONE_READY for WRONG_NUMBER', () => {
    const skip = getSkipTarget("WRONG_NUMBER");
    assert.deepEqual(skip, { event: "SKIP", target: "PHONE_READY" });
  });

  it('returns SKIP -> TIME_TUNNEL for CHOSEN_CONFIRMED', () => {
    const skip = getSkipTarget("CHOSEN_CONFIRMED");
    assert.deepEqual(skip, { event: "SKIP", target: "TIME_TUNNEL" });
  });
});

describe('getEscapeTarget', () => {
  const escapeMap = {
    FINAL_WARNING: { event: "BACK", target: "PHONE_READY" },
    CALL_CONNECTING: { event: "SKIP", target: "CALLER_PROMPT" },
    CALLER_PROMPT: { event: "WRONG", target: "WRONG_NUMBER" },
    WRONG_NUMBER: { event: "SKIP", target: "PHONE_READY" },
    CHOSEN_CONFIRMED: { event: "SKIP", target: "TIME_TUNNEL" }
  };

  for (const state of CALL_STATES) {
    it(`returns correct Escape mapping for ${state}`, () => {
      const escape = getEscapeTarget(state);
      assert.deepEqual(escape, escapeMap[state]);
    });
  }
});
```

---

### 8.5 Test Execution

**Run all tests:**
```bash
node --test tests/call/
```

**Run specific test file:**
```bash
node --test tests/call/hold.test.js
```

**Coverage expectations:**
- All exported functions covered
- All error paths exercised
- All state variants tested (muted, captions-off, reduced-motion)
- All correctness properties validated

---

## Implementation Checklist

- [ ] Create `src/call/hold.js` with `calculateHold()` function
- [ ] Create `src/call/beats.js` with five builder functions
- [ ] Create `src/call/script.js` with public API (`generateTimeline`, `getSkipTarget`, `getEscapeTarget`)
- [ ] Add JSDoc annotations to all exports
- [ ] Write `tests/call/hold.test.js` with unit and property tests
- [ ] Write `tests/call/beats.test.js` with per-state validation
- [ ] Write `tests/call/script.test.js` with integration and error tests
- [ ] Run all tests: `node --test tests/call/`
- [ ] Verify all 13 correctness properties hold
- [ ] Validate against the call design
- [ ] Code review: check for side effects, mutations, DOM access

---

## Future Enhancements

**Not in scope for MVP, but considered:**

1. **Timeline visualization tool:** Generate SVG/HTML timeline charts for debugging
2. **Cue ID validation:** Static analysis to detect typos against design spec
3. **TypeScript definitions:** `.d.ts` files for IDE autocomplete
4. **Performance optimization:** Memoize timelines for repeated calls with same inputs
5. **Extended variants:** Support for different intensity levels (gentle mode)

These enhancements should only be added if the PhoneCallDirector proves the need.

---

## References

- **Requirements:** `.kiro/specs/call-script/requirements.md`
- **Design source:** the S04–S05 call design (not in this repository)
- **State machine:** `src/experience/machine.js`

---
