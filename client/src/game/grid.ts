export type Pos = { x: number; y: number };

export function posKey(p: Pos): string {
  return `${p.x},${p.y}`;
}

export function equalsPos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function inBounds(p: Pos, size: number) {
  return p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
}

// For TAO-like tactics, Manhattan works well on a grid.
export function dist(a: Pos, b: Pos) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function tilesInRange(origin: Pos, range: number, size: number): Pos[] {
  const out: Pos[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = { x, y };
      if (dist(origin, p) <= range) out.push(p);
    }
  }
  return out;
}
