import type { GameResult, GameState } from "./types";

export type WinCondition = {
  id: string;
  name: string;
  /** Returns the result if this condition ends the game, otherwise null. */
  check: (state: GameState) => Omit<GameResult, "condition"> | null;
};

export const WIN_CONDITIONS: WinCondition[] = [
  {
    id: "elimination",
    name: "Total Elimination",
    check: (state) => {
      const aliveA = state.units.some((u) => u.team === "A" && u.hp > 0);
      const aliveB = state.units.some((u) => u.team === "B" && u.hp > 0);
      if (aliveA && aliveB) return null;
      if (aliveA) return { winner: "A" };
      if (aliveB) return { winner: "B" };
      return { winner: null }; // draw
    },
  },
  // Add more conditions here (objectives, round limit, leader killed, ...).
];

export function checkWinConditions(state: GameState): GameResult | null {
  for (const condition of WIN_CONDITIONS) {
    const result = condition.check(state);
    if (result) return { ...result, condition: condition.name };
  }
  return null;
}
