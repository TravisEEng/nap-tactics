import { dist, equalsPos } from "./grid";
import { runPanicPhase } from "./panic";
import {
  actionableUnits,
  chargeRange,
  chargeStep,
  getUnit,
  hasAbility,
  reachableTiles,
  shootRange,
} from "./queries";
import { checkWin, markUsed, melee, moveUnit, shoot, type Ctx } from "./resolve";
import { createRng } from "./rng";
import type { Action, ActionResult, GameState, TeamId } from "./types";
import { createUnit, type UnitSpawn } from "./unitDefs";

export type GameSetup = {
  boardSize: number;
  units: UnitSpawn[];
  seed: number;
};

export function createGame(setup: GameSetup): GameState {
  return {
    boardSize: setup.boardSize,
    units: setup.units.map(createUnit),
    turn: { currentPlayer: "A", round: 1, usedUnitIds: [] },
    result: null,
    rngState: setup.seed | 0,
  };
}

/** Why an action is illegal, or null if it's allowed. */
export function validateAction(state: GameState, action: Action): string | null {
  if (state.result) return "game_over";
  const unit = getUnit(state, action.unitId);
  if (!unit) return "unknown_unit";
  if (unit.hp <= 0) return "unit_dead";
  if (unit.team !== state.turn.currentPlayer) return "not_your_turn";
  if (state.turn.usedUnitIds.includes(unit.id)) return "already_acted";
  if (unit.panicState !== "none") return "unit_panicking";

  switch (action.type) {
    case "HOLD":
      return null;
    case "MOVE":
      if (!hasAbility(unit, "move")) return "cannot_move";
      return reachableTiles(state, unit).some((p) => equalsPos(p, action.to)) ? null : "tile_unreachable";
    case "SHOOT": {
      if (!hasAbility(unit, "shoot")) return "cannot_shoot";
      if (unit.ammo <= 0) return "out_of_ammo";
      const target = getUnit(state, action.targetId);
      if (!target || target.hp <= 0 || target.team === unit.team) return "invalid_target";
      return dist(unit, target) <= shootRange(unit) ? null : "out_of_range";
    }
    case "BAYONET": {
      if (!hasAbility(unit, "bayonet")) return "cannot_bayonet";
      const target = getUnit(state, action.targetId);
      if (!target || target.hp <= 0 || target.team === unit.team) return "invalid_target";
      if (dist(unit, target) > chargeRange(unit)) return "out_of_range";
      return chargeStep(state, unit, target) ? null : "charge_blocked";
    }
  }
}

/**
 * The only way game state changes. Returns a new state plus the events that
 * happened (including any turn changes and the next player's panic phase).
 * The input state is never mutated.
 */
export function applyAction(state: GameState, action: Action): ActionResult {
  const reason = validateAction(state, action);
  if (reason) return { ok: false, reason };

  const draft = structuredClone(state);
  const ctx: Ctx = { state: draft, rng: createRng(draft), events: [] };
  const unit = getUnit(draft, action.unitId)!;

  switch (action.type) {
    case "HOLD":
      ctx.events.push({ type: "held", unitId: unit.id });
      break;
    case "MOVE": {
      const from = moveUnit(unit, action.to);
      ctx.events.push({ type: "moved", unitId: unit.id, from, to: action.to, steps: dist(from, action.to) });
      break;
    }
    case "SHOOT":
      shoot(ctx, unit, getUnit(draft, action.targetId)!);
      break;
    case "BAYONET": {
      const target = getUnit(draft, action.targetId)!;
      melee(ctx, unit, target, chargeStep(draft, unit, target)!);
      break;
    }
  }

  markUsed(ctx, unit.id);
  settle(ctx);
  return { ok: true, state: draft, events: ctx.events };
}

// Safety cap on automatic turn changes in one settle(). Only reachable if every
// unit on both sides is stuck panicking for many turns in a row.
const MAX_AUTO_TURNS = 100;

/** After an action: check for a winner, then pass the turn while the current player has nothing left to order. */
function settle(ctx: Ctx): void {
  if (checkWin(ctx)) return;
  for (let i = 0; i < MAX_AUTO_TURNS; i++) {
    if (actionableUnits(ctx.state).length > 0) return;
    startNextTurn(ctx);
    if (checkWin(ctx)) return;
  }
}

function startNextTurn(ctx: Ctx): void {
  const { turn } = ctx.state;
  const next: TeamId = turn.currentPlayer === "A" ? "B" : "A";
  const round = next === "A" ? turn.round + 1 : turn.round;
  ctx.state.turn = { currentPlayer: next, round, usedUnitIds: [] };
  ctx.events.push({ type: "turnStarted", team: next, round });
  runPanicPhase(ctx);
}
