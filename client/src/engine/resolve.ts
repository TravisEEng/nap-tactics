import {
  calculateAccuracy,
  resolveMelee,
  rollMeleeMoraleLoss,
  rollMoraleLossFromShot,
  rollPanicState,
  rollShootDamage,
} from "./combat";
import { dist, inBounds, posKey } from "./grid";
import { occupiedTiles } from "./queries";
import type { Rng } from "./rng";
import type { GameEvent, GameState, Pos, Unit } from "./types";
import { checkWinConditions } from "./winConditions";

// Mutating resolution steps. They only ever run on a draft copy of the state
// inside applyAction, never on state the caller holds.

export type Ctx = {
  state: GameState;
  rng: Rng;
  events: GameEvent[];
};

export function markUsed(ctx: Ctx, unitId: string): void {
  if (!ctx.state.turn.usedUnitIds.includes(unitId)) {
    ctx.state.turn.usedUnitIds.push(unitId);
  }
}

export function moveUnit(u: Unit, to: Pos): Pos {
  const from = { x: u.x, y: u.y };
  u.x = to.x;
  u.y = to.y;
  return from;
}

function applyDamage(ctx: Ctx, u: Unit, amount: number): void {
  u.hp = Math.max(0, u.hp - amount);
  ctx.events.push({ type: "damaged", unitId: u.id, amount, hp: u.hp });
  if (u.hp === 0) ctx.events.push({ type: "died", unitId: u.id });
}

/** Lower morale; a unit whose morale hits 0 panics (retreat or panic fire). */
function applyMoraleLoss(
  ctx: Ctx,
  u: Unit,
  loss: number,
  cause: "shot_hit" | "shot_miss" | "melee_loss",
): void {
  if (u.hp <= 0) return;
  const before = u.morale;
  u.morale = Math.max(0, u.morale - loss);
  ctx.events.push({ type: "moraleChanged", unitId: u.id, delta: u.morale - before, morale: u.morale, cause });
  if (u.morale === 0 && u.panicState === "none") {
    u.panicState = rollPanicState(ctx.rng);
    ctx.events.push({ type: "panicked", unitId: u.id, panicState: u.panicState });
  }
}

export function shoot(ctx: Ctx, attacker: Unit, target: Unit, panicked = false): void {
  const distance = dist(attacker, target);
  const accuracy = calculateAccuracy(distance, attacker.morale);
  const roll = ctx.rng.percent();
  const hit = roll < accuracy;
  attacker.ammo -= 1;
  ctx.events.push({
    type: "fired",
    attackerId: attacker.id,
    targetId: target.id,
    distance,
    accuracy,
    roll,
    hit,
    panicked,
  });
  if (hit) applyDamage(ctx, target, rollShootDamage(ctx.rng));
  applyMoraleLoss(ctx, target, rollMoraleLossFromShot(ctx.rng, hit), hit ? "shot_hit" : "shot_miss");
}

/** One step directly away from `from`, else a sidestep. Null if all blocked. */
function fallBackTile(state: GameState, u: Unit, from: Pos): Pos | null {
  const dirX = Math.sign(u.x - from.x);
  const dirY = Math.sign(u.y - from.y);
  const occupied = occupiedTiles(state);
  const candidates: Pos[] = [
    { x: u.x + dirX, y: u.y + dirY },
    { x: u.x + dirY, y: u.y + dirX }, // perpendicular sidesteps
    { x: u.x - dirY, y: u.y - dirX },
  ];
  return (
    candidates.find(
      (p) => (p.x !== u.x || p.y !== u.y) && inBounds(p, state.boardSize) && !occupied.has(posKey(p)),
    ) ?? null
  );
}

export function melee(ctx: Ctx, attacker: Unit, defender: Unit, step: Pos | "adjacent"): void {
  if (step !== "adjacent") {
    const from = moveUnit(attacker, step);
    ctx.events.push({ type: "charged", unitId: attacker.id, from, to: step });
  }
  ctx.events.push({ type: "meleeStarted", attackerId: attacker.id, defenderId: defender.id });

  const result = resolveMelee(ctx.rng, attacker, defender);
  ctx.events.push({ type: "meleeResolved", ...result });
  const winner = result.winnerId === attacker.id ? attacker : defender;
  const loser = winner === attacker ? defender : attacker;

  applyDamage(ctx, loser, result.damage);
  if (loser.hp <= 0) return;
  applyMoraleLoss(ctx, loser, rollMeleeMoraleLoss(ctx.rng), "melee_loss");

  const to = fallBackTile(ctx.state, loser, winner);
  if (to) {
    const from = moveUnit(loser, to);
    ctx.events.push({ type: "fellBack", unitId: loser.id, from, to });
  }
}

/** Records the result and emits gameOver if a win condition is met. */
export function checkWin(ctx: Ctx): boolean {
  if (ctx.state.result) return true;
  const result = checkWinConditions(ctx.state);
  if (!result) return false;
  ctx.state.result = result;
  ctx.events.push({ type: "gameOver", result });
  return true;
}
