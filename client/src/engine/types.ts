// Core engine types. Nothing in src/engine may import React, the DOM, timers
// or Math.random: the engine must run unchanged on a server and replay
// deterministically from (initial state, seed, commands).

export type Pos = { x: number; y: number };

export type TeamId = "A" | "B";

/** Logical facing on the square grid. N = y-1, E = x+1, S = y+1, W = x-1. */
export type Facing = "N" | "E" | "S" | "W";

export type Terrain = "ground" | "water" | "rock";

export type Tile = { height: number; terrain: Terrain };

export type Board = {
  width: number;
  height: number;
  /** Row-major: tiles[y * width + x]. */
  tiles: Tile[];
  /** Rows nearest each edge that a player may deploy into. A deploys at the top (low y). */
  deployDepth: number;
};

export type Unit = {
  id: string;
  /** Key into UNIT_DEFS. */
  defId: string;
  team: TeamId;
  x: number;
  y: number;
  hp: number;
  facing: Facing;
  /** Own turns this unit must still sit out. Ready when 0. */
  recovery: number;
};

/** The unit currently being activated this turn, if any. */
export type Activation = {
  unitId: string;
  moved: boolean;
  acted: boolean;
};

export type GameResult = {
  winner: TeamId | null; // null = draw
  reason: "eliminated" | "turn_limit";
};

export type GameState = {
  board: Board;
  units: Unit[];
  /** Player whose turn it is. */
  current: TeamId;
  /** 1-based count of player turns (A's first turn = 1, B's first = 2, ...). */
  turn: number;
  activation: Activation | null;
  result: GameResult | null;
  turnLimit: number;
  /** Seeded RNG state. A server must strip this before sending state to clients. */
  rngState: number;
};

export type Command =
  | { type: "MOVE"; unitId: string; to: Pos }
  | { type: "ACT"; unitId: string; abilityId: string; target: Pos }
  | { type: "END_ACTIVATION"; unitId: string; facing: Facing }
  | { type: "PASS" };

export type AttackDirection = "front" | "side" | "rear";

/**
 * Everything that happened while resolving a command, in order. The UI plays
 * these back and writes the combat log from them; the engine never waits.
 */
export type GameEvent =
  | { type: "activationStarted"; unitId: string }
  | { type: "moved"; unitId: string; path: Pos[] }
  | {
      type: "attacked";
      attackerId: string;
      targetId: string;
      abilityId: string;
      direction: AttackDirection;
      heightDiff: number;
      blockChance: number;
      roll: number;
      blocked: boolean;
      damage: number;
      hp: number;
    }
  | { type: "healed"; unitId: string; targetId: string; amount: number; hp: number }
  | { type: "died"; unitId: string }
  | { type: "activationEnded"; unitId: string; facing: Facing; recovery: number }
  | { type: "passed"; team: TeamId; auto: boolean }
  | { type: "turnStarted"; team: TeamId; turn: number }
  | { type: "gameOver"; result: GameResult };

export type CommandResult =
  | { ok: true; state: GameState; events: GameEvent[] }
  | { ok: false; reason: string };
