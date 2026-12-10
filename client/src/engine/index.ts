// Public surface of the rules engine. UI code imports from here only.
export * from "./types";
export { createBattle, applyCommand, validateCommand, DEFAULT_TURN_LIMIT, type BattleSetup, type Placement } from "./engine";
export { chooseAiPlan, planKey } from "./ai";
export { UNIT_DEFS, UNIT_ORDER, getDef, getAbility, type UnitDef, type AbilityDef } from "./unitDefs";
export * from "./rules";
export * from "./grid";
export * from "./squad";
export * from "./maps";
export * from "./sim";
