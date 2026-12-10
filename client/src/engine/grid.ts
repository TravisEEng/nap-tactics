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
