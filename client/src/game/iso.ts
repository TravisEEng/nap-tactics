export const TILE_W = 64;
export const TILE_H = 32;

export type Point = { x: number; y: number };

// top-left-ish origin, no centering yet
export function gridToIso(x: number, y: number): Point {
  return {
    x: (x - y) * (TILE_W / 2),
    y: (x + y) * (TILE_H / 2),
  };
}

export function tilePolygonPoints(cx: number, cy: number): string {
  // diamond points around center (cx, cy)
  const halfW = TILE_W / 2;
  const halfH = TILE_H / 2;

  const top = { x: cx, y: cy - halfH };
  const right = { x: cx + halfW, y: cy };
  const bottom = { x: cx, y: cy + halfH };
  const left = { x: cx - halfW, y: cy };

  return `${top.x},${top.y} ${right.x},${right.y} ${bottom.x},${bottom.y} ${left.x},${left.y}`;
}
