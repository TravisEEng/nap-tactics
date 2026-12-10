# Nap Tactics: current rules

Last updated: 2026-12-10. This file describes the game as it is built today. The numbers live in code (`client/src/engine/unitDefs.ts`, `maps.ts`, `squad.ts`), and if this file and the code disagree, the code is right and this file needs fixing. Plans: `docs/roadmap.md`.

The prototype is deliberately generic: six placeholder units, no theme, local play only (hot-seat or vs AI).

## Match flow

1. **Squad**: each player buys units with a 100-point budget. Duplicates are allowed; there is no size limit.
2. **Deployment**: each player places every unit within the 4 rows nearest their edge, on passable empty tiles, and sets each unit's starting facing. In hot-seat, Red deploys after seeing Blue's layout, and Blue moves first.
3. **Battle**: players alternate turns until one side has no units left. At 300 total turns the match is a draw.

## Board

- Square grid, 11×11 on every current map, drawn isometrically.
- Each tile has a height (0–4) and a terrain: ground, water (impassable) or rock (impassable, height 2).
- Maps: Crossroads, River Ford, Open Field, The Hill.

## Turns

- On your turn you activate **one** ready unit, or pass.
- An activation: move at most once and act at most once, in either order, both optional. It ends when you pick the unit's final facing.
- You can't pass with an activation open.
- If you have no ready unit, your turn is passed automatically.

## Recovery

- When a unit ends its activation, its recovery is set to its Recovery value R.
- At the end of each of its owner's turns, every *other* unit of that player with recovery above 0 loses 1. Passing counts as a turn.
- A unit is ready at 0. So a unit sits out exactly R of its owner's following turns. Example: R=2 acts on your turn 1, sits out turns 2 and 3, acts again on turn 4.

## Movement

- Up to Move steps in the four grid directions.
- Each step's height change must be at most the unit's Jump.
- Units can walk through allies but not enemies, and must stop on an empty tile.

## Attacks and healing

- Range is counted in grid steps (Manhattan distance), from the ability's minimum to its maximum range.
- Melee (range 1) can't reach across a height difference of more than 1.
- **Line of sight** (damage only): a sight line runs from 1 level above the attacker's tile to 1 level above the target's. Any tile in between that is taller than the line where the line crosses it blocks the shot. On flat ground a 1-high bump doesn't block and a 2-high rock does; shooting from higher ground clears more. Units never block sight. A line that only grazes a corner is blocked only if every tile at that corner blocks.
- **Height**: +10% damage per level the attacker stands above the target, −10% per level below, capped at ±30%.
- **Healing** (Support's Mend) targets an ally or itself, needs no line of sight, and can't exceed max HP or target a unit at full HP.

## Facing and blocking

- Four facings. The attack's direction is judged from where the attacker stands relative to the defender's facing: front, side or rear (exact diagonals count as side).
- A defender blocks with its Front or Side block chance; rear attacks are never blocked. A block cancels all damage.
- All dice use a seeded generator stored in the game state, so a match replays exactly from its seed and commands.

## Units

| Unit | HP | Damage | Range | Move | Jump | Recovery | Cost | Block front / side |
|---|---:|---:|---|---:|---:|---:|---:|---|
| Light Melee | 60 | 20 | 1 | 4 | 1 | 1 | 10 | 35 / 20 |
| Heavy Melee | 120 | 30 | 1 | 2 | 1 | 2 | 20 | 50 / 25 |
| Ranged | 50 | 25 | 1–4 | 3 | 1 | 2 | 15 | 20 / 10 |
| Heavy Ranged | 60 | 45 | 2–6 | 1 | 1 | 3 | 25 | 25 / 10 |
| Skirmisher | 40 | 15 | 1–2 | 5 | 2 | 1 | 10 | 25 / 10 |
| Support | 50 | 10 (range 1–3); heals 30 (range 0–3) | | 3 | 1 | 2 | 20 | 20 / 10 |

Preset squads (100 points each): Balanced, Elite, Swarm, Artillery (`squad.ts`).

## AI

Deterministic. For each ready unit it scores every move-then-act, act-then-move, move-only and turn-in-place plan with each final facing. A plan's score adds expected damage after block chance, kill value and healing. It subtracts the damage the unit could take at its final tile and facing, and adds approaching its preferred range (pressure grows as the match goes on). It never stalls.

## Balance snapshot

`pnpm sim` (in `client/`) plays every preset against every other on every map. Latest run (256 matches):
- **Length:** median 67 played turns (both sides together).
- **Draws:** 2%.
- **Win rates:** Balanced 54%, Elite 51%, Swarm 43%, Artillery 49%.
- **Turn order:** Blue (moves first) wins 43%.

## Code map

- `client/src/engine/`: pure rules, no React. `applyCommand(state, command)` is the only way the game changes; commands are MOVE, ACT, END_ACTIVATION, PASS. Tests: `engine.test.ts` (`pnpm test`).
- `client/src/ui/`: React screens (squad builder, deployment, battle) and the SVG board.
- `archive/`: retired material (old tracker, old Python server).
