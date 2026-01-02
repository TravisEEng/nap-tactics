import type { Unit } from "./units";

export type WinCondition = {
  id: string;
  name: string;
  check: (units: Unit[]) => { won: boolean; winner: "A" | "B" | null };
};

// Scalable win condition system
const WIN_CONDITIONS: WinCondition[] = [
  {
    id: "elimination",
    name: "Total Elimination",
    check: (units: Unit[]) => {
      const teamAUnits = units.filter((u) => u.team === "A" && u.hp > 0);
      const teamBUnits = units.filter((u) => u.team === "B" && u.hp > 0);

      if (teamAUnits.length === 0 && teamBUnits.length > 0) {
        return { won: true, winner: "B" };
      }
      if (teamBUnits.length === 0 && teamAUnits.length > 0) {
        return { won: true, winner: "A" };
      }
      if (teamAUnits.length === 0 && teamBUnits.length === 0) {
        return { won: true, winner: null }; // Draw
      }

      return { won: false, winner: null };
    },
  },
  // More win conditions can be added here
];

export function checkWinConditions(units: Unit[]): {
  won: boolean;
  winner: "A" | "B" | null;
  condition?: string;
} {
  for (const condition of WIN_CONDITIONS) {
    const result = condition.check(units);
    if (result.won) {
      return {
        won: true,
        winner: result.winner,
        condition: condition.name,
      };
    }
  }
  return { won: false, winner: null };
}

export function addWinCondition(condition: WinCondition): void {
  WIN_CONDITIONS.push(condition);
}

