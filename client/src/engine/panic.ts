import { dist, inBounds, posKey } from "./grid";
import { aliveUnits, enemiesInShootRange, getUnit, occupiedTiles } from "./queries";
import { checkWin, markUsed, moveUnit, shoot, type Ctx } from "./resolve";
import type { GameState, Pos, Unit } from "./types";

// Panic phase: at the start of a player's turn, each of their panicking units
// takes a rally check. Passing restores order; failing makes the unit act on
// its own (flee, or fire wildly). Either way it uses that unit's action.

const RALLY_RADIUS = 3;

export function rallyChance(state: GameState, u: Unit): number {
  const nearby = aliveUnits(state).filter((o) => o.id !== u.id && dist(o, u) <= RALLY_RADIUS);
  const friends = nearby.filter((o) => o.team === u.team).length;
  const enemies = nearby.length - friends;
  return Math.max(15, Math.min(95, u.morale + (friends - enemies) * 10));
}

export function runPanicPhase(ctx: Ctx): void {
  const team = ctx.state.turn.currentPlayer;
  const panickedIds = ctx.state.units
    .filter((u) => u.team === team && u.hp > 0 && u.panicState !== "none")
    .map((u) => u.id);
  if (panickedIds.length === 0) return;

  ctx.events.push({ type: "panicPhase", team });
  for (const id of panickedIds) {
    const u = getUnit(ctx.state, id);
    if (!u || u.hp <= 0) continue;
    markUsed(ctx, u.id);

    const chance = rallyChance(ctx.state, u);
    const roll = ctx.rng.percent();
    const passed = roll < chance;
    ctx.events.push({ type: "rallyCheck", unitId: u.id, chance, roll, passed });

    if (passed) {
      u.panicState = "none";
      u.morale = Math.min(100, u.morale + 25);
      ctx.events.push({ type: "rallied", unitId: u.id, morale: u.morale });
      continue;
    }

    // Small recovery even on failure so units don't stay broken forever.
    const before = u.morale;
    u.morale = Math.min(100, u.morale + 5);
    ctx.events.push({ type: "moraleChanged", unitId: u.id, delta: u.morale - before, morale: u.morale, cause: "rally_failed" });

    if (u.panicState === "retreating") panicRetreat(ctx, u);
    else panicFire(ctx, u);
    if (checkWin(ctx)) return;
  }
}

function nearestEnemy(state: GameState, u: Unit): Unit | null {
  let best: Unit | null = null;
  for (const e of aliveUnits(state)) {
    if (e.team === u.team) continue;
    if (!best || dist(u, e) < dist(u, best)) best = e;
  }
  return best;
}

/** Direction to flee: away from the nearest enemy, or toward the nearest edge. */
function fleeDirection(state: GameState, u: Unit): Pos {
  const enemy = nearestEnemy(state, u);
  if (enemy) return { x: Math.sign(u.x - enemy.x), y: Math.sign(u.y - enemy.y) };
  const half = state.boardSize / 2;
  return { x: u.x < half ? -1 : 1, y: u.y < half ? -1 : 1 };
}

function panicRetreat(ctx: Ctx, u: Unit): void {
  const dir = fleeDirection(ctx.state, u);
  const candidates = [
    { x: u.x + dir.x, y: u.y + dir.y },
    { x: u.x + dir.x, y: u.y },
    { x: u.x, y: u.y + dir.y },
  ].filter((p) => p.x !== u.x || p.y !== u.y);

  const onBoard = candidates.filter((p) => inBounds(p, ctx.state.boardSize));
  if (onBoard.length === 0) {
    // Backed against the edge with nowhere to go but off the field.
    u.hp = 0;
    ctx.events.push({ type: "routed", unitId: u.id });
    return;
  }
  const occupied = occupiedTiles(ctx.state);
  const to = onBoard.find((p) => !occupied.has(posKey(p)));
  if (!to) {
    ctx.events.push({ type: "cowered", unitId: u.id });
    return;
  }
  const from = moveUnit(u, to);
  ctx.events.push({ type: "panicRetreated", unitId: u.id, from, to });
}

function panicFire(ctx: Ctx, u: Unit): void {
  const targets = u.ammo > 0 ? enemiesInShootRange(ctx.state, u) : [];
  if (targets.length === 0) {
    // Nothing to shoot at: the panic turns into flight next time.
    u.panicState = "retreating";
    ctx.events.push({ type: "panicked", unitId: u.id, panicState: "retreating" });
    return;
  }
  shoot(ctx, u, ctx.rng.pick(targets), true);
}
