import type { Unit } from "./units";
import type { Pos } from "./grid";
import { inBounds, dist, posKey } from "./grid";

/**
 * Returns all reachable tiles for a unit based on movement points.
 * Uses Manhattan distance, excludes occupied tiles and tiles off-board.
 */
export function reachableTiles(
  unit: Unit,
  size: number,
  units: Unit[],
): Pos[] {
  const reachable: Pos[] = [];
  const occupiedSet = new Set(
    units.map((u) => posKey({ x: u.x, y: u.y })),
  );

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const pos: Pos = { x, y };
      const key = posKey(pos);

      // Skip if off-board
      if (!inBounds(pos, size)) continue;

      // Skip if occupied (including by this unit)
      if (occupiedSet.has(key)) continue;

      // Check Manhattan distance
      const distance = dist({ x: unit.x, y: unit.y }, pos);
      if (distance <= unit.mp) {
        reachable.push(pos);
      }
    }
  }

  return reachable;
}

