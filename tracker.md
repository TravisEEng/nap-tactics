# Progress Tracker

## 0-F Selection + Reachable Highlights Implementation

### Completed Tasks

1. **Updated `client/src/game/grid.ts`**
   - Added `posKey(p: Pos): string` helper function
   - Added `equalsPos(a: Pos, b: Pos): boolean` helper function
   - Kept existing functions intact

2. **Updated `client/src/game/units.ts`**
   - Simplified `Unit` type to match requirements:
     - Removed `kind`, `ammo`, `morale` fields
     - Changed `move` to `mp` (movement points)
   - Updated `TEST_UNITS` to use simplified structure

3. **Created `client/src/game/movement.ts`**
   - Implemented `reachableTiles(unit: Unit, size: number, units: Unit[]): Pos[]`
   - Uses Manhattan distance (<= unit.mp)
   - Excludes tiles off-board
   - Excludes occupied tiles

4. **Fixed `client/src/components/IsoBoard.tsx`**
   - Changed `SPRITE_SIZE` to `SPRITE_RENDER = 64` as specified
   - Updated sprite positioning calculations
   - Props already matched requirements (no changes needed to prop signature)
   - Click handlers already properly set up on `<g>` elements

5. **Updated `client/src/App.tsx`**
   - Removed old `selected` state (tile-based)
   - Added `units` state initialized from `TEST_UNITS`
   - Added `selectedUnitId` state
   - Added `reachable` computed via `useMemo` based on selected unit
   - Implemented `handleUnitClick`: toggles unit selection
   - Implemented `handleTileClick`: moves unit if tile is reachable, does nothing otherwise
   - Updated `IsoBoard` props to match new signature

6. **Updated `client/src/components/BottomPanel.tsx`**
   - Changed props from `selected: {x, y}` to `selectedUnitId: string | null` and `units: Unit[]`
   - Updated display to show selected unit info (id, position, MP)

### Key Features Implemented

- ✅ Unit selection by clicking
- ✅ Reachable tiles highlighted when unit is selected
- ✅ Unit movement to reachable tiles
- ✅ Clicking unreachable tiles does nothing
- ✅ Units rendered in correct iso draw order (back-to-front)
- ✅ Proper click handling (units clickable, tiles clickable)
- ✅ No combat, no turns, no backend (MVP only)

### Files Modified

- `client/src/game/grid.ts` - Added helper functions
- `client/src/game/units.ts` - Simplified Unit type
- `client/src/game/movement.ts` - **NEW FILE** - Movement range calculation
- `client/src/components/IsoBoard.tsx` - Fixed sprite constants
- `client/src/App.tsx` - Complete rewrite of state management
- `client/src/components/BottomPanel.tsx` - Updated for unit selection

### Testing Notes

- Board renders 10x10 grid
- Units display at correct positions
- Clicking a unit selects it and shows reachable tiles
- Clicking a reachable tile moves the unit
- Clicking an unreachable tile does nothing
- Clicking the same unit again deselects it

---

## Panic & Dumb AI Update (2025-12-26)

### Tasks Completed

1. **Allow selecting panicked units**
  - Updated `client/src/App.tsx` to allow selecting any alive unit (including those with `panicState !== "none"`) so their stats can be inspected.
  - Units that are panicking are still prevented from being ordered (movement/actions disabled).

2. **Panic behavior clarified & automated**
  - Panic actions processed automatically at the start of a panicked unit's turn via existing panic handlers in `client/src/game/panic.ts` and `client/src/App.tsx`.
  - Panic retreat uses `executePanicRetreat()` and panic fire uses `executePanicFire()`.

3. **Dumb enemy AI (Team B)**
  - Added a toggle in the UI to enable/disable the dumb AI (`Dumb AI: ON/OFF`).
  - Implemented a simple AI in `client/src/App.tsx`:
    - At an AI unit's turn (team B), it finds the nearest enemy (team A).
    - If it has ammo and can get within 3 tiles, it will shoot the nearest enemy.
    - If not in range, it will move toward the target and prefer grouping with allies.
    - When out of ammo, it attempts a bayonet charge (uses existing `performBayonet()` logic).
    - AI actions mark the unit as used and append movement/combat logs.

4. **Tracker updated**
  - This `tracker.md` now includes the above changes and notes.

### Notes / Next Steps

- The AI is intentionally simple (dumb) as requested — it moves toward the nearest enemy, groups slightly with allies, shoots within 3 tiles, and bayonets when out of ammo.
- Please run the app and toggle `Dumb AI` to validate behavior in-play; observe logs for AI actions.
- If you want more advanced AI or to make AI-controlled player fully autonomous across rounds, I can extend it to take multi-step pathing, consider cover, or make tactical choices.

## Turn System + Unit Cards + Movement Logging Implementation

### Completed Tasks

1. **Updated `client/src/game/turn.ts`**
   - Created `TurnState` type with `currentPlayer`, `turnNumber`, and `usedUnitIds`
   - Implemented `createInitialTurnState()` - starts with Player A, turn 1
   - Implemented `switchTurn()` - switches between Player A and B, increments turn when B finishes
   - Implemented `markUnitUsed()` - adds unit to used set
   - Implemented `allUnitsUsed()` - checks if all current player's units have been used

2. **Updated `client/src/game/units.ts`**
   - Added `type: "infantry" | "cavalry" | "artillery"` field to Unit
   - Added `name: string` field to Unit (e.g., "Line Infantry")
   - Updated `TEST_UNITS` to include 4 units (2 per team) with type and name

3. **Updated `client/src/game/log.ts`**
   - Expanded `LogEntry` type with `timestamp` field
   - Created `createLogEntry()` helper function
   - Implemented `generateMovementLog()` with flavor text variants:
     - Different messages for infantry, cavalry, artillery
     - Random selection from multiple variants
     - Includes unit name and step count

4. **Created `client/src/components/UnitCard.tsx`**
   - Displays unit information when a unit is selected
   - Shows unit name, ID, team, position, movement points, and type
   - Color-coded by team (A = blue, B = red)
   - Shows placeholder message when no unit is selected

5. **Created `client/src/components/LogDisplay.tsx`**
   - Displays battle log entries in reverse chronological order
   - Shows turn number and log text
   - Scrollable container for multiple log entries

6. **Updated `client/src/App.tsx`**
   - Added `turnState` state management
   - Added `logs` state for movement logging
   - Computed `playableUnits` - filters units by current player and unused status
   - Updated `reachable` computation to only show for playable units
   - Updated `handleUnitClick`:
     - Only allows selecting units from current player's team
     - Only allows selecting unused units
   - Updated `handleTileClick`:
     - Enforces turn restrictions
     - Marks unit as used after movement
     - Generates and logs movement message
     - Clears selection after moving
   - Added `useEffect` to automatically switch turns when all units are used
   - Added turn display at top of screen showing current player and remaining units
   - Integrated `UnitCard` in side panel
   - Integrated `LogDisplay` in side panel

### Key Features Implemented

- ✅ Two-player turn system (Player A and Player B)
- ✅ Each player has playable units that can be actioned
- ✅ Turn automatically switches when all units have been used
- ✅ Current player's turn displayed at top of screen with remaining unit count
- ✅ Unit selection restricted to current player's team and unused units
- ✅ Unit movement restricted to current player's team and unused units
- ✅ Units marked as used after moving
- ✅ Unit card displayed in side panel when unit is selected
- ✅ Movement logging with flavor text variants
- ✅ Battle log displayed in side panel

### Files Modified/Created

- `client/src/game/turn.ts` - **UPDATED** - Complete turn system implementation
- `client/src/game/units.ts` - **UPDATED** - Added type and name fields, expanded TEST_UNITS
- `client/src/game/log.ts` - **UPDATED** - Movement logging with flavor text
- `client/src/components/UnitCard.tsx` - **NEW FILE** - Unit information display
- `client/src/components/LogDisplay.tsx` - **NEW FILE** - Battle log display
- `client/src/App.tsx` - **UPDATED** - Turn management, restrictions, logging, UI updates

### Testing Notes

- Turn starts with Player A
- Only Player A's units can be selected/moved
- After moving a unit, it's marked as used
- When all Player A units are used, turn switches to Player B
- Turn number increments when switching from B to A
- Unit card shows correct information when unit is selected
- Movement logs appear with appropriate flavor text
- Turn display shows current player and remaining unit count

---

## Combat System + Panic States Implementation

### Completed Tasks

1. **Updated `client/src/game/units.ts`**
   - Added combat stats: `ammo`, `morale`, `hp`, `maxHp`, `meleeProwess`
   - Added `panicState: PanicState` field ("none" | "retreating" | "panic_fire")
   - Created `getSpriteUrl()` helper - Team B uses `infantry_red_idle.png`
   - Updated `TEST_UNITS` with all combat stats initialized

2. **Updated `client/src/game/log.ts`**
   - Created scalable `FlavorTextSystem` class for easy expansion
   - Added combat flavor text variants:
     - Fire: "fires a volley", "unleashes musket fire", etc.
     - Hit: "is struck by enemy fire", "takes fire from the enemy", etc.
     - Miss: "is missed by enemy fire", "escapes unscathed", etc.
     - Morale hits: Different messages for being shot at vs. being hit
     - Bayonet: Charge, fight, win, retreat messages
     - Panic: Panic state, retreat, panic fire messages
   - Expanded movement variants (added more infantry movement options)
   - Created helper functions for each flavor text category

3. **Created `client/src/game/combat.ts`**
   - Implemented `calculateAccuracy()` - Musket accuracy curve:
     - Best at medium range (3-5 tiles, 70-75% accuracy)
     - Worse at close range (1-2 tiles, 40-50%) and long range (6+ tiles, 25-55%)
     - Morale affects accuracy (-30% to +10% based on morale 0-100)
   - Implemented `rollHit()` - Random hit determination
   - Implemented `calculateShootDamage()` - 15-25 damage
   - Implemented `calculateMoraleLossFromShot()` - 15-30 if hit, 5-10 if miss
   - Implemented `getEnemyUnitsInRange()` - Finds enemy units within firing range (7 tiles)
   - Implemented `isAdjacent()` - Checks if units are adjacent
   - Implemented `calculateMeleeCombat()` - Bayonet combat calculation:
     - Power = (meleeProwess * 0.4) + (morale * 0.3) + (hp * 0.3)
     - Adds randomness (±10%)
     - Returns winner, loser, and damage
   - Implemented `findRetreatPosition()` - Finds valid retreat position 1 step away from winner

4. **Created `client/src/game/panic.ts`**
   - Implemented `findNearestEnemy()` - Finds closest enemy unit
   - Implemented `findRetreatDirection()` - Calculates retreat direction away from enemy
   - Implemented `executePanicRetreat()` - Moves unit away from enemy at half movement
   - Implemented `executePanicFire()` - Randomly shoots at enemy units in range

5. **Updated `client/src/components/UnitCard.tsx`**
   - Added combat stats display: HP, Morale (color-coded), Ammo, Melee Prowess
   - Added Actions section showing attackable units
   - Shows "Shoot" button for units with ammo
   - Shows "Bayonet" button for adjacent enemy infantry
   - Shows panic state indicator
   - Color-coded morale (green >70%, orange >40%, red ≤40%)

6. **Updated `client/src/components/IsoBoard.tsx`**
   - Added `attackableUnits` prop
   - Visual indicators:
     - Red ring around attackable enemy units
     - Red dashed ring around panicking units
     - Selection ring (white) for selected units

7. **Updated `client/src/App.tsx`**
   - Added `attackableUnits` computed via `useMemo` - enemy units in range for selected unit
   - Implemented `handleShoot()`:
     - Calculates accuracy based on distance and morale
     - Rolls for hit/miss
     - Applies damage and morale loss
     - Generates flavor text logs (fire, hit/miss, morale)
     - Consumes ammo
     - Marks unit as used
   - Implemented `handleBayonet()`:
     - Checks adjacency
     - Calculates melee combat
     - Updates HP and morale (loser to 0)
     - Sets loser to panic state "retreating"
     - Moves loser 1 step away from winner
     - Generates flavor text logs (charge, fight, win, retreat, panic)
     - Marks attacker as used
   - Updated `handleTileClick()`:
     - Prevents moving into enemy infantry (allows bayonet action instead)
     - Prevents panicking units from moving manually
   - Added panic state handler `useEffect`:
     - Processes "retreating" units - moves them away from enemy
     - Processes "panic_fire" units - randomly shoots at enemies
     - Generates panic logs
     - Units that flee off-board are marked as dead (hp: 0)

### Key Features Implemented

- ✅ Team B uses red sprite (`infantry_red_idle.png`)
- ✅ Scalable flavor text system (easy to add more variants)
- ✅ Line infantry shooting:
  - Range-based accuracy (musket curve)
  - Morale affects accuracy
  - Ammo consumption
  - Damage and morale loss on hit
  - Morale loss even on miss
  - Flavor text for firing, hits, misses, morale changes
- ✅ Bayonet charge:
  - Available when adjacent to enemy infantry
  - Melee combat calculation (melee prowess + morale + HP)
  - Loser goes to 0 morale and panics
  - Loser retreats 1 step away
  - Flavor text for charge, fight, result, retreat
- ✅ Panic states:
  - Triggered when morale hits 0
  - Two panic behaviors:
    - **Retreating**: Moves away from enemy at half movement
    - **Panic Fire**: Randomly shoots at enemies in range
  - Panic logs for all actions
  - Visual indicators on board (red dashed ring)
  - Units that flee off-board are eliminated

### Files Modified/Created

- `client/src/game/units.ts` - **UPDATED** - Added combat stats, panic state, red sprite for team B
- `client/src/game/log.ts` - **UPDATED** - Scalable flavor text system with combat variants
- `client/src/game/combat.ts` - **NEW FILE** - Shooting accuracy, damage, melee combat
- `client/src/game/panic.ts` - **NEW FILE** - Panic state handling
- `client/src/components/UnitCard.tsx` - **UPDATED** - Combat stats and action buttons
- `client/src/components/IsoBoard.tsx` - **UPDATED** - Visual indicators for attackable/panicking units
- `client/src/App.tsx` - **UPDATED** - Combat actions, panic handling, attackable units

### Testing Notes

- Team B units display with red sprites
- Selecting a unit shows attackable enemies in UnitCard
- Shooting consumes ammo and applies damage/morale loss
- Accuracy varies by distance (best at 3-5 tiles)
- Morale affects shooting accuracy
- Bayonet charge available when adjacent to enemy infantry
- Melee combat determines winner based on stats
- Loser panics and retreats after bayonet combat
- Panicking units automatically retreat or panic fire
- Panic states are visually indicated on board
- All combat actions generate appropriate flavor text logs

---

## Faction System + Improved Combat UI Implementation

### Completed Tasks

1. **Created `client/src/game/factions.ts`**
   - Faction A: Latin/Roman Empire based names (18th century military)
     - Infantry: "Legio Prima", "Cohors Prima", "Manipulus Primus", etc.
     - Cavalry: "Equites Primus", "Ala Prima", etc.
     - Artillery: "Ballistae Prima", "Catapultae Prima", etc.
   - Faction B: French names with queen as emperor
     - Infantry: "Régiment de la Reine", "Régiment Royal", etc.
     - Cavalry: "Régiment de Cavalerie de la Reine", etc.
     - Artillery: "Artillerie de la Reine", etc.
   - `generateUnitName()` function randomly selects from name pools
   - `getFactionDisplayName()` and `getFactionLeader()` helpers

2. **Updated `client/src/game/units.ts`**
   - Units now use `generateUnitName()` for faction-based naming
   - TEST_UNITS automatically get appropriate names based on team

3. **Refactored `client/src/App.tsx`**
   - Created reusable `performShoot()` function that can be called from:
     - Manual shooting (via action mode)
     - Panic fire (reuses same system)
   - Created `performBayonet()` function that:
     - Checks if unit needs to move to reach target (within 2 squares)
     - Moves unit if needed, then performs bayonet attack
     - If already adjacent, performs bayonet immediately
   - Added action mode state: "none" | "shoot" | "bayonet"
   - Added hoveredUnitId state for mouseover highlighting
   - Updated `handleUnitClick()` to support:
     - Clicking enemy units to shoot (when in shoot mode)
     - Clicking enemy units to bayonet (when in bayonet mode)
   - Computed `attackRangeTiles` and `bayonetRangeTiles` for visual feedback

4. **Updated `client/src/game/combat.ts`**
   - Added `getAttackRangeTiles()` - returns all tiles within shooting range
   - Added `getBayonetRangeTiles()` - returns all tiles within bayonet range (2 squares)

5. **Updated `client/src/game/panic.ts`**
   - `executePanicFire()` now returns target info
   - Panic fire calls `performShoot()` to reuse shooting system

6. **Updated `client/src/components/IsoBoard.tsx`**
   - Added `attackRangeTiles` prop - highlights tiles in shooting range (orange)
   - Added `bayonetRangeTiles` prop - highlights tiles in bayonet range (red)
   - Added `hoveredUnitId` prop and `onUnitHover` callback
   - Added mouseover highlighting for attackable enemy units (yellow glow)
   - Visual indicators:
     - Orange tiles = shooting range
     - Red tiles = bayonet range
     - Yellow glow on hover = attackable enemy unit

7. **Updated `client/src/components/UnitCard.tsx`**
   - Replaced individual action buttons with action mode buttons
   - "Shoot" button activates shoot mode
   - "Bayonet" button activates bayonet mode
   - "Cancel" button exits action mode
   - Shows instructions based on current action mode
   - Action mode buttons highlight when active

### Key Features Implemented

- ✅ Faction-based unit naming:
  - Faction A uses Latin/Roman names
  - Faction B uses French names (queen as emperor)
  - Names randomly selected from type-specific pools
- ✅ Panic fire now uses same shoot system (unified combat logic)
- ✅ Attack range highlighting:
  - Orange tiles show shooting range when shoot mode active
  - Red tiles show bayonet range when bayonet mode active
- ✅ Mouseover highlighting:
  - Attackable enemy units glow yellow on hover

---

## Multiplayer HTTP (2026-01-06)

### Work completed (initial)

1. **Server endpoints (FastAPI)**
   - Added server in `server/main.py` with in-memory match store (`MATCHES`).
   - Endpoints implemented:
     - `POST /matches` — create match (returns `matchId` + `joinCode`).
     - `POST /matches/join` — join by `joinCode`, returns `playerId` and `team` assignment.
     - `GET /matches/{matchId}` — fetch authoritative match state (includes `version` and `events`).
     - `POST /matches/{matchId}/actions` — submit actions with `expectedVersion` and `clientActionId` for idempotency.
   - MOVE action supported server-side with validation: ownership, turn, not-used, distance limit, destination free.
   - Server stores `processedClientActions` to ensure idempotency and returns `409` on version mismatch.

2. **Client changes**
   - Added `client/src/api/multiplayer.ts` — helpers for `createMatch`, `joinMatch`, `getMatch`, `postAction`, and `getPlayerId()` (localStorage).
   - Added `client/src/components/Lobby.tsx` — UI to create or join matches using `joinCode`.
   - `client/src/App.tsx` updated to:
     - Keep `playerId` in localStorage and create `matchId` / `playerTeam` state when joining.
     - Poll server match state every ~1s and adopt server `units` and `turnState`.
     - Send MOVE actions to `POST /matches/{matchId}/actions` with `expectedVersion` and `clientActionId` instead of local moves when in a match.
     - Show `Lobby` in side panel when not in a match.

### Notes / Next Tasks

- [ ] Test end-to-end: run FastAPI server and Vite client, create match, join with second client, validate polling and move actions.
- [ ] Implement server validation for SHOOT, BAYONET, END_TURN and corresponding client wiring.
- [ ] Add events/log propagation on server actions (currently events are appended; consider returning them in action responses).
- [ ] Add stronger movement/path validation (optional pathfinding) and turn progression rules (advance when all units used).
- [ ] Add automated tests for server endpoints (pytest) and client integration tests (optional).

### Current Known Limitations

- No persistence: server state is memory-only and will be lost on restart.
- No spectators, only two players (A/B) supported for now.
- No websockets: client polls every second as requested.
- Only MOVE implemented server-side; other actions will follow.

- ✅ Improved combat interaction:
  - Select unit → Choose action mode (Shoot/Bayonet) → Click enemy
  - Shooting: Click enemy units directly (no buttons)
  - Bayonet: Click enemy within 2 squares, unit moves if needed then attacks
- ✅ Bayonet charge movement:
  - If enemy is within 2 squares but not adjacent, unit moves first
  - Then performs bayonet attack automatically
  - If already adjacent, attacks immediately

### Files Modified/Created

- `client/src/game/factions.ts` - **NEW FILE** - Faction naming system
- `client/src/game/units.ts` - **UPDATED** - Uses faction-based naming
- `client/src/game/combat.ts` - **UPDATED** - Added range tile functions
- `client/src/game/panic.ts` - **UPDATED** - Panic fire uses performShoot
- `client/src/components/IsoBoard.tsx` - **UPDATED** - Attack range and hover highlights
- `client/src/components/UnitCard.tsx` - **UPDATED** - Action mode buttons
- `client/src/App.tsx` - **UPDATED** - Action modes, unified shoot system, bayonet movement

### Testing Notes

- Units generate appropriate names based on faction
- Panic fire uses same accuracy/damage system as manual shooting
- Attack range tiles highlight correctly when action mode active
- Enemy units highlight on mouseover when attackable
- Shooting: Select unit → Click Shoot → Click enemy
- Bayonet: Select unit → Click Bayonet → Click enemy (moves if needed)
- Bayonet automatically moves unit if enemy is within 2 squares but not adjacent

---

## Alternating Unit Turns + Panic Stage + Win Conditions Implementation

### Completed Tasks

1. **Updated `client/src/game/turn.ts`**
   - Changed from team-based turns to alternating unit turns
   - New `TurnState` structure:
     - `currentUnitId: string | null` - Current unit taking turn
     - `roundNumber: number` - Round counter (increments when all units act)
     - `usedUnitIds: Set<string>` - Units that have acted this round
     - `phase: "panic" | "normal"` - Current phase (panic or normal)
   - `createInitialTurnState()` - Finds first panicked unit or first unit
   - `getNextUnit()` - Gets next unit to act (prioritizes panicked units in panic phase)
   - `advanceTurn()` - Advances to next unit or new round
   - `markUnitUsed()` - Marks unit as having acted
   - `allUnitsUsed()` - Checks if all units have acted

2. **Created `client/src/game/winConditions.ts`**
   - Scalable win condition system
   - `WinCondition` type with id, name, and check function
   - First win condition: "Total Elimination" - all units on one team dead
   - `checkWinConditions()` - Checks all conditions, returns winner
   - `addWinCondition()` - Allows adding new conditions easily

3. **Updated `client/src/App.tsx`**
   - **Turn System Changes:**
     - Uses `currentUnitId` instead of `currentPlayer`
     - Each unit acts once per round
     - After all units act, new round begins
     - Panic phase: Panicked units act first
     - Normal phase: Non-panicked units act
   - **Panic Stage:**
     - Auto-processes panicked units when it's their turn
     - Panic actions count as the unit's action for the round
     - Panicked units perform their panic action automatically
   - **Range Validation:**
     - Shooting checks if target is within 7 tiles
     - Bayonet checks if target is within 2 tiles
     - Shows notification if out of range
   - **Ammo Check:**
     - `performShoot()` checks ammo before shooting
     - Shows notification if unit is out of ammunition
     - Returns false if no ammo (prevents action)
   - **Debug Logging:**
     - Added `debugMode` state and toggle button
     - When enabled, logs detailed combat math:
       - Distance, base accuracy, morale, final accuracy, roll, hit/miss
   - **Win Conditions:**
     - Checks win conditions after each unit update
     - Shows win notification when match ends
     - Displays winner team and condition name
   - **UI Updates:**
     - Shows current unit's turn (not player's turn)
     - Shows round number and phase (Panic/Normal)
     - Shows remaining units in round
     - Notification display for errors/out of ammo
     - Win condition display when match ends
     - Debug mode toggle button

4. **Updated `client/src/components/UnitCard.tsx`**
   - Updated `canAct` check to use `currentUnitId` instead of `currentPlayer`

### Key Features Implemented

- ✅ Alternating unit turns:
  - Each unit acts once per round
  - After all units act, new round begins
  - No more team-based turns
- ✅ Panic stage:
  - Panicked units act first (panic phase)
  - Panic actions count as unit's action
  - Auto-processes when it's their turn
  - Then non-panicked units act (normal phase)
- ✅ Range validation:
  - Shooting only works if target within 7 tiles
  - Bayonet only works if target within 2 tiles
  - Shows notification if out of range
- ✅ Ammo check:
  - Units cannot shoot without ammo
  - Shows notification: "Unit is out of ammunition!"
  - Prevents action if no ammo
- ✅ Debug logging:
  - Toggle button to enable/disable debug mode
  - When enabled, logs detailed combat calculations:
    - Distance, base accuracy, morale modifier, final accuracy
    - Roll value, hit/miss result
- ✅ Win conditions:
  - Scalable system for adding conditions
  - First condition: Total Elimination (all units on one team dead)
  - Shows win notification with winner and condition
  - Match ends when condition is met

### Files Modified/Created

- `client/src/game/turn.ts` - **UPDATED** - Complete rewrite for unit-based turns
- `client/src/game/winConditions.ts` - **NEW FILE** - Scalable win condition system
- `client/src/App.tsx` - **UPDATED** - New turn system, panic stage, range validation, ammo checks, debug logging, win conditions
- `client/src/components/UnitCard.tsx` - **UPDATED** - Updated canAct check

### Testing Notes

- Turn system: Each unit acts once per round, then new round begins
- Panic stage: Panicked units automatically perform panic actions first
- Panic actions count as the unit's action (they can't act again that round)
- Range validation: Can't shoot/bayonet targets out of range
- Ammo check: Can't shoot without ammo (shows notification)
- Debug mode: Toggle to see detailed combat math in logs
- Win conditions: Match ends when all units on one team are dead
- Win notification shows winner team and condition name


---

## Rules Engine Extraction (2026-12-09)

All game rules moved out of `App.tsx` into `client/src/engine/`, a pure TypeScript module with no React, timers or `Math.random`. It is meant to run unchanged on a future TypeScript server.

### Shape

- `applyAction(state, action)` → `{ ok, state, events }` is the only way the game changes. Actions: `MOVE`, `SHOOT`, `BAYONET`, `HOLD`. The input state is never mutated.
- Dice come from a seeded RNG stored in `GameState.rngState`, so the same state + action always gives the same result (replays, server authority).
- After each action the engine checks win conditions, passes the turn when a side has no orderable units left, and resolves the next side's panic phase automatically. All of it is reported as `GameEvent`s.
- `UNIT_DEFS` (`engine/unitDefs.ts`) is the unit catalog; units are built from a def and abilities are granted per def. This is where cards/collection/upgrades plug in later.
- `chooseAiAction(state, team)` is the dumb AI as a pure function.
- The UI (`App.tsx`) sends actions, then plays the returned events back at reading pace (`game/narrate.ts` turns events into log lines and step-by-step board updates).
- Tests: `client/src/engine/engine.test.ts` (`pnpm test`, vitest).

### Behavior changes

- Dead units are no longer drawn and no longer block tiles.
- Morale reaching 0 always panics a unit (before, a miss could drop morale to 0 without panic).
- A panicking unit hemmed in by other units now cowers in place; it only routs (is eliminated) when its escape route leads off the board. Before, being blocked killed it.
- A melee loser falls straight back, or sidesteps if blocked.
- Charges from 2 tiles step to a free tile next to the target (before, a diagonal charge tried to step onto the target's own tile).
- New **Hold** button, so a unit with no legal move or target can't soft-lock the turn.
- The unit card and its Shoot/Bayonet buttons show in local play again (they had only appeared inside an online match).
- Each side's units get distinct names.
- Online: actions now use the player id the server issued on join (the local id was always rejected). The prototype server still only knows `MOVE` and never advances turns.

### Next

- Replace the FastAPI prototype with a TypeScript server that imports `client/src/engine` (move it to a shared package then) and talks over WebSockets.
- Pick the setting, then design the ability system on top of `UNIT_DEFS`.
