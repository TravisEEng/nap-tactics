import { dist } from "./grid";
import { actionableUnits, aliveUnits, hasAbility, reachableTiles, shootRange } from "./queries";
import type { Action, GameState, Pos, TeamId, Unit } from "./types";

// Simple ("dumb") AI: one order for one unit at a time. Deterministic, no RNG.
// Picks the closest enemy (weighted toward shaken ones), shoots at 3 tiles or
// less, otherwise advances, keeping loosely together with its allies. Out of
// ammo, it closes in and uses the bayonet when adjacent.

const PREFERRED_SHOOT_DISTANCE = 3;

export function chooseAiAction(state: GameState, team: TeamId): Action | null {
  if (state.result || state.turn.currentPlayer !== team) return null;
  const unit = actionableUnits(state, team)[0];
  if (!unit) return null;

  const enemies = aliveUnits(state).filter((u) => u.team !== team);
  if (enemies.length === 0) return { type: "HOLD", unitId: unit.id };

  const target = pickTarget(unit, enemies);
  const d = dist(unit, target);

  if (hasAbility(unit, "shoot") && unit.ammo > 0) {
    if (d <= PREFERRED_SHOOT_DISTANCE && d <= shootRange(unit)) {
      return { type: "SHOOT", unitId: unit.id, targetId: target.id };
    }
    const allies = aliveUnits(state).filter((u) => u.team === team && u.id !== unit.id);
    const centroid = allies.length
      ? {
          x: Math.round(allies.reduce((s, a) => s + a.x, 0) / allies.length),
          y: Math.round(allies.reduce((s, a) => s + a.y, 0) / allies.length),
        }
      : { x: unit.x, y: unit.y };
    return moveToward(state, unit, (p) => dist(p, target) - 0.1 * dist(p, centroid));
  }

  if (hasAbility(unit, "bayonet") && d === 1) {
    return { type: "BAYONET", unitId: unit.id, targetId: target.id };
  }
  return moveToward(state, unit, (p) => dist(p, target));
}

/** Closest enemy, with low-morale targets counting as closer. */
function pickTarget(unit: Unit, enemies: Unit[]): Unit {
  const score = (e: Unit) => dist(unit, e) - (100 - e.morale) * 0.1;
  return enemies.reduce((best, e) => (score(e) < score(best) ? e : best));
}

function moveToward(state: GameState, unit: Unit, score: (p: Pos) => number): Action {
  const tiles = reachableTiles(state, unit);
  if (tiles.length === 0) return { type: "HOLD", unitId: unit.id };
  const best = tiles.reduce((b, p) => (score(p) < score(b) ? p : b));
  return { type: "MOVE", unitId: unit.id, to: best };
}
