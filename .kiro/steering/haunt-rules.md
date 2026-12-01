---
inclusion: fileMatch
fileMatchPattern: "**/haunts/**"
---

# Rules for every haunt

A haunt is a rare, short scare in the room. Every haunt follows these rules.

## When it may run

- Rare.
- Idle room only, or the player pointing at its area (hover or tap): `scheduler.hover()` applies every rule here except the idle wait. A haunt needs a binding `anchor` (centre, radius) so it gets an area.
- Never during a call.
- One cooldown, shared with all other haunts.
- The numbers (gaps, cooldown, length) live in `src/haunts/rules.js`. Do not copy them here or into issues.

## Settings

- No flashes (WCAG 2.3.1).
- Reduced motion: calm or nothing.
- Gentle: softer.
- Muted: visuals only.

## Cost

- Three.js, built from code.
- No new shadow caster.
- At most +1 draw call.
- Free every resource when done.
- Must work on a 5-year-old laptop, see `.kiro/steering/tech-quality.md`.

## Review

- Hook: `?haunt=<id>` (with `&hauntAt=<ms>` to pick the moment) is read in `src/haunts/preview.js`. `window.__previewHaunt(id, ms)` is defined in `src/scene/haunts/review.js`. Both hold one effect on for review.
- The owner must see and approve the design look before merge.

## Model split (owner decision, 2026-11-20)

| Step | Model |
|---|---|
| 3D shape, skin, materials, light | Opus 5.5, high effort |
| First motion pass (gait, twitch, timing feel) | Opus 5.5, high effort |
| Wiring, scheduling, tests, CI, PR | Auto |
| Small fixes after review | Auto; Opus 5.5 if the look or motion changes |

Anything that changes how the item looks or moves stays on Opus 5.5. Compare your shots with the reference and list what still differs before asking for approval.
