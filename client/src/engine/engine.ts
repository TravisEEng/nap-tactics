import { equalsPos, posKey } from "./grid";
import { canActivate, forecast, getUnit, reachableTiles, readyUnits, targetError, unitAt } from "./rules";
import { createRng } from "./rng";
import type { Board, Command, CommandResult, Facing, GameEvent, GameState, TeamId, Unit } from "./types";
import { getAbility, getDef } from "./unitDefs";

export type Placement = { defId: string; x: number; y: number; facing: Facing };

export type BattleSetup = {
  board: Board;
  armies: Record<TeamId, Placement[]>;
  seed: number;
  /** Player turns before the match is declared a draw. */
  turnLimit?: number;
};

export const DEFAULT_TURN_LIMIT = 300;

/** Build the opening battle state. Validate placements with validateDeployment first. */
export function createBattle(setup: BattleSetup): GameState {
  const units: Unit[] = [];
  for (const team of ["A", "B"] as const) {
    setup.armies[team].forEach((p, i) => {
      units.push({
        id: `${team}${i + 1}`,
        defId: p.defId,
        team,
        x: p.x,
        y: p.y,
        hp: getDef(p.defId).maxHp,
        facing: p.facing,
        recovery: 0,
      });
    });
  }
  const state: GameState = {
    board: setup.board,
    units,
    current: "A",
    turn: 1,
    activation: null,
    result: null,
    turnLimit: setup.turnLimit ?? DEFAULT_TURN_LIMIT,
    rngState: setup.seed | 0,
  };
  // An empty army loses immediately.
  const events: GameEvent[] = [];
  checkWin(state, events);
  return state;
}

/** Why a command is illegal right now, or null if it's allowed. */
export function validateCommand(state: GameState, cmd: Command): string | null {
  if (state.result) return "game_over";
  if (cmd.type === "PASS") return state.activation ? "activation_open" : null;

  const unit = getUnit(state, cmd.unitId);
  if (!unit) return "unknown_unit";
  if (unit.team !== state.current) return "not_your_turn";
  if (state.activation && state.activation.unitId !== unit.id) return "another_unit_active";
  if (!canActivate(state, unit)) return "recovering";
  const act = state.activation;

  switch (cmd.type) {
    case "MOVE":
      if (act?.moved) return "already_moved";
      return reachableTiles(state, unit).has(posKey(cmd.to)) ? null : "tile_unreachable";
    case "ACT": {
      if (act?.acted) return "already_acted";
      const ability = getAbility(unit.defId, cmd.abilityId);
      if (!ability) return "unknown_ability";
      return targetError(state, unit, ability, unit, cmd.target);
    }
    case "END_ACTIVATION":
      return null;
  }
}

/**
 * The only way game state changes. Returns a new state plus the events that
 * happened, in order. The input state is never mutated.
 */
export function applyCommand(state: GameState, cmd: Command): CommandResult {
  const reason = validateCommand(state, cmd);
  if (reason) return { ok: false, reason };

  const draft = structuredClone(state);
  const events: GameEvent[] = [];

  if (cmd.type === "PASS") {
    events.push({ type: "passed", team: draft.current, auto: false });
    endTurn(draft, events, null);
    return { ok: true, state: draft, events };
  }

  const unit = getUnit(draft, cmd.unitId)!;
  if (!draft.activation) {
    draft.activation = { unitId: unit.id, moved: false, acted: false };
    events.push({ type: "activationStarted", unitId: unit.id });
  }
  const act = draft.activation;

  switch (cmd.type) {
    case "MOVE": {
      const path = reachableTiles(draft, unit).get(posKey(cmd.to))!;
      unit.x = cmd.to.x;
      unit.y = cmd.to.y;
      act.moved = true;
      events.push({ type: "moved", unitId: unit.id, path });
      break;
    }
    case "ACT": {
      resolveAbility(draft, events, unit, cmd.abilityId, cmd.target);
      act.acted = true;
      if (checkWin(draft, events)) {
        draft.activation = null;
        return { ok: true, state: draft, events };
      }
      break;
    }
    case "END_ACTIVATION": {
      unit.facing = cmd.facing;
      events.push({ type: "activationEnded", unitId: unit.id, facing: cmd.facing, recovery: getDef(unit.defId).recovery });
      endTurn(draft, events, unit);
      break;
    }
  }
  return { ok: true, state: draft, events };
}

function resolveAbility(state: GameState, events: GameEvent[], unit: Unit, abilityId: string, target: { x: number; y: number }) {
  const ability = getAbility(unit.defId, abilityId)!;
  const victim = equalsPos(unit, target) ? unit : unitAt(state, target)!;
  const f = forecast(state, unit, ability, unit, target);

  if (f.effect === "heal") {
    victim.hp += f.amount;
    events.push({ type: "healed", unitId: unit.id, targetId: victim.id, amount: f.amount, hp: victim.hp });
    return;
  }

  const roll = createRng(state).percent();
  const blocked = roll < f.blockChance;
  const damage = blocked ? 0 : f.amount;
  victim.hp = Math.max(0, victim.hp - damage);
  events.push({
    type: "attacked",
    attackerId: unit.id,
    targetId: victim.id,
    abilityId,
    direction: f.direction!,
    heightDiff: f.heightDiff,
    blockChance: f.blockChance,
    roll: Math.floor(roll),
    blocked,
    damage,
    hp: victim.hp,
  });
  if (victim.hp <= 0) {
    state.units = state.units.filter((u) => u.id !== victim.id);
    events.push({ type: "died", unitId: victim.id });
  }
}

/** Returns true if the match just ended. */
function checkWin(state: GameState, events: GameEvent[]): boolean {
  if (state.result) return true;
  const aliveA = state.units.some((u) => u.team === "A");
  const aliveB = state.units.some((u) => u.team === "B");
  if (aliveA && aliveB) return false;
  state.result = { winner: aliveA ? "A" : aliveB ? "B" : null, reason: "eliminated" };
  events.push({ type: "gameOver", result: state.result });
  return true;
}

/**
 * Close the current player's turn. Recovery ticks for every other unit of
 * that player, then the activated unit (if any) starts its full recovery.
 * The next player's turn is passed automatically while they have no ready unit.
 */
function endTurn(state: GameState, events: GameEvent[], activated: Unit | null): void {
  for (let guard = 0; guard < 1000; guard++) {
    for (const u of state.units) {
      if (u.team === state.current && u !== activated && u.recovery > 0) u.recovery--;
    }
    if (activated) activated.recovery = getDef(activated.defId).recovery;
    activated = null;
    state.activation = null;

    if (state.turn >= state.turnLimit) {
      state.result = { winner: null, reason: "turn_limit" };
      events.push({ type: "gameOver", result: state.result });
      return;
    }
    state.current = state.current === "A" ? "B" : "A";
    state.turn++;
    events.push({ type: "turnStarted", team: state.current, turn: state.turn });
    if (readyUnits(state).length > 0) return;
    events.push({ type: "passed", team: state.current, auto: true });
  }
}
