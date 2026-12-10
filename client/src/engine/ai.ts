// Basic AI: looks one activation ahead. For every ready unit it tries
//   move → act,  act → move,  move only,  and act or turn in place,
// with each of the four final facings, and scores the result:
//   + expected damage (after block chance), bonus for likely kills
//   + healing on wounded allies
//   − expected damage enemies could deal to the unit at its final tile and facing
//   + approaching to the unit's preferred distance, ranged units liking high ground
// Fully deterministic (no RNG), always returns a legal plan, never stalls.

import { FACINGS, dist, equalsPos, facingToward, heightAt, posKey } from "./grid";
import { attackDirection, blockChance, forecast, readyUnits, reachableTiles, targetError } from "./rules";
import type { Command, Facing, GameState, Pos, Unit } from "./types";
import { getDef, type AbilityDef } from "./unitDefs";

const KILL_BONUS = 25;
const HEAL_WEIGHT = 0.8;
const THREAT_WEIGHT = 0.3;
/** Share of a unit's cost added to the threat when it would likely die. */
const LETHAL_WEIGHT = 0.5;
const APPROACH_WEIGHT = 2;
const HIGH_GROUND_WEIGHT = 1.5;
const IDLE_RECOVERY_PENALTY = 3;
const FACE_ENEMY_BONUS = 0.5;
/** Approach pressure grows over the match so standoffs resolve. */
const AGGRESSION_PER_TURN = 0.08;

type Plan = { score: number; commands: Command[] };

/** The full list of commands for the AI's turn: an activation ending in END_ACTIVATION, or PASS. */
export function chooseAiPlan(state: GameState): Command[] {
  if (state.result) return [];
  let best: Plan | null = null;
  for (const unit of readyUnits(state)) {
    const plan = bestPlanFor(state, unit);
    if (!best || plan.score > best.score) best = plan;
  }
  return best ? best.commands : [{ type: "PASS" }];
}

function bestPlanFor(state: GameState, unit: Unit): Plan {
  const def = getDef(unit.defId);
  const origin: Pos = { x: unit.x, y: unit.y };
  const destinations = [origin, ...[...reachableTiles(state, unit).values()].map((path) => path[path.length - 1])];
  let best: Plan | null = null;
  const consider = (score: number, commands: Command[]) => {
    if (!best || score > best.score) best = { score, commands };
  };

  for (const dest of destinations) {
    const moved = withUnitAt(state, unit, dest);
    const movedUnit = moved.units.find((u) => u.id === unit.id)!;
    const moveCmd: Command[] = equalsPos(dest, origin) ? [] : [{ type: "MOVE", unitId: unit.id, to: dest }];
    const stance = bestStance(moved, movedUnit);

    // Move (or stay), then act.
    for (const ability of def.abilities) {
      for (const target of targetsFrom(moved, movedUnit, ability)) {
        const value = actionValue(moved, movedUnit, ability, target);
        consider(value + stance.value, [
          ...moveCmd,
          { type: "ACT", unitId: unit.id, abilityId: ability.id, target },
          end(unit, stance.facing),
        ]);
      }
    }
    // Move only (or just turn in place). Spending an activation without acting costs tempo.
    consider(stance.value - def.recovery * IDLE_RECOVERY_PENALTY, [...moveCmd, end(unit, stance.facing)]);
  }

  // Act from where it stands, then move away (hit and run).
  for (const ability of def.abilities) {
    for (const target of targetsFrom(state, unit, ability)) {
      const value = actionValue(state, unit, ability, target);
      for (const dest of destinations) {
        if (equalsPos(dest, origin)) continue;
        const moved = withUnitAt(state, unit, dest);
        const stance = bestStance(moved, moved.units.find((u) => u.id === unit.id)!);
        consider(value + stance.value, [
          { type: "ACT", unitId: unit.id, abilityId: ability.id, target },
          { type: "MOVE", unitId: unit.id, to: dest },
          end(unit, stance.facing),
        ]);
      }
    }
  }
  return best!;
}

function end(unit: Unit, facing: Facing): Command {
  return { type: "END_ACTIVATION", unitId: unit.id, facing };
}

function withUnitAt(state: GameState, unit: Unit, p: Pos): GameState {
  return { ...state, units: state.units.map((u) => (u.id === unit.id ? { ...u, x: p.x, y: p.y } : u)) };
}

function targetsFrom(state: GameState, unit: Unit, ability: AbilityDef): Pos[] {
  return state.units.map((u) => ({ x: u.x, y: u.y })).filter((p) => targetError(state, unit, ability, unit, p) === null);
}

function actionValue(state: GameState, unit: Unit, ability: AbilityDef, target: Pos): number {
  const f = forecast(state, unit, ability, unit, target);
  if (f.effect === "heal") {
    const ally = state.units.find((u) => equalsPos(u, target))!;
    const urgency = 1 + (1 - ally.hp / getDef(ally.defId).maxHp);
    return f.amount * HEAL_WEIGHT * urgency;
  }
  const victim = state.units.find((u) => equalsPos(u, target))!;
  const hitChance = 1 - f.blockChance / 100;
  const dealt = Math.min(f.amount, victim.hp);
  return hitChance * (dealt + (f.lethal ? KILL_BONUS + getDef(victim.defId).cost : 0));
}

/** Best final facing at the unit's current tile, and the value of standing there. */
function bestStance(state: GameState, unit: Unit): { facing: Facing; value: number } {
  const base = approachValue(state, unit);
  const enemies = state.units.filter((u) => u.team !== unit.team);
  const nearest = enemies.length ? enemies.reduce((n, e) => (dist(e, unit) < dist(n, unit) ? e : n)) : null;
  const towardNearest = nearest ? facingToward(unit, nearest) : unit.facing;
  let best = { facing: unit.facing, value: -Infinity };
  for (const facing of FACINGS) {
    // Small tie-breaker: when threats are equal, look at the nearest enemy.
    const value = base - threatPenalty(state, { ...unit, facing }) + (facing === towardNearest ? FACE_ENEMY_BONUS : 0);
    if (value > best.value) best = { facing, value };
  }
  return best;
}

/**
 * Expected damage enemies could deal to `unit` before it can act again.
 * Only one enemy activates per turn, so while this unit recovers for R turns
 * the opponent gets R+1 activations: count the R+1 most dangerous enemies,
 * discounted by how long each needs to recover first.
 */
function threatPenalty(state: GameState, unit: Unit): number {
  const dangers: number[] = [];
  for (const e of state.units) {
    if (e.team === unit.team) continue;
    const eDef = getDef(e.defId);
    const attack = eDef.abilities.find((a) => a.effect === "damage");
    if (!attack) continue;
    const d = dist(e, unit);
    const spare = eDef.move + attack.range - d;
    if (spare < 0) continue;
    // With moves to spare a mobile attacker can pick the weaker side; otherwise it hits from where it stands.
    let direction = attackDirection(unit, e);
    if (spare >= 1 && direction === "front") direction = "side";
    if (spare >= 2 && attack.range === 1) direction = "rear";
    const expected = Math.min(unit.hp, attack.power * (1 - blockChance(unit, direction) / 100));
    dangers.push(expected / (1 + e.recovery));
  }
  const activations = getDef(unit.defId).recovery + 1;
  const threat = dangers
    .sort((a, b) => b - a)
    .slice(0, activations)
    .reduce((sum, x) => sum + x, 0);
  const lethalPenalty = threat >= unit.hp ? getDef(unit.defId).cost * LETHAL_WEIGHT : 0;
  return threat * THREAT_WEIGHT + lethalPenalty;
}

function approachValue(state: GameState, unit: Unit): number {
  const def = getDef(unit.defId);
  const enemies = state.units.filter((u) => u.team !== unit.team);
  const allies = state.units.filter((u) => u.team === unit.team && u.id !== unit.id);
  if (enemies.length === 0) return 0;
  const nearest = Math.min(...enemies.map((e) => dist(e, unit)));
  const heals = def.abilities.some((a) => a.effect === "heal");
  const attack = def.abilities.find((a) => a.effect === "damage");

  if (heals && allies.length > 0) {
    // Stay close to the most wounded ally, a little behind the front.
    const wounded = allies.reduce((w, a) => (a.hp / getDef(a.defId).maxHp < w.hp / getDef(w.defId).maxHp ? a : w));
    return -dist(wounded, unit) * APPROACH_WEIGHT - Math.abs(nearest - 4);
  }
  const preferred = attack ? attack.range : 1;
  const aggression = 1 + state.turn * AGGRESSION_PER_TURN;
  let value = -Math.abs(nearest - preferred) * APPROACH_WEIGHT * aggression;
  if (attack && attack.range > 1) value += heightAt(state.board, unit) * HIGH_GROUND_WEIGHT;
  return value;
}

/** For tests and debugging: does this plan only contain legal commands when applied in order? */
export function planKey(cmds: Command[]): string {
  return cmds
    .map((c) => (c.type === "PASS" ? "PASS" : c.type === "END_ACTIVATION" ? `END:${c.facing}` : `${c.type}:${"to" in c ? posKey(c.to) : posKey(c.target)}`))
    .join(" ");
}
