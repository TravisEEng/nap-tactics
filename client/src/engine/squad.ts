// Squad building and deployment rules: pure functions, shared by UI and AI.

import { heightAt, isPassable, posKey } from "./grid";
import type { Placement } from "./engine";
import type { Board, Facing, Pos, TeamId } from "./types";
import { UNIT_DEFS, getDef } from "./unitDefs";

export const DEFAULT_BUDGET = 100;

/** A squad is just a list of unit def ids; duplicates allowed, no size limit. */
export type Squad = string[];

export function squadCost(squad: Squad): number {
  return squad.reduce((sum, id) => sum + getDef(id).cost, 0);
}

export function validateSquad(squad: Squad, budget = DEFAULT_BUDGET): string | null {
  if (squad.length === 0) return "empty_squad";
  if (squad.some((id) => !UNIT_DEFS[id])) return "unknown_unit";
  return squadCost(squad) > budget ? "over_budget" : null;
}

/** Ready-made squads for the AI and for quick starts. All cost exactly 100. */
export const PRESET_SQUADS: Record<string, Squad> = {
  Balanced: ["heavy_melee", "light_melee", "light_melee", "ranged", "ranged", "support", "skirmisher"],
  Elite: ["heavy_melee", "heavy_melee", "heavy_ranged", "ranged", "support"],
  Swarm: [
    "light_melee",
    "light_melee",
    "light_melee",
    "light_melee",
    "skirmisher",
    "skirmisher",
    "skirmisher",
    "ranged",
    "ranged",
  ],
  Artillery: ["heavy_ranged", "heavy_ranged", "heavy_melee", "light_melee", "skirmisher", "skirmisher"],
};

/** Rows a team may deploy into: A at the top (low y), B at the bottom. */
export function inDeployZone(board: Board, team: TeamId, p: Pos): boolean {
  return team === "A" ? p.y < board.deployDepth : p.y >= board.height - board.deployDepth;
}

/** The direction a team faces by default: toward the enemy's edge. */
export function defaultFacing(team: TeamId): Facing {
  return team === "A" ? "S" : "N";
}

export function validateDeployment(board: Board, team: TeamId, squad: Squad, placements: Placement[]): string | null {
  if (placements.length !== squad.length) return "not_all_deployed";
  const remaining = [...squad];
  const used = new Set<string>();
  for (const p of placements) {
    const idx = remaining.indexOf(p.defId);
    if (idx < 0) return "unit_not_in_squad";
    remaining.splice(idx, 1);
    if (!isPassable(board, p)) return "impassable_tile";
    if (!inDeployZone(board, team, p)) return "outside_deploy_zone";
    const key = posKey(p);
    if (used.has(key)) return "tile_occupied";
    used.add(key);
  }
  return null;
}

/**
 * A sensible default formation: melee in the front rows, ranged and support
 * behind, preferring higher ground for ranged. Deterministic.
 */
export function autoDeploy(board: Board, team: TeamId, squad: Squad): Placement[] {
  const facing = defaultFacing(team);
  const tiles: Pos[] = [];
  for (let y = 0; y < board.height; y++)
    for (let x = 0; x < board.width; x++) {
      const p = { x, y };
      if (inDeployZone(board, team, p) && isPassable(board, p)) tiles.push(p);
    }
  // "Depth" 0 = the row nearest the enemy.
  const depth = (p: Pos) => (team === "A" ? board.deployDepth - 1 - p.y : p.y - (board.height - board.deployDepth));
  const centre = (board.width - 1) / 2;
  const isFront = (id: string) => getDef(id).abilities.some((a) => a.effect === "damage" && a.range === 1);

  const order = squad
    .map((defId, i) => ({ defId, i }))
    .sort((a, b) => Number(isFront(b.defId)) - Number(isFront(a.defId)) || getDef(b.defId).maxHp - getDef(a.defId).maxHp || a.i - b.i);

  const taken = new Set<string>();
  const out: Placement[] = [];
  for (const { defId } of order) {
    const front = isFront(defId);
    const score = (p: Pos) =>
      (front ? depth(p) * 10 : -Math.min(depth(p), 2) * 10 - heightAt(board, p) * 4) + Math.abs(p.x - centre) * 3;
    const best = tiles.filter((p) => !taken.has(posKey(p))).sort((a, b) => score(a) - score(b) || a.x - b.x || a.y - b.y)[0];
    if (!best) break;
    taken.add(posKey(best));
    out.push({ defId, x: best.x, y: best.y, facing });
  }
  return out;
}
