import type { Unit } from "./units";

export type Pos = { x: number; y: number };

export function inBounds(p: Pos, size: number) {
  return p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
}

// Manhattan distance works well on square grid tactics.
export function dist(a: Pos, b: Pos) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function reachableTiles(
  unit: Unit,
  size: number,
  occupied: Set<string>,
) {
  const out: Pos[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = dist({ x: unit.x, y: unit.y }, { x, y });
      if (d === 0) continue;
      if (d <= unit.mp && !occupied.has(`${x},${y}`)) out.push({ x, y });
    }
  }
  return out;
}
