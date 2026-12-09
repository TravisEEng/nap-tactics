import type { Pos } from "./types";

export function posKey(p: Pos): string {
  return `${p.x},${p.y}`;
}

export function equalsPos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function inBounds(p: Pos, size: number): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
}

/** Manhattan distance. */
export function dist(a: Pos, b: Pos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** All board tiles within `range` of origin, excluding the origin itself. */
export function tilesInRange(origin: Pos, range: number, size: number): Pos[] {
  const out: Pos[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = dist(origin, { x, y });
      if (d > 0 && d <= range) out.push({ x, y });
    }
  }
  return out;
}

export function neighbors(p: Pos, size: number): Pos[] {
  return [
    { x: p.x + 1, y: p.y },
    { x: p.x - 1, y: p.y },
    { x: p.x, y: p.y + 1 },
    { x: p.x, y: p.y - 1 },
  ].filter((n) => inBounds(n, size));
}
