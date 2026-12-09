// Core engine types. Nothing in src/engine may import React, the DOM, timers
// or Math.random: the engine must run unchanged on a server and replay
// deterministically from (state, action).

export type Pos = { x: number; y: number };

export type TeamId = "A" | "B";

export type UnitType = "infantry" | "cavalry" | "artillery";

export type PanicState = "none" | "retreating" | "panic_fire";

/** Actions a unit may take, granted by its UnitDef. */
export type Ability = "move" | "shoot" | "bayonet";

export type Unit = {
  id: string;
  /** Key into the unit catalog (UNIT_DEFS). */
  defId: string;
  team: TeamId;
  name: string;
  type: UnitType;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  mp: number;
  ammo: number;
  morale: number;
  meleeProwess: number;
  panicState: PanicState;
};

export type TurnState = {
  currentPlayer: TeamId;
  round: number;
  /** Units of the current player that have acted this turn. */
  usedUnitIds: string[];
};

export type GameResult = {
  winner: TeamId | null; // null = draw
  condition: string;
};

export type GameState = {
  boardSize: number;
  units: Unit[];
  turn: TurnState;
  result: GameResult | null;
  /** Seeded RNG state. A future server must strip this before sending state to clients. */
  rngState: number;
};

export type Action =
  | { type: "MOVE"; unitId: string; to: Pos }
  | { type: "SHOOT"; unitId: string; targetId: string }
  | { type: "BAYONET"; unitId: string; targetId: string }
  | { type: "HOLD"; unitId: string };

/**
 * Everything that happened while resolving an action, in order. The UI plays
 * these back as animations and log lines; the engine never waits on them.
 */
export type GameEvent =
  | { type: "moved"; unitId: string; from: Pos; to: Pos; steps: number }
  | { type: "held"; unitId: string }
  | {
      type: "fired";
      attackerId: string;
      targetId: string;
      distance: number;
      accuracy: number;
      roll: number;
      hit: boolean;
      /** True when the shot came from a panicking unit. */
      panicked: boolean;
    }
  | { type: "damaged"; unitId: string; amount: number; hp: number }
  | {
      type: "moraleChanged";
      unitId: string;
      delta: number;
      morale: number;
      cause: "shot_hit" | "shot_miss" | "melee_loss" | "rally_failed";
    }
  | { type: "panicked"; unitId: string; panicState: Exclude<PanicState, "none"> }
  | { type: "charged"; unitId: string; from: Pos; to: Pos }
  | { type: "meleeStarted"; attackerId: string; defenderId: string }
  | { type: "meleeResolved"; winnerId: string; loserId: string; damage: number }
  | { type: "fellBack"; unitId: string; from: Pos; to: Pos }
  | { type: "panicPhase"; team: TeamId }
  | { type: "rallyCheck"; unitId: string; chance: number; roll: number; passed: boolean }
  | { type: "rallied"; unitId: string; morale: number }
  | { type: "panicRetreated"; unitId: string; from: Pos; to: Pos }
  | { type: "cowered"; unitId: string }
  | { type: "routed"; unitId: string }
  | { type: "died"; unitId: string }
  | { type: "turnStarted"; team: TeamId; round: number }
  | { type: "gameOver"; result: GameResult };

export type ActionResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: string };
