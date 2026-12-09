import type { Ability, TeamId, Unit, UnitType } from "./types";

// Unit catalog. Each unit in a match is an instance of one of these defs.
// This is the hook for the card/collection layer later: an account owns defs
// (plus levels/upgrades) and a squad is a list of defIds.

export type UnitStats = {
  maxHp: number;
  mp: number;
  ammo: number;
  morale: number;
  meleeProwess: number;
  shootRange: number;
  chargeRange: number;
};

export type UnitDef = {
  defId: string;
  type: UnitType;
  abilities: Ability[];
  stats: UnitStats;
};

export const UNIT_DEFS: Record<string, UnitDef> = {
  line_infantry: {
    defId: "line_infantry",
    type: "infantry",
    abilities: ["move", "shoot", "bayonet"],
    stats: {
      maxHp: 100,
      mp: 3,
      ammo: 6,
      morale: 100,
      meleeProwess: 50,
      shootRange: 7,
      chargeRange: 2,
    },
  },
};

export function getDef(defId: string): UnitDef {
  const def = UNIT_DEFS[defId];
  if (!def) throw new Error(`Unknown unit def: ${defId}`);
  return def;
}

export type UnitSpawn = {
  id: string;
  defId: string;
  team: TeamId;
  name: string;
  x: number;
  y: number;
};

export function createUnit(spawn: UnitSpawn): Unit {
  const { type, stats } = getDef(spawn.defId);
  return {
    ...spawn,
    type,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    mp: stats.mp,
    ammo: stats.ammo,
    morale: stats.morale,
    meleeProwess: stats.meleeProwess,
    panicState: "none",
  };
}
