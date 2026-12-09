// Public surface of the rules engine. UI code imports from here only.
export * from "./types";
export { createGame, applyAction, validateAction, type GameSetup } from "./engine";
export { chooseAiAction } from "./ai";
export { UNIT_DEFS, getDef, createUnit, type UnitDef, type UnitSpawn, type UnitStats } from "./unitDefs";
export { calculateAccuracy, baseAccuracy, moraleAccuracyModifier } from "./combat";
export { WIN_CONDITIONS, checkWinConditions, type WinCondition } from "./winConditions";
export { rallyChance } from "./panic";
export * from "./queries";
export * from "./grid";
