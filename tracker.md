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

