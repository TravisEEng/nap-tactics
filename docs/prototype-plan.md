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

**Parked**: the FastAPI server (`server/main.py`) and `client/src/api/multiplayer.ts`. They speak the old rules. Online play is out of scope, so the client no longer calls them.

## Rules as implemented

**Board**
- Square grid, configurable size (default 11×11).
- Each tile has a height (0–4) and terrain: `ground`, or impassable `water` or `rock`.

**Turns**
- Players alternate. On your turn you activate ONE ready unit, or pass.
- An activation is: move at most once and use one ability at most once, in either order, both optional.
- The activation ends when you choose a final facing.
- You can't pass while an activation is open.
- If a player has no ready unit, their turn is passed automatically.

**Recovery** (exact timing)
- When a unit ends its activation, `recovery = def.recovery`.
- At the end of each of its owner's turns, every *other* unit of that player with `recovery > 0` loses 1.
- A unit is ready when `recovery === 0`. So a unit with recovery R sits out exactly R of its owner's next turns.
- Example with R=2: acts on own turn 1, sits out own turns 2 and 3, can act on own turn 4.
- Passing still ends a turn, so recovery still ticks down.

**Movement**
- Breadth-first search over 4-way steps, up to `move` steps.
- A step is legal if the tile is on the board, passable, not an enemy unit, and the height difference is ≤ the unit's `jump`.
- Allies can be walked through, but you can't stop on an occupied tile.

**Attacks**
- Manhattan range from `minRange` to `range`.
- Melee (range 1) also requires a height difference ≤ 1.
- Height modifier: +10% damage per level above the target, −10% per level below, capped at ±30%.

**Facing and blocking**
- The attack direction is taken from the vector defender → attacker, compared with the defender's facing:
  - **Front:** the dot product is greater than the absolute cross product.
  - **Rear:** the negative dot product is greater than the absolute cross product.
  - **Side:** anything else. Exact diagonals count as side.
- Block chance is `blockFront` or `blockSide` from the unit def. Rear is always 0.
- A block cancels all damage. Rolls use the seeded random number generator, so they're deterministic.

**Healing**: the Support's Mend heals an ally (or itself) in range, up to max HP.

**Death and victory**
- A unit at 0 HP is removed.
- A player with no units loses.
- If the turn limit is reached (default 300), the match is a draw.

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
- **No line of sight yet.** Ranged attacks can shoot over anything. That's the first thing to revisit after play-testing.
- **Hot-seat deployment is sequential:** Player B sees A's layout, and A moves first to balance that.
