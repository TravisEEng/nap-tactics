import { createGame, type GameState } from "../engine";
import { pickUnitNames } from "./factions";

export const BOARD_SIZE = 10;

/** The local skirmish: two line infantry per side. */
export function createLocalGame(): GameState {
  const [a1, a2] = pickUnitNames("A", "infantry", 2);
  const [b1, b2] = pickUnitNames("B", "infantry", 2);
  return createGame({
    boardSize: BOARD_SIZE,
    seed: Math.floor(Math.random() * 2 ** 31),
    units: [
      { id: "A1", defId: "line_infantry", team: "A", name: a1, x: 2, y: 2 },
      { id: "A2", defId: "line_infantry", team: "A", name: a2, x: 3, y: 2 },
      { id: "B1", defId: "line_infantry", team: "B", name: b1, x: 6, y: 6 },
      { id: "B2", defId: "line_infantry", team: "B", name: b2, x: 7, y: 6 },
    ],
  });
}
