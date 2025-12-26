export type UnitId = string;

export type Unit = {
  id: string;
  team: "A" | "B";
  x: number;
  y: number;
  mp: number;
  spriteUrl: string;
};

export const TEST_UNITS: Unit[] = [
  {
    id: "A1",
    team: "A",
    x: 2,
    y: 2,
    mp: 3,
    spriteUrl: "/sprites/units/infantry_idle.png",
  },
  {
    id: "B1",
    team: "B",
    x: 6,
    y: 6,
    mp: 3,
    spriteUrl: "/sprites/units/infantry_idle.png",
  },
];
