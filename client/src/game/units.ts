import { generateUnitName } from "./factions";

export type UnitId = string;

export type PanicState = "none" | "retreating" | "panic_fire";

export type Unit = {
  id: string;
  team: "A" | "B";
  x: number;
  y: number;
  mp: number;
  spriteUrl: string;
  type: "infantry" | "cavalry" | "artillery";
  name: string;
  // Combat stats
  ammo: number;
  morale: number;
  hp: number;
  maxHp: number;
  meleeProwess: number;
  panicState: PanicState;
};

export function getSpriteUrl(team: "A" | "B", type: string): string {
  if (team === "B" && type === "infantry") {
    return "/sprites/units/infantry_red_idle.png";
  }
  return "/sprites/units/infantry_idle.png";
}

export const TEST_UNITS: Unit[] = [
  {
    id: "A1",
    team: "A",
    x: 2,
    y: 2,
    mp: 3,
    spriteUrl: getSpriteUrl("A", "infantry"),
    type: "infantry",
    name: generateUnitName("A", "infantry"),
    ammo: 6,
    morale: 100,
    hp: 100,
    maxHp: 100,
    meleeProwess: 50,
    panicState: "none",
  },
  {
    id: "A2",
    team: "A",
    x: 3,
    y: 2,
    mp: 3,
    spriteUrl: getSpriteUrl("A", "infantry"),
    type: "infantry",
    name: generateUnitName("A", "infantry"),
    ammo: 6,
    morale: 100,
    hp: 100,
    maxHp: 100,
    meleeProwess: 50,
    panicState: "none",
  },
  {
    id: "B1",
    team: "B",
    x: 6,
    y: 6,
    mp: 3,
    spriteUrl: getSpriteUrl("B", "infantry"),
    type: "infantry",
    name: generateUnitName("B", "infantry"),
    ammo: 6,
    morale: 100,
    hp: 100,
    maxHp: 100,
    meleeProwess: 50,
    panicState: "none",
  },
  {
    id: "B2",
    team: "B",
    x: 7,
    y: 6,
    mp: 3,
    spriteUrl: getSpriteUrl("B", "infantry"),
    type: "infantry",
    name: generateUnitName("B", "infantry"),
    ammo: 6,
    morale: 100,
    hp: 100,
    maxHp: 100,
    meleeProwess: 50,
    panicState: "none",
  },
];
