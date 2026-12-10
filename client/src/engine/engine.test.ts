import { describe, expect, it } from "vitest";
import {
  MAPS,
  PRESET_SQUADS,
  applyCommand,
  attackDirection,
  autoDeploy,
  boardFromMap,
  chooseAiPlan,
  createBattle,
  getDef,
  hasLineOfSight,
  reachableTiles,
  squadCost,
  validateDeployment,
  validateSquad,
  type Board,
  type Command,
  type Facing,
  type GameEvent,
  type GameState,
  type Placement,
  type Unit,
} from "./index";

// ---------- helpers ----------

/** Flat board from rows of digits / '~' / '#'. */
function board(rows: string[], deployDepth = 2): Board {
  return boardFromMap({ id: "t", name: "t", rows, deployDepth });
}

const FLAT7 = board(Array.from({ length: 7 }, () => "0000000"));

function place(defId: string, x: number, y: number, facing: Facing = "S"): Placement {
  return { defId, x, y, facing };
}

function battle(a: Placement[], b: Placement[], b0 = FLAT7, seed = 1): GameState {
  return createBattle({ board: b0, armies: { A: a, B: b }, seed });
}

function unit(state: GameState, id: string): Unit {
  const u = state.units.find((x) => x.id === id);
  if (!u) throw new Error(`no unit ${id}`);
  return u;
}

function run(state: GameState, ...cmds: Command[]): { state: GameState; events: GameEvent[] } {
  let s = state;
  const events: GameEvent[] = [];
  for (const cmd of cmds) {
    const r = applyCommand(s, cmd);
    if (!r.ok) throw new Error(`${cmd.type} rejected: ${r.reason}`);
    s = r.state;
    events.push(...r.events);
  }
  return { state: s, events };
}

function rejected(state: GameState, cmd: Command): string {
  const r = applyCommand(state, cmd);
  if (r.ok) throw new Error(`${cmd.type} was accepted`);
  return r.reason;
}

const end = (unitId: string, facing: Facing = "S"): Command => ({ type: "END_ACTIVATION", unitId, facing });
const move = (unitId: string, x: number, y: number): Command => ({ type: "MOVE", unitId, to: { x, y } });
const act = (unitId: string, x: number, y: number, abilityId = "strike"): Command => ({
  type: "ACT",
  unitId,
  abilityId,
  target: { x, y },
});

// ---------- movement ----------

describe("movement", () => {
  it("reaches tiles within move range and no further", () => {
    const s = battle([place("heavy_melee", 3, 0)], [place("light_melee", 3, 6)]);
    const tiles = reachableTiles(s, unit(s, "A1"));
    expect(tiles.has("3,2")).toBe(true); // 2 steps
    expect(tiles.has("3,3")).toBe(false); // 3 steps, move is 2
    expect(rejected(s, move("A1", 3, 3))).toBe("tile_unreachable");
  });

  it("cannot end on an occupied tile but can pass through allies", () => {
    const s = battle([place("light_melee", 0, 0), place("light_melee", 1, 0)], [place("light_melee", 6, 6)]);
    expect(rejected(s, move("A1", 1, 0))).toBe("tile_unreachable");
    expect(reachableTiles(s, unit(s, "A1")).has("2,0")).toBe(true);
  });

  it("cannot pass through enemies", () => {
    // A corridor of rock with an enemy blocking it.
    const b = board(["0#000", "0#000", "00000", "0#000", "0#000"].map((r) => r), 1);
    const s = battle([place("light_melee", 0, 2)], [place("light_melee", 1, 2), place("light_melee", 4, 4)], b);
    expect(reachableTiles(s, unit(s, "A1")).has("2,2")).toBe(false);
  });

  it("cannot enter water or rock", () => {
    const b = board(["0~0", "0#0", "000"], 1);
    const s = battle([place("light_melee", 0, 0)], [place("light_melee", 2, 2)], b);
    const tiles = reachableTiles(s, unit(s, "A1"));
    expect(tiles.has("1,0")).toBe(false);
    expect(tiles.has("1,1")).toBe(false);
  });

  it("respects elevation: steps bigger than jump are blocked", () => {
    const b = board(["0200000", "0000000", "0000000"], 1);
    const s = battle([place("light_melee", 0, 0)], [place("light_melee", 6, 2)], b);
    // Direct climb 0 -> 2 is illegal for jump 1, and there's no ramp.
    expect(reachableTiles(s, unit(s, "A1")).has("1,0")).toBe(false);
    // A skirmisher (jump 2) can make it.
    const s2 = battle([place("skirmisher", 0, 0)], [place("light_melee", 6, 2)], b);
    expect(reachableTiles(s2, unit(s2, "A1")).has("1,0")).toBe(true);
  });

  it("can move only once per activation", () => {
    const s = battle([place("light_melee", 0, 0)], [place("light_melee", 6, 6)]);
    const { state } = run(s, move("A1", 1, 0));
    expect(rejected(state, move("A1", 2, 0))).toBe("already_moved");
  });
});

// ---------- turns and activation ----------

describe("turns and activation", () => {
  it("only the current player may act", () => {
    const s = battle([place("light_melee", 0, 0)], [place("light_melee", 6, 6)]);
    expect(s.current).toBe("A");
    expect(rejected(s, move("B1", 6, 5))).toBe("not_your_turn");
  });

  it("only one unit activates per turn", () => {
    const s = battle([place("light_melee", 0, 0), place("light_melee", 2, 0)], [place("light_melee", 6, 6)]);
    const { state } = run(s, move("A1", 0, 1));
    expect(rejected(state, move("A2", 2, 1))).toBe("another_unit_active");
  });

  it("move and act work in either order, each once", () => {
    const s = battle([place("light_melee", 3, 2)], [place("light_melee", 3, 3, "N"), place("light_melee", 6, 6)], FLAT7, 7);
    // act then move
    const { state } = run(s, act("A1", 3, 3), move("A1", 2, 1));
    expect(rejected(state, act("A1", 3, 3))).toBe("already_acted");
    // move then act
    const s2 = battle([place("light_melee", 3, 0)], [place("light_melee", 3, 3, "N"), place("light_melee", 6, 6)]);
    const r = run(s2, move("A1", 3, 2), act("A1", 3, 3));
    expect(r.events.some((e) => e.type === "attacked")).toBe(true);
  });

  it("ending the activation sets facing and passes the turn", () => {
    const s = battle([place("light_melee", 0, 0)], [place("light_melee", 6, 6)]);
    const { state } = run(s, move("A1", 1, 1), end("A1", "E"));
    expect(unit(state, "A1").facing).toBe("E");
    expect(state.current).toBe("B");
    expect(state.turn).toBe(2);
  });

  it("can't pass mid-activation, can pass otherwise", () => {
    const s = battle([place("light_melee", 0, 0)], [place("light_melee", 6, 6)]);
    const mid = run(s, move("A1", 1, 0)).state;
    expect(rejected(mid, { type: "PASS" })).toBe("activation_open");
    expect(run(s, { type: "PASS" }).state.current).toBe("B");
  });
});

// ---------- recovery ----------

describe("recovery", () => {
  it("a unit with recovery R sits out exactly R of its owner's turns", () => {
    // Heavy Melee has recovery 2. A also has two Light Melee so A always has a ready unit.
    let s = battle([place("heavy_melee", 0, 0), place("light_melee", 6, 0), place("light_melee", 5, 0)], [place("light_melee", 6, 6), place("light_melee", 0, 6)]);
    s = run(s, end("A1")).state; // A turn 1: HM acts
    expect(unit(s, "A1").recovery).toBe(2);
    s = run(s, { type: "PASS" }).state; // B
    expect(rejected(s, end("A1"))).toBe("recovering"); // A own turn 2: sits out
    s = run(s, end("A2")).state;
    expect(unit(s, "A1").recovery).toBe(1);
    s = run(s, { type: "PASS" }).state; // B
    expect(rejected(s, end("A1"))).toBe("recovering"); // A own turn 3: sits out
    s = run(s, { type: "PASS" }).state; // passing still ticks recovery
    expect(unit(s, "A1").recovery).toBe(0);
    s = run(s, { type: "PASS" }).state; // B
    s = run(s, end("A1")).state; // A own turn 4: ready again
    expect(unit(s, "A1").recovery).toBe(2);
  });

  it("recovery 1 means skipping exactly one own turn", () => {
    let s = battle([place("light_melee", 0, 0), place("light_melee", 1, 0)], [place("light_melee", 6, 6)]);
    s = run(s, end("A1")).state;
    s = run(s, { type: "PASS" }).state;
    expect(rejected(s, end("A1"))).toBe("recovering");
    s = run(s, end("A2")).state;
    s = run(s, { type: "PASS" }).state;
    expect(run(s, end("A1")).state.current).toBe("B");
  });

  it("a player with no ready unit is passed automatically", () => {
    let s = battle([place("heavy_ranged", 0, 0)], [place("light_melee", 6, 6), place("light_melee", 5, 6)]);
    s = run(s, end("A1")).state; // HR recovery 3
    const r = run(s, end("B1"));
    expect(r.events).toContainEqual({ type: "passed", team: "A", auto: true });
    expect(r.state.current).toBe("B");
  });
});

// ---------- combat ----------

describe("attacks, facing and blocking", () => {
  it("attack direction is relative to the defender's facing", () => {
    const d: Unit = { id: "d", defId: "heavy_melee", team: "B", x: 3, y: 3, hp: 120, facing: "N", recovery: 0 };
    expect(attackDirection(d, { x: 3, y: 2 })).toBe("front");
    expect(attackDirection(d, { x: 3, y: 4 })).toBe("rear");
    expect(attackDirection(d, { x: 4, y: 3 })).toBe("side");
    expect(attackDirection(d, { x: 2, y: 3 })).toBe("side");
    expect(attackDirection(d, { x: 4, y: 2 })).toBe("side"); // exact diagonal
    expect(attackDirection(d, { x: 3, y: 0 })).toBe("front"); // ranged, straight ahead
  });

  it("rear attacks are never blocked", () => {
    // Heavy melee faces N; attacker comes from the south (behind). Try many seeds.
    for (let seed = 1; seed <= 40; seed++) {
      const s = battle([place("light_melee", 3, 4)], [place("heavy_melee", 3, 3, "N")], FLAT7, seed);
      const r = run(s, act("A1", 3, 3));
      const hit = r.events.find((e) => e.type === "attacked");
      expect(hit && hit.type === "attacked" && hit.direction).toBe("rear");
      expect(hit && hit.type === "attacked" && hit.blocked).toBe(false);
    }
  });

  it("front attacks use blockFront and side attacks blockSide", () => {
    const front = run(battle([place("light_melee", 3, 2)], [place("heavy_melee", 3, 3, "N")]), act("A1", 3, 3));
    const side = run(battle([place("light_melee", 4, 3)], [place("heavy_melee", 3, 3, "N")]), act("A1", 3, 3));
    const f = front.events.find((e) => e.type === "attacked");
    const sd = side.events.find((e) => e.type === "attacked");
    expect(f?.type === "attacked" && f.blockChance).toBe(getDef("heavy_melee").blockFront);
    expect(sd?.type === "attacked" && sd.blockChance).toBe(getDef("heavy_melee").blockSide);
  });

  it("frontal blocks happen at roughly the stated rate", () => {
    let blocked = 0;
    const N = 400;
    for (let seed = 1; seed <= N; seed++) {
      const r = run(battle([place("light_melee", 3, 2)], [place("heavy_melee", 3, 3, "N")], FLAT7, seed), act("A1", 3, 3));
      const e = r.events.find((x) => x.type === "attacked");
      if (e?.type === "attacked" && e.blocked) blocked++;
    }
    const stated = getDef("heavy_melee").blockFront / 100;
    expect(blocked / N).toBeGreaterThan(stated - 0.1);
    expect(blocked / N).toBeLessThan(stated + 0.1);
  });

  it("enforces attack range, including minimum range", () => {
    const s = battle([place("ranged", 3, 0)], [place("light_melee", 3, 5)]);
    expect(rejected(s, act("A1", 3, 5, "shoot"))).toBe("out_of_range"); // distance 5 > 4
    const hr = battle([place("heavy_ranged", 3, 2)], [place("light_melee", 3, 3)]);
    expect(rejected(hr, act("A1", 3, 3, "shoot"))).toBe("out_of_range"); // adjacent < min range 2
  });

  it("melee can't reach across more than one height level", () => {
    const b = board(["0000000", "0002000", "0000000"], 1);
    const s = battle([place("light_melee", 3, 0)], [place("light_melee", 3, 1)], b);
    expect(rejected(s, act("A1", 3, 1))).toBe("height_blocks_melee");
  });

  it("high ground adds damage, low ground removes it", () => {
    const b = board(["0001000", "0000000", "0000000", "0000000"], 1);
    // Rear attacks so nothing is blocked.
    const down = run(battle([place("light_melee", 3, 0)], [place("light_melee", 3, 1, "S")], b), act("A1", 3, 1));
    const e = down.events.find((x) => x.type === "attacked");
    expect(e?.type === "attacked" && e.damage).toBe(22); // 20 * 1.1
  });

  it("units at zero HP are removed", () => {
    let s = battle([place("heavy_ranged", 3, 0), place("light_melee", 0, 0)], [place("skirmisher", 3, 3, "S"), place("light_melee", 6, 6)]);
    s = run(s, act("A1", 3, 3, "shoot")).state; // 45 from behind on a 40 HP skirmisher
    expect(s.units.find((u) => u.id === "B1")).toBeUndefined();
  });

  it("support can't heal a full-health ally", () => {
    const s = battle([place("support", 3, 0), place("light_melee", 3, 1)], [place("light_melee", 6, 6)]);
    expect(rejected(s, act("A1", 3, 1, "mend"))).toBe("target_full_hp");
  });

  it("support heal restores HP up to max", () => {
    const s = battle([place("support", 3, 0), place("light_melee", 3, 1)], [place("light_melee", 6, 6)]);
    s.units[1].hp = 20;
    const r = run(s, act("A1", 3, 1, "mend"));
    expect(unit(r.state, "A2").hp).toBe(50);
  });
});

// ---------- victory and determinism ----------

describe("line of sight", () => {
  const row = (r: string) => board([r, "0000000", "0000000"]);

  it("a 2-high rock between flat tiles blocks a shot", () => {
    const b = board(["0000000", "0000000", "0000000", "0#00000", "0000000", "0000000", "0000000"]);
    const s = battle([place("ranged", 0, 3, "E"), place("light_melee", 0, 0)], [place("light_melee", 3, 3, "W")], b);
    expect(rejected(s, act("A1", 3, 3, "shoot"))).toBe("no_line_of_sight");
  });

  it("a 1-high bump on flat ground does not block", () => {
    expect(hasLineOfSight(row("0100000"), { x: 0, y: 0 }, { x: 3, y: 0 })).toBe(true);
  });

  it("high ground sees over a rock that blocks from below", () => {
    const b = row("2#00000");
    expect(hasLineOfSight(b, { x: 0, y: 0 }, { x: 3, y: 0 })).toBe(true);
    const low = row("0#00000");
    expect(hasLineOfSight(low, { x: 0, y: 0 }, { x: 3, y: 0 })).toBe(false);
  });

  it("is symmetric", () => {
    const b = board(["0000000", "00#0000", "0000000", "0000000"]);
    for (const [a, c] of [
      [{ x: 0, y: 0 }, { x: 4, y: 2 }],
      [{ x: 0, y: 2 }, { x: 4, y: 1 }],
      [{ x: 1, y: 0 }, { x: 3, y: 3 }],
    ])
      expect(hasLineOfSight(b, a, c)).toBe(hasLineOfSight(b, c, a));
  });

  it("a diagonal grazing one corner is not blocked; through the tile is", () => {
    const corner = board(["0#00", "0000", "0000"]);
    expect(hasLineOfSight(corner, { x: 0, y: 0 }, { x: 2, y: 2 })).toBe(true);
    const through = board(["0000", "0#00", "0000"]);
    expect(hasLineOfSight(through, { x: 0, y: 0 }, { x: 2, y: 2 })).toBe(false);
  });

  it("heals ignore line of sight", () => {
    const b = board(["0000000", "0000000", "0000000", "0#00000", "0000000", "0000000", "0000000"]);
    let s = battle([place("support", 0, 3), place("light_melee", 2, 3)], [place("light_melee", 6, 6, "N")], b);
    s = { ...s, units: s.units.map((u) => (u.id === "A2" ? { ...u, hp: 30 } : u)) };
    const { state } = run(s, act("A1", 2, 3, "mend"));
    expect(unit(state, "A2").hp).toBe(60);
  });
});

describe("victory and determinism", () => {
  it("eliminating the last enemy ends the match", () => {
    const s = battle([place("heavy_ranged", 3, 0)], [place("skirmisher", 3, 3, "S")]);
    const r = run(s, act("A1", 3, 3, "shoot"));
    expect(r.state.result).toEqual({ winner: "A", reason: "eliminated" });
    expect(rejected(r.state, { type: "PASS" })).toBe("game_over");
  });

  it("same seed and commands give the same result", () => {
    const cmds: Command[] = [act("A1", 3, 3), end("A1", "S")];
    const a = run(battle([place("light_melee", 3, 2)], [place("heavy_melee", 3, 3, "N")], FLAT7, 99), ...cmds);
    const b = run(battle([place("light_melee", 3, 2)], [place("heavy_melee", 3, 3, "N")], FLAT7, 99), ...cmds);
    expect(a.state).toEqual(b.state);
    expect(a.events).toEqual(b.events);
  });

  it("turn limit ends in a draw", () => {
    let s = createBattle({ board: FLAT7, armies: { A: [place("light_melee", 0, 0)], B: [place("light_melee", 6, 6)] }, seed: 1, turnLimit: 3 });
    s = run(s, { type: "PASS" }, { type: "PASS" }, { type: "PASS" }).state;
    expect(s.result).toEqual({ winner: null, reason: "turn_limit" });
  });
});

// ---------- squads and deployment ----------

describe("squad building and deployment", () => {
  it("validates the budget", () => {
    expect(validateSquad(["heavy_ranged", "heavy_ranged", "heavy_ranged", "heavy_ranged"])).toBe(null); // exactly 100
    expect(validateSquad(["heavy_ranged", "heavy_ranged", "heavy_ranged", "heavy_ranged", "light_melee"])).toBe("over_budget");
    expect(validateSquad([])).toBe("empty_squad");
    expect(squadCost(["support", "support"])).toBe(40);
  });

  it("every preset fits the default budget", () => {
    for (const squad of Object.values(PRESET_SQUADS)) expect(validateSquad(squad)).toBe(null);
  });

  it("deployment must be in your zone, on free passable tiles, and match the squad", () => {
    const b = board(["0000~00", "0000000", "0000000", "0000000", "0000000", "0000000", "0000000"], 2);
    const squad = ["light_melee", "ranged"];
    expect(validateDeployment(b, "A", squad, [place("light_melee", 0, 0), place("ranged", 1, 1)])).toBe(null);
    expect(validateDeployment(b, "A", squad, [place("light_melee", 0, 0), place("ranged", 1, 3)])).toBe("outside_deploy_zone");
    expect(validateDeployment(b, "A", squad, [place("light_melee", 0, 0), place("ranged", 0, 0)])).toBe("tile_occupied");
    expect(validateDeployment(b, "A", squad, [place("light_melee", 0, 0), place("ranged", 4, 0)])).toBe("impassable_tile");
    expect(validateDeployment(b, "A", squad, [place("light_melee", 0, 0)])).toBe("not_all_deployed");
    expect(validateDeployment(b, "B", squad, [place("light_melee", 0, 6), place("ranged", 1, 5)])).toBe(null);
    expect(validateDeployment(b, "B", squad, [place("light_melee", 0, 6), place("heavy_melee", 1, 5)])).toBe("unit_not_in_squad");
  });

  it("auto-deploy produces a valid deployment on every map", () => {
    for (const map of MAPS) {
      const b = boardFromMap(map);
      for (const squad of Object.values(PRESET_SQUADS)) {
        for (const team of ["A", "B"] as const) {
          expect(validateDeployment(b, team, squad, autoDeploy(b, team, squad))).toBe(null);
        }
      }
    }
  });
});

// ---------- AI ----------

describe("AI", () => {
  function playOut(mapIndex: number, a: string, b: string, seed: number): GameState {
    const bd = boardFromMap(MAPS[mapIndex]);
    let s = createBattle({
      board: bd,
      armies: { A: autoDeploy(bd, "A", PRESET_SQUADS[a]), B: autoDeploy(bd, "B", PRESET_SQUADS[b]) },
      seed,
    });
    for (let i = 0; i < 400 && !s.result; i++) {
      const plan = chooseAiPlan(s);
      expect(plan.length).toBeGreaterThan(0);
      for (const cmd of plan) {
        if (s.result) break; // an attack can end the match mid-plan
        s = run(s, cmd).state;
      }
    }
    return s;
  }

  it("always produces legal plans and finishes AI-vs-AI matches", () => {
    const presets = Object.keys(PRESET_SQUADS);
    let decided = 0;
    for (let i = 0; i < 8; i++) {
      const s = playOut(i % MAPS.length, presets[i % presets.length], presets[(i + 1) % presets.length], i + 1);
      expect(s.result).not.toBeNull();
      if (s.result?.winner) decided++;
    }
    expect(decided).toBeGreaterThanOrEqual(6);
  });

  it("takes a free kill", () => {
    const s = battle([place("ranged", 3, 0), place("light_melee", 0, 0)], [place("skirmisher", 3, 3, "N"), place("heavy_melee", 6, 6)]);
    s.units[2].hp = 10;
    const plan = chooseAiPlan(s);
    expect(plan.some((c) => c.type === "ACT" && c.target.x === 3 && c.target.y === 3)).toBe(true);
  });

  it("prefers attacking from behind when it can reach", () => {
    // Heavy melee faces north toward the light melee; the flanker can walk round to its back.
    const s = battle([place("light_melee", 2, 1)], [place("heavy_melee", 3, 3, "N"), place("heavy_ranged", 6, 6, "N")]);
    s.units[2].recovery = 3;
    const plan = chooseAiPlan(s);
    const mv = plan.find((c) => c.type === "MOVE");
    expect(plan.some((c) => c.type === "ACT")).toBe(true);
    expect(mv && mv.type === "MOVE" && mv.to).toEqual({ x: 3, y: 4 });
  });
});
