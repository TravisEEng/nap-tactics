import type { Board, Facing, Pos, Tile } from "./types";

export const FACINGS: Facing[] = ["N", "E", "S", "W"];

export const FACING_VECTOR: Record<Facing, Pos> = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

export function posKey(p: Pos): string {
  return `${p.x},${p.y}`;
}

export function equalsPos(a: Pos, b: Pos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function inBounds(board: Board, p: Pos): boolean {
  return p.x >= 0 && p.y >= 0 && p.x < board.width && p.y < board.height;
}

export function tileAt(board: Board, p: Pos): Tile {
  return board.tiles[p.y * board.width + p.x];
}

export function heightAt(board: Board, p: Pos): number {
  return tileAt(board, p).height;
}

export function isPassable(board: Board, p: Pos): boolean {
  return inBounds(board, p) && tileAt(board, p).terrain === "ground";
}

/** Manhattan distance. */
export function dist(a: Pos, b: Pos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function neighbors(board: Board, p: Pos): Pos[] {
  return FACINGS.map((f) => ({ x: p.x + FACING_VECTOR[f].x, y: p.y + FACING_VECTOR[f].y })).filter((n) =>
    inBounds(board, n),
  );
}

/** The facing that points most directly from `from` toward `to` (ties prefer the x axis). */
export function facingToward(from: Pos, to: Pos): Facing {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) return dx > 0 ? "E" : "W";
  return dy > 0 ? "S" : "N";
}

/** How far above its tile a unit "sees" from, in height levels. */
export const EYE_HEIGHT = 1;

/**
 * Whether terrain leaves a clear line between two tiles.
 *
 * The sight line runs from EYE_HEIGHT above the first tile to EYE_HEIGHT above
 * the second. A tile in between blocks it when the tile is taller than the line
 * where the line crosses it. So on flat ground a 1-high bump doesn't block, a
 * 2-high rock does, and shooting down from a hill clears more. Units never
 * block. Where the line passes exactly between tiles, it is blocked only if
 * every tile it touches there blocks.
 */
export function hasLineOfSight(board: Board, from: Pos, to: Pos): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) * 4;
  if (steps <= 4) return true; // adjacent or same tile
  const h0 = heightAt(board, from) + EYE_HEIGHT;
  const h1 = heightAt(board, to) + EYE_HEIGHT;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const lineHeight = h0 + (h1 - h0) * t;
    const tiles = tilesUnder(from.x + dx * t, from.y + dy * t).filter(
      (p) => !equalsPos(p, from) && !equalsPos(p, to) && inBounds(board, p),
    );
    if (tiles.length > 0 && tiles.every((p) => heightAt(board, p) > lineHeight)) return false;
  }
  return true;
}

/** The tile(s) under a point; two or four when it sits exactly on a tile edge or corner. */
function tilesUnder(px: number, py: number): Pos[] {
  const axis = (v: number) => (Math.abs(v - Math.floor(v) - 0.5) < 1e-9 ? [v - 0.5, v + 0.5] : [Math.round(v)]);
  return axis(px).flatMap((x) => axis(py).map((y) => ({ x, y })));
}
