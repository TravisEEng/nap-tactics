// Battlefield layouts as data. Each row string has one character per tile:
//   0-4  ground at that height
//   ~    water (impassable)
//   #    rock (impassable)

import type { Board, Tile } from "./types";

export type MapDef = { id: string; name: string; rows: string[]; deployDepth: number };

export const MAPS: MapDef[] = [
  {
    id: "crossroads",
    name: "Crossroads",
    deployDepth: 4,
    rows: [
      "00011111000",
      "00011211000",
      "00000100000",
      "00000000000",
      "01100#00110",
      "12210002210",
      "01100#00110",
      "00000000000",
      "00000100000",
      "00011211000",
      "00011111000",
    ],
  },
  {
    id: "river",
    name: "River Ford",
    deployDepth: 4,
    rows: [
      "11100000111",
      "12100000121",
      "11100100111",
      "00000000000",
      "00000000000",
      "~~~00~00~~~",
      "00000000000",
      "00000000000",
      "11100100111",
      "12100000121",
      "11100000111",
    ],
  },
  {
    id: "flat",
    name: "Open Field",
    deployDepth: 4,
    rows: Array.from({ length: 11 }, () => "00000000000"),
  },
  {
    id: "hill",
    name: "The Hill",
    deployDepth: 4,
    rows: [
      "00000000000",
      "00000000000",
      "00000000000",
      "00011111000",
      "00122222100",
      "00123332100",
      "00122222100",
      "00011111000",
      "00000000000",
      "00000000000",
      "00000000000",
    ],
  },
];

export function boardFromMap(map: MapDef): Board {
  const height = map.rows.length;
  const width = map.rows[0].length;
  const tiles: Tile[] = [];
  for (const row of map.rows) {
    if (row.length !== width) throw new Error(`Map ${map.id}: ragged rows`);
    for (const ch of row) {
      if (ch === "~") tiles.push({ height: 0, terrain: "water" });
      else if (ch === "#") tiles.push({ height: 2, terrain: "rock" });
      else tiles.push({ height: Number(ch), terrain: "ground" });
    }
  }
  return { width, height, tiles, deployDepth: map.deployDepth };
}

export function getMap(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0];
}
