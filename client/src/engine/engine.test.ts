import { describe, expect, it } from "vitest";
import {
  applyAction,
  checkWinConditions,
  chooseAiAction,
  createGame,
  reachableTiles,
  type Action,
  type GameEvent,
  type GameState,
  type TeamId,
  type Unit,
} from "./index";

type Spawn = { id: string; team: TeamId; x: number; y: number };

function game(spawns: Spawn[], seed = 1, boardSize = 10): GameState {
  return createGame({
    boardSize,
    seed,
    units: spawns.map((s) => ({ ...s, defId: "line_infantry", name: s.id })),
  });
}

function unit(state: GameState, id: string): Unit {
  const u = state.units.find((x) => x.id === id);
  if (!u) throw new Error(`no unit ${id}`);
  return u;
}

/** Apply an action that must succeed. */
function apply(state: GameState, action: Action) {
  const r = applyAction(state, action);
  if (!r.ok) throw new Error(`action rejected: ${r.reason}`);
  return r;
}

function types(events: GameEvent[]) {
  return events.map((e) => e.type);
}

/** Try seeds until `pred` holds for the result of `run`. Keeps random-outcome tests deterministic. */
function findSeed<T>(run: (seed: number) => T, pred: (r: T) => boolean): T {
  for (let seed = 1; seed < 500; seed++) {
    const r = run(seed);
    if (pred(r)) return r;
  }
  throw new Error("no seed produced the wanted outcome");
}

const DUEL: Spawn[] = [
  { id: "A1", team: "A", x: 0, y: 0 },
  { id: "B1", team: "B", x: 0, y: 4 },
];

describe("createGame", () => {
  it("builds units from their def and starts with player A, round 1", () => {
    const s = game(DUEL);
    expect(unit(s, "A1")).toMatchObject({ hp: 100, maxHp: 100, mp: 3, ammo: 6, morale: 100, panicState: "none" });
    expect(s.turn).toEqual({ currentPlayer: "A", round: 1, usedUnitIds: [] });
    expect(s.result).toBeNull();
  });
});

describe("MOVE", () => {
  it("moves within movement points and never mutates the input state", () => {
    const s = game(DUEL);
    const before = structuredClone(s);
    const r = apply(s, { type: "MOVE", unitId: "A1", to: { x: 2, y: 1 } });
    expect(unit(r.state, "A1")).toMatchObject({ x: 2, y: 1 });
    expect(r.events[0]).toEqual({ type: "moved", unitId: "A1", from: { x: 0, y: 0 }, to: { x: 2, y: 1 }, steps: 3 });
    expect(s).toEqual(before);
  });

  it("rejects tiles out of reach or occupied", () => {
    const s = game([...DUEL, { id: "A2", team: "A", x: 1, y: 0 }]);
    expect(applyAction(s, { type: "MOVE", unitId: "A1", to: { x: 4, y: 0 } })).toEqual({ ok: false, reason: "tile_unreachable" });
    expect(applyAction(s, { type: "MOVE", unitId: "A1", to: { x: 1, y: 0 } })).toEqual({ ok: false, reason: "tile_unreachable" });
  });

  it("lets units walk over the dead", () => {
    const s = game([...DUEL, { id: "A2", team: "A", x: 1, y: 0 }]);
    unit(s, "A2").hp = 0;
    expect(reachableTiles(s, unit(s, "A1"))).toContainEqual({ x: 1, y: 0 });
  });
});

describe("turn flow", () => {
  it("passes the turn once every unit has acted, and counts rounds", () => {
    let s = game([...DUEL, { id: "A2", team: "A", x: 1, y: 0 }]);
    s = apply(s, { type: "HOLD", unitId: "A1" }).state;
    expect(s.turn.currentPlayer).toBe("A");
    expect(applyAction(s, { type: "HOLD", unitId: "A1" })).toEqual({ ok: false, reason: "already_acted" });

    const r = apply(s, { type: "HOLD", unitId: "A2" });
    expect(r.events.at(-1)).toEqual({ type: "turnStarted", team: "B", round: 1 });
    expect(applyAction(r.state, { type: "HOLD", unitId: "A1" })).toEqual({ ok: false, reason: "not_your_turn" });

    const r2 = apply(r.state, { type: "HOLD", unitId: "B1" });
    expect(r2.state.turn).toEqual({ currentPlayer: "A", round: 2, usedUnitIds: [] });
  });
});

describe("SHOOT", () => {
  it("spends ammo and reports the roll", () => {
    const r = apply(game(DUEL), { type: "SHOOT", unitId: "A1", targetId: "B1" });
    expect(unit(r.state, "A1").ammo).toBe(5);
    const fired = r.events.find((e) => e.type === "fired");
    expect(fired).toMatchObject({ attackerId: "A1", targetId: "B1", distance: 4, accuracy: 85, panicked: false });
    expect(unit(r.state, "B1").morale).toBeLessThan(100);
  });

  it("is deterministic for a given seed", () => {
    const a = apply(game(DUEL, 42), { type: "SHOOT", unitId: "A1", targetId: "B1" });
    const b = apply(game(DUEL, 42), { type: "SHOOT", unitId: "A1", targetId: "B1" });
    expect(a.events).toEqual(b.events);
    expect(a.state).toEqual(b.state);
  });

  it("enforces range and ammo", () => {
    const far = game([DUEL[0], { id: "B1", team: "B", x: 9, y: 9 }]);
    expect(applyAction(far, { type: "SHOOT", unitId: "A1", targetId: "B1" })).toEqual({ ok: false, reason: "out_of_range" });
    const dry = game(DUEL);
    unit(dry, "A1").ammo = 0;
    expect(applyAction(dry, { type: "SHOOT", unitId: "A1", targetId: "B1" })).toEqual({ ok: false, reason: "out_of_ammo" });
  });

  it("panics a unit whose morale hits zero", () => {
    const s = game(DUEL);
    unit(s, "B1").morale = 1;
    const r = apply(s, { type: "SHOOT", unitId: "A1", targetId: "B1" });
    expect(unit(r.state, "B1").panicState).not.toBe("none");
    expect(types(r.events)).toContain("panicked");
  });
});

describe("panic phase", () => {
  it("runs a rally check for each panicking unit when its side's turn starts", () => {
    const s = game(DUEL);
    unit(s, "B1").panicState = "retreating";
    unit(s, "B1").morale = 0;
    const r = apply(s, { type: "HOLD", unitId: "A1" });
    expect(types(r.events).slice(0, 4)).toEqual(["held", "turnStarted", "panicPhase", "rallyCheck"]);
  });

  it("routs a failed-rally unit with its back to the board edge", () => {
    // B1 on the bottom edge, A1 directly above it: fleeing means leaving the board.
    const r = findSeed(
      (seed) => {
        const s = game([{ id: "A1", team: "A", x: 5, y: 7 }, { id: "B1", team: "B", x: 5, y: 9 }, { id: "B2", team: "B", x: 0, y: 0 }], seed);
        unit(s, "B1").panicState = "retreating";
        unit(s, "B1").morale = 0;
        return apply(s, { type: "HOLD", unitId: "A1" });
      },
      (r) => r.events.some((e) => e.type === "rallyCheck" && !e.passed),
    );
    expect(types(r.events)).toContain("routed");
    expect(unit(r.state, "B1").hp).toBe(0);
  });

  it("restores a unit that passes the rally check", () => {
    const r = findSeed(
      (seed) => {
        const s = game(DUEL, seed);
        unit(s, "B1").panicState = "retreating";
        unit(s, "B1").morale = 50;
        return apply(s, { type: "HOLD", unitId: "A1" });
      },
      (r) => r.events.some((e) => e.type === "rallyCheck" && e.passed),
    );
    expect(unit(r.state, "B1")).toMatchObject({ panicState: "none", morale: 75 });
  });
});

describe("BAYONET", () => {
  it("charges one step into contact, then fights", () => {
    const s = game([{ id: "A1", team: "A", x: 0, y: 0 }, { id: "B1", team: "B", x: 2, y: 0 }]);
    const r = apply(s, { type: "BAYONET", unitId: "A1", targetId: "B1" });
    expect(types(r.events).slice(0, 3)).toEqual(["charged", "meleeStarted", "meleeResolved"]);
    const resolved = r.events.find((e) => e.type === "meleeResolved");
    const loser = unit(r.state, resolved!.type === "meleeResolved" ? resolved!.loserId : "");
    expect(loser.hp).toBeLessThan(100);
  });

  it("can't charge through a blocked approach", () => {
    const s = game([
      { id: "A1", team: "A", x: 0, y: 0 },
      { id: "A2", team: "A", x: 1, y: 0 },
      { id: "B1", team: "B", x: 2, y: 0 },
    ]);
    expect(applyAction(s, { type: "BAYONET", unitId: "A1", targetId: "B1" })).toEqual({ ok: false, reason: "charge_blocked" });
  });
});

describe("win conditions", () => {
  it("ends the game on elimination and refuses further actions", () => {
    const r = findSeed(
      (seed) => {
        const s = game(DUEL, seed);
        unit(s, "B1").hp = 1;
        return apply(s, { type: "SHOOT", unitId: "A1", targetId: "B1" });
      },
      (r) => r.state.result !== null,
    );
    expect(r.state.result).toEqual({ winner: "A", condition: "Total Elimination" });
    expect(r.events.at(-1)).toEqual({ type: "gameOver", result: r.state.result });
    expect(applyAction(r.state, { type: "HOLD", unitId: "A1" })).toEqual({ ok: false, reason: "game_over" });
  });

  it("calls a draw when both sides are wiped out", () => {
    const s = game(DUEL);
    for (const u of s.units) u.hp = 0;
    expect(checkWinConditions(s)).toEqual({ winner: null, condition: "Total Elimination" });
  });
});

describe("AI", () => {
  it("only acts on its own turn", () => {
    expect(chooseAiAction(game(DUEL), "B")).toBeNull();
  });

  it("shoots at 3 tiles or less, otherwise advances", () => {
    const close = apply(game([{ id: "A1", team: "A", x: 0, y: 0 }, { id: "B1", team: "B", x: 0, y: 3 }]), { type: "HOLD", unitId: "A1" });
    expect(chooseAiAction(close.state, "B")).toEqual({ type: "SHOOT", unitId: "B1", targetId: "A1" });

    const far = apply(game([{ id: "A1", team: "A", x: 0, y: 0 }, { id: "B1", team: "B", x: 0, y: 9 }]), { type: "HOLD", unitId: "A1" });
    const move = chooseAiAction(far.state, "B");
    expect(move).toMatchObject({ type: "MOVE", unitId: "B1", to: { x: 0, y: 6 } });
  });

  it("produces only legal actions over a whole game", () => {
    let s = game([
      { id: "A1", team: "A", x: 1, y: 1 },
      { id: "A2", team: "A", x: 2, y: 1 },
      { id: "B1", team: "B", x: 7, y: 8 },
      { id: "B2", team: "B", x: 8, y: 8 },
    ], 7);
    for (let i = 0; i < 400 && !s.result; i++) {
      const action = chooseAiAction(s, s.turn.currentPlayer);
      expect(action).not.toBeNull();
      s = apply(s, action!).state;
    }
    expect(s.result).not.toBeNull();
  });
});
