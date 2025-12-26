// src/game/turns.ts

import { Unit } from "./units";

export type TurnState = {
  activeUnitId: string;
  turnNumber: number;
};
