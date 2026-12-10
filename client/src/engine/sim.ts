// AI-vs-AI match runner for balance work. Pure and deterministic, like the engine.

import { chooseAiPlan } from "./ai";
import { applyCommand, createBattle } from "./engine";
import { boardFromMap, type MapDef } from "./maps";
import { autoDeploy, type Squad } from "./squad";
import type { GameState, TeamId } from "./types";

/** `turns` counts every player turn, auto-passes included; `decisions` only the turns a player actually played. */
export type SimResult = { winner: TeamId | null; turns: number; decisions: number; survivors: number };

export function simulateMatch(map: MapDef, a: Squad, b: Squad, seed: number, turnLimit = 300): SimResult {
  const board = boardFromMap(map);
  let s: GameState = createBattle({
    board,
    armies: { A: autoDeploy(board, "A", a), B: autoDeploy(board, "B", b) },
    seed,
    turnLimit,
  });
  let decisions = 0;
  while (!s.result) {
    decisions++;
    for (const cmd of chooseAiPlan(s)) {
      if (s.result) break;
      const r = applyCommand(s, cmd);
      if (!r.ok) throw new Error(`AI made an illegal ${cmd.type}: ${r.reason}`);
      s = r.state;
    }
  }
  return { winner: s.result.winner, turns: s.turn, decisions, survivors: s.units.length };
}
