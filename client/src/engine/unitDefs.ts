// Unit and ability catalog. Pure data: rendering, rules and AI all read from
// here, so balancing means editing numbers in this file only.

export type AbilityEffect = "damage" | "heal";

export type AbilityDef = {
  id: string;
  name: string;
  effect: AbilityEffect;
  /** Damage dealt or HP restored. */
  power: number;
  minRange: number;
  range: number;
};

export type UnitDef = {
  id: string;
  name: string;
  /** Short label drawn on the placeholder token. */
  short: string;
  role: string;
  maxHp: number;
  move: number;
  /** Largest height difference the unit can step up or down. */
  jump: number;
  /** Own turns sat out after activating. */
  recovery: number;
  cost: number;
  /** Block chance (0-100) against attacks from the front and from the side. Rear is always 0. */
  blockFront: number;
  blockSide: number;
  abilities: AbilityDef[];
};

const strike = (power: number): AbilityDef => ({
  id: "strike",
  name: "Strike",
  effect: "damage",
  power,
  minRange: 1,
  range: 1,
});

const shoot = (power: number, range: number, minRange = 1): AbilityDef => ({
  id: "shoot",
  name: "Shoot",
  effect: "damage",
  power,
  minRange,
  range,
});

export const UNIT_DEFS: Record<string, UnitDef> = {
  light_melee: {
    id: "light_melee",
    name: "Light Melee",
    short: "LM",
    role: "Mobile flanker",
    maxHp: 60,
    move: 4,
    jump: 1,
    recovery: 1,
    cost: 10,
    blockFront: 35,
    blockSide: 20,
    abilities: [strike(20)],
  },
  heavy_melee: {
    id: "heavy_melee",
    name: "Heavy Melee",
    short: "HM",
    role: "Durable frontline, strong block",
    maxHp: 120,
    move: 2,
    jump: 1,
    recovery: 2,
    cost: 20,
    blockFront: 50,
    blockSide: 25,
    abilities: [strike(30)],
  },
  ranged: {
    id: "ranged",
    name: "Ranged",
    short: "R",
    role: "Reliable ranged damage",
    maxHp: 50,
    move: 3,
    jump: 1,
    recovery: 2,
    cost: 15,
    blockFront: 20,
    blockSide: 10,
    abilities: [shoot(25, 4)],
  },
  heavy_ranged: {
    id: "heavy_ranged",
    name: "Heavy Ranged",
    short: "HR",
    role: "Long-range artillery, slow, can't hit adjacent",
    maxHp: 60,
    move: 1,
    jump: 1,
    recovery: 3,
    cost: 25,
    blockFront: 25,
    blockSide: 10,
    abilities: [shoot(45, 6, 2)],
  },
  skirmisher: {
    id: "skirmisher",
    name: "Skirmisher",
    short: "S",
    role: "Fragile, fast harasser, climbs well",
    maxHp: 40,
    move: 5,
    jump: 2,
    recovery: 1,
    cost: 10,
    blockFront: 25,
    blockSide: 10,
    abilities: [shoot(15, 2)],
  },
  support: {
    id: "support",
    name: "Support",
    short: "+",
    role: "Heals allies",
    maxHp: 50,
    move: 3,
    jump: 1,
    recovery: 2,
    cost: 20,
    blockFront: 20,
    blockSide: 10,
    abilities: [
      { id: "mend", name: "Mend", effect: "heal", power: 30, minRange: 0, range: 3 },
      shoot(10, 3),
    ],
  },
};

export const UNIT_ORDER = Object.keys(UNIT_DEFS);

export function getDef(defId: string): UnitDef {
  const def = UNIT_DEFS[defId];
  if (!def) throw new Error(`Unknown unit def: ${defId}`);
  return def;
}

export function getAbility(defId: string, abilityId: string): AbilityDef | undefined {
  return getDef(defId).abilities.find((a) => a.id === abilityId);
}
