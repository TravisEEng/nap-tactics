// Read-only rule queries shared by the engine, the UI and the AI.

import { FACING_VECTOR, dist, hasLineOfSight, heightAt, isPassable, neighbors, posKey } from "./grid";
import type { AttackDirection, GameState, Pos, Unit } from "./types";
import { getAbility, getDef, type AbilityDef } from "./unitDefs";

export const HEIGHT_DAMAGE_STEP = 0.1;
export const HEIGHT_DAMAGE_CAP = 0.3;
/** Melee abilities (range 1) can't reach across a bigger height difference than this. */
export const MELEE_MAX_HEIGHT_DIFF = 1;

export function getUnit(state: GameState, id: string): Unit | undefined {
  return state.units.find((u) => u.id === id);
}

export function unitAt(state: GameState, p: Pos): Unit | undefined {
  return state.units.find((u) => u.x === p.x && u.y === p.y);
}

/** Can this unit be (or keep being) activated right now? */
export function canActivate(state: GameState, unit: Unit): boolean {
  if (state.result || unit.team !== state.current) return false;
  if (state.activation) return state.activation.unitId === unit.id;
  return unit.recovery === 0;
}

export function readyUnits(state: GameState, team = state.current): Unit[] {
  return state.units.filter((u) => u.team === team && u.recovery === 0);
}

/**
 * Every tile the unit could end a move on, with the path to it (start excluded).
 * Steps are 4-way, cost 1, may climb or drop at most `jump` levels, may pass
 * through allies but never enemies, and must end on an empty tile.
 */
export function reachableTiles(state: GameState, unit: Unit): Map<string, Pos[]> {
  const def = getDef(unit.defId);
  const { board } = state;
  const occupant = new Map(state.units.map((u) => [posKey(u), u]));
  const result = new Map<string, Pos[]>();
  const seen = new Set([posKey(unit)]);
  let frontier: { pos: Pos; path: Pos[] }[] = [{ pos: { x: unit.x, y: unit.y }, path: [] }];

  for (let step = 0; step < def.move; step++) {
    const next: typeof frontier = [];
    for (const { pos, path } of frontier) {
      for (const n of neighbors(board, pos)) {
        const key = posKey(n);
        if (seen.has(key) || !isPassable(board, n)) continue;
        if (Math.abs(heightAt(board, n) - heightAt(board, pos)) > def.jump) continue;
        const other = occupant.get(key);
        if (other && other.team !== unit.team) continue;
        seen.add(key);
        const nPath = [...path, n];
        if (!other) result.set(key, nPath);
        next.push({ pos: n, path: nPath });
      }
    }
    frontier = next;
  }
  return result;
}

/** Can `unit`, standing at `from`, use `ability` on the unit at `target`? Returns a reason or null. */
export function targetError(
  state: GameState,
  unit: Unit,
  ability: AbilityDef,
  from: Pos,
  target: Pos,
): string | null {
  const d = dist(from, target);
  if (d < ability.minRange || d > ability.range) return "out_of_range";
  if (ability.range === 1 && Math.abs(heightAt(state.board, from) - heightAt(state.board, target)) > MELEE_MAX_HEIGHT_DIFF)
    return "height_blocks_melee";
  // The acting unit may have moved: treat `from` as its position.
  const victim = equalsUnit(unit, target) ? unit : unitAt(state, target);
  if (!victim) return "no_target";
  if (ability.effect === "damage" && victim.team === unit.team) return "invalid_target";
  if (ability.effect === "damage" && !hasLineOfSight(state.board, from, target)) return "no_line_of_sight";
  if (ability.effect === "heal") {
    if (victim.team !== unit.team) return "invalid_target";
    if (victim.hp >= getDef(victim.defId).maxHp) return "target_full_hp";
  }
  return null;
}

function equalsUnit(unit: Unit, p: Pos): boolean {
  return unit.x === p.x && unit.y === p.y;
}

/** Tiles holding a valid target for this ability from `from` (defaults to the unit's tile). */
export function abilityTargets(state: GameState, unit: Unit, abilityId: string, from: Pos = unit): Pos[] {
  const ability = getAbility(unit.defId, abilityId);
  if (!ability) return [];
  return state.units
    .map((u) => ({ x: u.x, y: u.y }))
    .filter((p) => targetError(state, unit, ability, from, p) === null);
}

/** Tiles within an ability's range from `from`, for drawing the range overlay. */
export function abilityRangeTiles(state: GameState, abilityRange: { minRange: number; range: number }, from: Pos): Pos[] {
  const out: Pos[] = [];
  const { width, height } = state.board;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const d = dist(from, { x, y });
      if (d >= abilityRange.minRange && d <= abilityRange.range && d > 0) out.push({ x, y });
    }
  return out;
}

/**
 * Which side of the defender the attack lands on. Compares the vector from
 * defender to attacker with the defender's facing: clearly ahead is front,
 * clearly behind is rear, anything else (including exact diagonals) is side.
 */
export function attackDirection(defender: Unit, attackerPos: Pos): AttackDirection {
  const f = FACING_VECTOR[defender.facing];
  const vx = attackerPos.x - defender.x;
  const vy = attackerPos.y - defender.y;
  const dot = vx * f.x + vy * f.y;
  const cross = Math.abs(vx * f.y - vy * f.x);
  if (dot > cross) return "front";
  if (-dot > cross) return "rear";
  return "side";
}

export function blockChance(defender: Unit, direction: AttackDirection): number {
  const def = getDef(defender.defId);
  if (direction === "front") return def.blockFront;
  if (direction === "side") return def.blockSide;
  return 0;
}

/** Damage multiplier for attacking from `heightDiff` levels above (positive) or below (negative). */
export function heightMultiplier(heightDiff: number): number {
  const bonus = Math.max(-HEIGHT_DAMAGE_CAP, Math.min(HEIGHT_DAMAGE_CAP, heightDiff * HEIGHT_DAMAGE_STEP));
  return 1 + bonus;
}

export type Forecast = {
  effect: "damage" | "heal";
  direction: AttackDirection | null;
  heightDiff: number;
  blockChance: number;
  /** Damage if not blocked, or HP restored. */
  amount: number;
  /** Would an unblocked hit kill the target? */
  lethal: boolean;
};

/** What will happen if `unit`, standing at `from`, uses `ability` on the unit at `target`. Assumes the target is valid. */
export function forecast(state: GameState, unit: Unit, ability: AbilityDef, from: Pos, target: Pos): Forecast {
  const victim = equalsUnit(unit, target) ? unit : unitAt(state, target)!;
  const heightDiff = heightAt(state.board, from) - heightAt(state.board, target);
  if (ability.effect === "heal") {
    const amount = Math.min(ability.power, getDef(victim.defId).maxHp - victim.hp);
    return { effect: "heal", direction: null, heightDiff, blockChance: 0, amount, lethal: false };
  }
  const direction = attackDirection(victim, from);
  const amount = Math.round(ability.power * heightMultiplier(heightDiff));
  return {
    effect: "damage",
    direction,
    heightDiff,
    blockChance: blockChance(victim, direction),
    amount,
    lethal: amount >= victim.hp,
  };
}
