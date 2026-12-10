# Core-loop prototype: audit and plan

Date: 2026-12-10

## Audit of what existed

**Kept**
- Architecture: a pure rules engine in `client/src/engine` (no React, DOM, timers or `Math.random`) with one entry point, `applyAction(state, action) → { ok, state, events }`.
- Seeded mulberry32 random number generator stored in the game state (`rng.ts`).
- Grid helpers (`grid.ts`).
- React 19 + TypeScript + Vite, with the board drawn as SVG. No new frameworks.

**Replaced**: the rules no longer match the target design.
- Turns were whole-squad (every unit acts once per turn).
- No facing, blocking, recovery or elevation.
- Napoleonic rules (morale, panic, ammo, bayonet charges). Morale is explicitly out of scope.

The old UI (`App.tsx`, `components/`, `game/`) was built around shoot, bayonet and panic, so it was rewritten too. The old code stays in git history (commit `2e70369`).

**Parked**: the FastAPI server (now `archive/fastapi-server/main.py`) and `client/src/api/multiplayer.ts` (deleted). They speak the old rules. Online play is out of scope, so the client no longer calls them.

## Rules as implemented

Moved to `spec.md`, which is kept current.

## Phases (each playable or testable before the next)

1. **Engine:** board, elevation, movement, activation, facing, blocking, recovery, the unit roster as data, squad budget, deployment validation, victory. Vitest tests for every rule in the brief, section 12.
2. **Battle UI:** isometric stacked blocks with range overlays, a facing arrow and recovery badge per unit, an attack forecast (damage, block %, direction), a facing picker, pass, an event log explaining every roll, and a victory screen with rematch.
3. **Squad builder and deployment:** 100-point budget, add or remove units, then tap to place units on your rows, change facing, auto-deploy, confirm. Hot-seat for both players.
4. **AI:** enumerates move-then-act, act-then-move and move-only plans for each ready unit. It scores expected damage, kills, heals, flanking, the threat at the final tile (depending on its facing) and approach. Deterministic, never stalls.
5. **Play-test and refine:** a debug drawer (restart, new seed, spawn or remove a unit, dump state) and bug fixes found by playing in the browser.

## Calls I made that the brief left open

- **Recovery R = the number of own turns the unit sits out.** This is the main tempo lever. Change it in `unitDefs.ts`.
- **Heavy Ranged has a minimum range of 2.** It gives the artillery a weakness flankers can exploit.
- **Deployment zone is the 4 rows nearest your edge** (`deployDepth`). Units deployed across the whole half start in melee range on turn 1. Configurable.
- **Skirmisher jump is 2**; every other unit's is 1. Mobility is its identity.
- **Line of sight** was added after the first play-test (see `spec.md`).
- **Hot-seat deployment is sequential:** Player B sees A's layout, and A moves first to balance that.
