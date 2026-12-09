import { dist, neighbors, posKey, tilesInRange } from "./grid";
import type { Ability, GameState, Pos, TeamId, Unit } from "./types";
import { getDef } from "./unitDefs";

// Read-only questions about a game state. Safe to call from UI code.

export function getUnit(state: GameState, unitId: string): Unit | undefined {
  return state.units.find((u) => u.id === unitId);
}

export function isAlive(u: Unit): boolean {
  return u.hp > 0;
}

export function aliveUnits(state: GameState): Unit[] {
  return state.units.filter(isAlive);
}

/** Tiles occupied by living units. The dead don't block movement. */
export function occupiedTiles(state: GameState): Set<string> {
  return new Set(aliveUnits(state).map((u) => posKey(u)));
}

export function unitAt(state: GameState, p: Pos): Unit | undefined {
  return state.units.find((u) => isAlive(u) && u.x === p.x && u.y === p.y);
}

export function hasAbility(u: Unit, ability: Ability): boolean {
  return getDef(u.defId).abilities.includes(ability);
}

export function shootRange(u: Unit): number {
  return getDef(u.defId).stats.shootRange;
}

export function chargeRange(u: Unit): number {
  return getDef(u.defId).stats.chargeRange;
}

/** Can this unit be given an order right now? */
export function isActionable(state: GameState, unitId: string): boolean {
  const u = getUnit(state, unitId);
  return (
    !!u &&
    state.result === null &&
    isAlive(u) &&
    u.team === state.turn.currentPlayer &&
    u.panicState === "none" &&
    !state.turn.usedUnitIds.includes(u.id)
  );
}

export function actionableUnits(state: GameState, team: TeamId = state.turn.currentPlayer): Unit[] {
  if (team !== state.turn.currentPlayer) return [];
  return state.units.filter((u) => isActionable(state, u.id));
}

/** Free tiles within the unit's movement points (Manhattan, no pathfinding yet). */
export function reachableTiles(state: GameState, u: Unit): Pos[] {
  if (!hasAbility(u, "move")) return [];
  const occupied = occupiedTiles(state);
  return tilesInRange(u, u.mp, state.boardSize).filter((p) => !occupied.has(posKey(p)));
}

export function enemiesInShootRange(state: GameState, u: Unit): Unit[] {
  const range = shootRange(u);
  return aliveUnits(state).filter((e) => e.team !== u.team && dist(u, e) <= range);
}

export function shootRangeTiles(state: GameState, u: Unit): Pos[] {
  return tilesInRange(u, shootRange(u), state.boardSize);
}

export function chargeRangeTiles(state: GameState, u: Unit): Pos[] {
  return tilesInRange(u, chargeRange(u), state.boardSize);
}

/**
 * Where an attacker must step to get into melee with a target.
 * "adjacent" = already in contact; null = can't reach this turn.
 */
export function chargeStep(state: GameState, attacker: Unit, target: Unit): Pos | "adjacent" | null {
  const d = dist(attacker, target);
  if (d === 1) return "adjacent";
  if (d > chargeRange(attacker)) return null;
  // One free step that ends next to the target (first match in a fixed order,
  // so the result is deterministic).
  const occupied = occupiedTiles(state);
  const step = neighbors(attacker, state.boardSize).find(
    (p) => !occupied.has(posKey(p)) && dist(p, target) === 1,
  );
  return step ?? null;
}

export function enemiesInChargeRange(state: GameState, u: Unit): Unit[] {
  return aliveUnits(state).filter((e) => e.team !== u.team && chargeStep(state, u, e) !== null);
}
