import { checkWinConditions, createUnit, type GameState, type PanicState, type TeamId } from "../engine";
import { BOARD_SIZE } from "../game/scenario";

export const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

/** Shapes returned by the current FastAPI prototype (server/main.py). */
export type ServerUnit = {
  id: string;
  team: TeamId;
  x: number;
  y: number;
  hp: number;
  morale: number;
  ammo: number;
  panicState: PanicState;
  type: string;
  name: string;
};

export type ServerMatch = {
  id: string;
  joinCode: string;
  units: ServerUnit[];
  turnState: {
    currentPlayer: TeamId;
    currentUnitId: string | null;
    usedUnitIds: string[];
    roundNumber: number;
  };
  version: number;
};

export type MoveEnvelope = {
  action: { type: "MOVE"; actorId: string; toX: number; toY: number };
  playerId: string;
  expectedVersion: number;
  clientActionId: string;
};

/**
 * The prototype server only stores a subset of unit fields, so fill the rest
 * from the unit catalog. Goes away once the server runs the engine itself.
 */
export function fromServerMatch(m: ServerMatch): GameState {
  const state: GameState = {
    boardSize: BOARD_SIZE,
    units: m.units.map((u) => ({
      ...createUnit({ id: u.id, defId: "line_infantry", team: u.team, name: u.name, x: u.x, y: u.y }),
      hp: u.hp,
      morale: u.morale,
      ammo: u.ammo,
      panicState: u.panicState,
    })),
    turn: {
      currentPlayer: m.turnState.currentPlayer,
      round: m.turnState.roundNumber,
      usedUnitIds: m.turnState.usedUnitIds,
    },
    result: null,
    rngState: 0,
  };
  state.result = checkWinConditions(state);
  return state;
}

export function getPlayerId(): string {
  let id = localStorage.getItem("playerId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("playerId", id);
  }
  return id;
}

export async function createMatch(): Promise<{ matchId: string; joinCode: string }> {
  const res = await fetch(`${API_BASE}/matches`, { method: "POST" });
  if (!res.ok) throw new Error("create failed");
  return res.json();
}

export async function joinMatch(joinCode: string): Promise<{ matchId: string; playerId: string; team: TeamId }> {
  const res = await fetch(`${API_BASE}/matches/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ joinCode }),
  });
  if (!res.ok) throw new Error("join failed");
  return res.json();
}

export async function getMatch(matchId: string): Promise<{ match: ServerMatch }> {
  const res = await fetch(`${API_BASE}/matches/${matchId}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body?.detail || "get match failed");
  return { match: body.match };
}

export async function postAction(matchId: string, envelope: MoveEnvelope): Promise<{ match: ServerMatch }> {
  const res = await fetch(`${API_BASE}/matches/${matchId}/actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(envelope),
  });
  const body = await res.json();
  if (!res.ok) throw body;
  return body;
}
