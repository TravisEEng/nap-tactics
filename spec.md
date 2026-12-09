# Nap Tactics — Spec and Change Log

Date: 2025-12-28

This document tracks implemented features, recent changes, design notes, and known issues. Use this as the single source of truth for the current behavior and a checklist for follow-ups.

## Summary of Key Features

- Turn-based tactics engine with two players (A and B).
- Panic behavior: units can enter `retreating` or `panic_fire` states and are auto-processed during the active player's panic phase.
- Dumb AI (toggleable) for Team B — simple movement, shooting when in range, bayonet when out of ammo.
- Bayonet charge and melee resolution with retreat and panic consequences.
- Modular flavor text system for combat/movement logs with random variants; easy to add new variants.
- Visual feedback: attack/movement ranges, selection rings, hit/miss tile flashes.

## Recent UX/Behavior Changes (Dec 2025)

1. Combat pacing and logs
   - Shooting sequence now plays over 2 seconds:
     1. "X fires at Y" is logged immediately.
     2. After ~1s the result (hit/miss) is revealed and shown in the log.
     3. After another ~1s the damage/morale effects are applied and morale-change log is appended.
   - The attack/movement range overlay (reachable/attackRange tiles) is cleared immediately when a shot is initiated so the visual grid disappears faster than the log sequence.
   - Shot impact overlay (red/yellow flash) appears at the moment the hit/miss is revealed and is cleared shortly after the final morale log.

2. Panic handling
   - Panic-phase processing is batched per active player to avoid cross-team soft-locks.
   - Morale recovery chance computed from unit morale + nearby friend/enemy modifiers; minimum and maximum pass-chances are clamped.
   - Small morale increment on failed panic checks to prevent perpetual panic loops.

3. Turn UI
   - `remainingUnits` (display count) shows only the current player's alive, unacted units.
   - Current player is shown in the top UI badge.

4. Logging system
   - `client/src/game/log.ts` contains a `FlavorTextSystem` that stores multiple generator variants per category.
   - Exported helper `addFlavorVariant(category, generator)` allows adding new log variants at runtime or from other modules.

## Files Touched

- `client/src/App.tsx`
  - Added pacing/sleep helper and reworked `performShoot` to sequence logs and effects.
  - Cleared selection early so range grid disappears quickly on firing.
  - Updated panic batch processor to run asynchronously and await shot feedback when panic_fire actions happen.
  - Adjusted AI effect to await `performShoot` so AI actions are paced.
  - Changed remaining-units calculation to count only the current player's unacted units.

- `client/src/components/IsoBoard.tsx`
  - Renders hit/miss flashes (already present). No change in this patch, but effects rely on `shotFeedback` timing.

- `client/src/game/log.ts`
  - Exported `addFlavorVariant` helper to register new flavor text variants.

- `spec.md` (this file)

## How the Combat Log System Works (and how to extend it)

- The `FlavorTextSystem` class stores arrays of generator functions keyed by category (e.g., `fireAt`, `hit`, `miss`, `moraleHit`).
- Use provided helpers in `log.ts` to generate logs (e.g., `generateFireAtLog(attacker, target)`).
- To add new variants at runtime or from a script, call:

```ts
import { addFlavorVariant } from "./game/log";
addFlavorVariant("fireAt", (attacker, target) => `${attacker} squeezes the trigger at ${target} with deadly resolve!`);
```

- To add an entirely new category, add the category to the `COMBAT_VARIANTS` or `MOVEMENT_VARIANTS` object in `game/log.ts` and add a generator function plus an accessor (helper) to call `flavorText.generate("yourCategory", ...)`.

- Design tips for interesting logs:
  - Add multiple variants with slightly different tones (dry, dramatic, terse) and let the system pick randomly.
  - Include contextual data in generators (remaining ammo, morale, distance) to create dynamic lines.
  - Keep generators small and pure — return a string only.

## Known Issues and Next Tasks

- [ ] Run full lint and tests, fix any TypeScript or formatting issues.
- [ ] Consider replacing ad-hoc sleeps with a centralized event queue for deterministic sequencing and cancellation.
- [ ] Consider exposing a `Combat Speed` slider so users can tune the `LOG_STEP_MS` / `ACTION_DELAY_MS` without editing source.
- [ ] Optionally allow recovered units to act immediately when they pass a panic check (current behavior marks them used).
- [ ] Continue tuning panic recovery formula so it matches desired gameplay balance.

## Implementation Notes

- The current pacing uses `sleep(ms)` in UI code; this is simple and effective for now but not ideal for testability or predictable sequencing under heavy state changes.
- Panic processing is intentionally restricted to the active player to avoid cross-team interference and to ensure the turn sequence progresses.

---

If you want, I can:
- Replace the `sleep`-based pacing with an event queue, or
- Add a UI "combat speed" control and wire it to the delays, or
- Run lint/type-checks and fix any issues found.

Tell me which, and I'll proceed.  
