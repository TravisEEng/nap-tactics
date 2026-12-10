import { useEffect, useMemo, useRef, useState } from "react";
import {
  FACINGS,
  UNIT_ORDER,
  abilityRangeTiles,
  abilityTargets,
  targetError,
  applyCommand,
  canActivate,
  chooseAiPlan,
  createBattle,
  equalsPos,
  forecast,
  getAbility,
  getDef,
  getUnit,
  isPassable,
  posKey,
  reachableTiles,
  unitAt,
  type BattleSetup,
  type Command,
  type Facing,
  type GameEvent,
  type GameState,
  type Pos,
  type TeamId,
  type Unit,
} from "../engine";
import { Board, type Flash, type Highlight } from "./Board";
import { FACING_ARROW, TEAM_COLOR } from "./theme";
import { TEAM_NAME, describe, unitLabel, type LogLine } from "./describe";

export type Controller = "human" | "ai";

type Props = {
  setup: BattleSetup;
  controllers: Record<TeamId, Controller>;
  onRematch: () => void;
  onNewGame: () => void;
};

type Stats = Record<TeamId, { dealt: number; healed: number; kills: number; blocks: number }>;

const emptyStats = (): Stats => ({
  A: { dealt: 0, healed: 0, kills: 0, blocks: 0 },
  B: { dealt: 0, healed: 0, kills: 0, blocks: 0 },
});

const REASON_TEXT: Record<string, string> = {
  activation_open: "Finish the current activation first (choose a facing).",
  another_unit_active: "Another unit is already activated this turn.",
  recovering: "That unit is still recovering.",
  already_moved: "This unit has already moved.",
  already_acted: "This unit has already acted.",
  tile_unreachable: "Can't reach that tile.",
  out_of_range: "Target out of range.",
  height_blocks_melee: "Too big a height difference for melee.",
  no_line_of_sight: "No line of sight: terrain is in the way.",
  target_full_hp: "That unit is already at full health.",
  not_your_turn: "Not your turn.",
};

export function Battle({ setup, controllers: initialControllers, onRematch, onNewGame }: Props) {
  const [game, setGame] = useState<GameState>(() => createBattle(setup));
  const [controllers, setControllers] = useState(initialControllers);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [abilityId, setAbilityId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pos | null>(null);
  const [choosingFacing, setChoosingFacing] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  const [log, setLog] = useState<LogLine[]>([{ id: 0, text: "— Turn 1: Blue —", kind: "turn" }]);
  const [notice, setNotice] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [aiDelay, setAiDelay] = useState(500);
  const [spawn, setSpawn] = useState<{ defId: string; team: TeamId } | null>(null);
  const [resultHidden, setResultHidden] = useState(false);
  const logId = useRef(1);
  const flashTimer = useRef<number | undefined>(undefined);

  const humanTurn = !game.result && controllers[game.current] === "human";
  const activeUnit = game.activation ? (getUnit(game, game.activation.unitId) ?? null) : null;
  const selected = getUnitIn(game, selectedId) ?? null;
  const actor: Unit | null =
    activeUnit ?? (humanTurn && selected && selected.team === game.current && canActivate(game, selected) ? selected : null);
  const ability = actor ? (getAbility(actor.defId, abilityId ?? "") ?? getDef(actor.defId).abilities[0]) : null;

  const moveTiles = useMemo(
    () => (actor && humanTurn && !game.activation?.moved ? reachableTiles(game, actor) : new Map<string, Pos[]>()),
    [actor, humanTurn, game],
  );
  const targets = useMemo(
    () => (actor && ability && humanTurn && !game.activation?.acted ? abilityTargets(game, actor, ability.id) : []),
    [actor, ability, humanTurn, game],
  );
  const targetKeys = new Set(targets.map(posKey));
  // Enemies in range that terrain hides: shown greyed so the player sees why they can't shoot.
  const blockedKeys = useMemo(() => {
    const out = new Set<string>();
    if (!actor || !ability || !humanTurn || game.activation?.acted || ability.effect !== "damage") return out;
    for (const u of game.units)
      if (targetError(game, actor, ability, actor, u) === "no_line_of_sight") out.add(posKey(u));
    return out;
  }, [actor, ability, humanTurn, game]);

  const highlights = useMemo(() => {
    const m = new Map<string, Highlight>();
    if (!actor || !humanTurn || choosingFacing) return m;
    if (ability && !game.activation?.acted) for (const p of abilityRangeTiles(game, ability, actor)) m.set(posKey(p), "range");
    for (const k of moveTiles.keys()) m.set(k, "move");
    for (const p of targets) m.set(posKey(p), ability?.effect === "heal" ? "heal" : "target");
    for (const k of blockedKeys) m.set(k, "blocked");
    if (pending) m.set(posKey(pending), "pending");
    return m;
  }, [actor, humanTurn, choosingFacing, ability, game, moveTiles, targets, blockedKeys, pending]);

  // ---------- applying commands ----------

  const pushLog = (lines: Omit<LogLine, "id">[]) => {
    if (lines.length === 0) return;
    setLog((old) => [...lines.map((l) => ({ ...l, id: logId.current++ })).reverse(), ...old].slice(0, 120));
  };

  const showFlash = (f: Flash) => {
    setFlash(f);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 1100);
  };

  /** Apply one command; returns the new state (or null if rejected). */
  const exec = (from: GameState, cmd: Command): GameState | null => {
    const r = applyCommand(from, cmd);
    if (!r.ok) {
      setNotice(REASON_TEXT[r.reason] ?? r.reason);
      return null;
    }
    setNotice(null);
    const lookup = (id: string) => getUnitIn(r.state, id) ?? getUnitIn(from, id);
    pushLog(r.events.map((e) => describe(e, lookup)).filter((l): l is Omit<LogLine, "id"> => l !== null));
    recordStats(r.events, lookup);
    const fx = flashFor(r.events, lookup);
    if (fx) showFlash(fx);
    setGame(r.state);
    if (r.state.activation?.moved && r.state.activation.acted) setChoosingFacing(true);
    if (!r.state.activation) {
      setChoosingFacing(false);
      setPending(null);
      setAbilityId(null);
      if (r.state.current !== from.current || r.state.result) setSelectedId(null);
    }
    return r.state;
  };

  const recordStats = (events: GameEvent[], lookup: (id: string) => Unit | undefined) => {
    setStats((old) => {
      const s = structuredClone(old);
      for (const e of events) {
        if (e.type === "attacked") {
          const team = lookup(e.attackerId)?.team;
          if (!team) continue;
          s[team].dealt += e.damage;
          if (e.blocked) s[team === "A" ? "B" : "A"].blocks++;
        } else if (e.type === "healed") {
          const team = lookup(e.unitId)?.team;
          if (team) s[team].healed += e.amount;
        } else if (e.type === "died") {
          const team = lookup(e.unitId)?.team;
          if (team) s[team === "A" ? "B" : "A"].kills++;
        }
      }
      return s;
    });
  };

  // ---------- AI turns ----------

  useEffect(() => {
    if (game.result || controllers[game.current] !== "ai") return;
    let cancelled = false;
    let state = game;
    const plan = chooseAiPlan(state);
    let i = 0;
    let timer = 0;
    const step = () => {
      if (cancelled || state.result || i >= plan.length) return;
      const cmd = plan[i++];
      if (cmd.type !== "PASS") setSelectedId(cmd.unitId);
      const next = exec(state, cmd);
      if (!next) {
        // Should never happen; recover rather than stall.
        const fallback: Command = state.activation
          ? { type: "END_ACTIVATION", unitId: state.activation.unitId, facing: "N" }
          : { type: "PASS" };
        const r = exec(state, fallback);
        if (r) state = r;
        return;
      }
      state = next;
      timer = window.setTimeout(step, aiDelay);
    };
    timer = window.setTimeout(step, aiDelay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // Re-plan only when the turn changes (or who controls it), not after each of the AI's own steps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.turn, game.result, controllers]);

  // ---------- input ----------

  const onTile = (p: Pos) => {
    if (spawn) {
      debugSpawn(p);
      return;
    }
    const key = posKey(p);
    if (humanTurn && !choosingFacing && actor && ability) {
      if (pending && equalsPos(pending, p)) {
        exec(game, { type: "ACT", unitId: actor.id, abilityId: ability.id, target: p });
        setPending(null);
        return;
      }
      if (targetKeys.has(key)) {
        setPending(p);
        return;
      }
      if (blockedKeys.has(key)) {
        setPending(null);
        setNotice(REASON_TEXT.no_line_of_sight);
        return;
      }
      if (moveTiles.has(key)) {
        setPending(null);
        exec(game, { type: "MOVE", unitId: actor.id, to: p });
        return;
      }
    }
    setPending(null);
    const u = unitAt(game, p);
    setSelectedId(u ? u.id : game.activation ? selectedId : null);
    if (u && !game.activation) setAbilityId(null);
  };

  const endActivation = (f: Facing) => {
    if (!actor) return;
    exec(game, { type: "END_ACTIVATION", unitId: actor.id, facing: f });
  };

  // ---------- debug tools ----------

  const debugSpawn = (p: Pos) => {
    if (!spawn || unitAt(game, p) || !isPassable(game.board, p)) return;
    const n = game.units.filter((u) => u.team === spawn.team).length + 1;
    const id = `${spawn.team}x${n}${game.turn}`;
    const unit: Unit = {
      id,
      defId: spawn.defId,
      team: spawn.team,
      x: p.x,
      y: p.y,
      hp: getDef(spawn.defId).maxHp,
      facing: spawn.team === "A" ? "S" : "N",
      recovery: 0,
    };
    setGame({ ...game, units: [...game.units, unit] });
    pushLog([{ kind: "info", text: `[debug] spawned ${unitLabel(unit)}` }]);
    setSpawn(null);
  };

  const debugRemove = () => {
    if (!selected || game.activation?.unitId === selected.id) return;
    setGame({ ...game, units: game.units.filter((u) => u.id !== selected.id) });
    pushLog([{ kind: "info", text: `[debug] removed ${unitLabel(selected)}` }]);
    setSelectedId(null);
  };

  const restart = () => {
    setGame(createBattle(setup));
    setLog([{ id: logId.current++, text: "— Restarted. Turn 1: Blue —", kind: "turn" }]);
    setStats(emptyStats());
    setSelectedId(null);
    setPending(null);
    setChoosingFacing(false);
    setResultHidden(false);
  };

  // ---------- render ----------

  const fc =
    actor && ability && pending && !game.activation?.acted ? forecast(game, actor, ability, actor, pending) : null;
  const pendingVictim = pending ? unitAt(game, pending) : null;
  const turnColor = TEAM_COLOR[game.current];
  const info = selected ?? actor;

  return (
    <div className="screen battle">
      <div className="turn-banner" style={{ borderColor: turnColor }}>
        <span>
          Turn {game.turn} · <b style={{ color: turnColor }}>{TEAM_NAME[game.current]}</b>
          {controllers[game.current] === "ai" && !game.result ? " (AI)" : ""}
        </span>
        <span className="muted small">
          {game.units.filter((u) => u.team === "A").length} vs {game.units.filter((u) => u.team === "B").length} units
        </span>
      </div>

      <div className="battle-layout">
        <div className="board-wrap">
          <Board
            board={game.board}
            units={game.units}
            highlights={highlights}
            selectedId={selectedId}
            activeId={activeUnit?.id ?? null}
            facingPickerFor={humanTurn && choosingFacing ? actor : null}
            onFacing={endActivation}
            flash={flash}
            onTile={onTile}
          />
          {notice && <div className="notice">{notice}</div>}
        </div>

        <aside className="side">
          {info && <UnitInfo unit={info} game={game} />}

          {humanTurn && actor && !choosingFacing && (
            <div className="panel">
              <div className="row">
                <span className={game.activation?.moved ? "done" : ""}>Move {game.activation?.moved ? "✓" : "○"}</span>
                <span className={game.activation?.acted ? "done" : ""}>Action {game.activation?.acted ? "✓" : "○"}</span>
              </div>
              {getDef(actor.defId).abilities.length > 1 && !game.activation?.acted && (
                <div className="row">
                  {getDef(actor.defId).abilities.map((a) => (
                    <button
                      key={a.id}
                      className={ability?.id === a.id ? "on" : ""}
                      onClick={() => {
                        setAbilityId(a.id);
                        setPending(null);
                      }}
                    >
                      {a.name}
                    </button>
                  ))}
                </div>
              )}
              {fc && pendingVictim && (
                <div className="forecast">
                  {fc.effect === "heal" ? (
                    <div>
                      {ability?.name} → {unitLabel(pendingVictim)}: <b>+{fc.amount} HP</b>
                    </div>
                  ) : (
                    <>
                      <div>
                        {ability?.name} → {unitLabel(pendingVictim)}
                      </div>
                      <div>
                        <b className={`dir-${fc.direction}`}>{fc.direction?.toUpperCase()}</b> · block {fc.blockChance}% ·{" "}
                        <b>{100 - fc.blockChance}% to hit</b> · {fc.amount} dmg
                        {fc.heightDiff !== 0 && ` (${fc.heightDiff > 0 ? "+" : ""}${fc.heightDiff} height)`}
                        {fc.lethal && <b className="lethal"> · LETHAL</b>}
                      </div>
                    </>
                  )}
                  <div className="row">
                    <button
                      className="primary"
                      onClick={() => {
                        exec(game, { type: "ACT", unitId: actor.id, abilityId: ability!.id, target: pending! });
                        setPending(null);
                      }}
                    >
                      Confirm
                    </button>
                    <button className="ghost" onClick={() => setPending(null)}>
                      Cancel
                    </button>
                  </div>
                  <div className="muted small">Tip: tap the target again to confirm.</div>
                </div>
              )}
              {!fc && (
                <div className="muted small">
                  Blue tiles: move. {ability?.effect === "heal" ? "Green" : "Red"} tiles: {ability?.name.toLowerCase()} targets — tap
                  one to see the odds.
                </div>
              )}
              <button onClick={() => setChoosingFacing(true)}>
                {game.activation ? "End activation →" : "Don't move/act — just turn →"}
              </button>
            </div>
          )}

          {humanTurn && choosingFacing && actor && (
            <div className="panel">
              <b>Choose {unitLabel(actor)}'s final facing</b>
              <div className="muted small">Facing decides which attacks it can block. Rear attacks are never blocked.</div>
              <div className="row">
                {FACINGS.map((f) => (
                  <button key={f} className="big" onClick={() => endActivation(f)}>
                    {FACING_ARROW[f]}
                  </button>
                ))}
              </div>
              {!game.activation && (
                <button className="ghost" onClick={() => setChoosingFacing(false)}>
                  Back
                </button>
              )}
            </div>
          )}

          {humanTurn && !game.activation && !choosingFacing && (
            <div className="panel">
              {!actor && <div className="muted small">Tap one of your ready units (no number badge) to activate it.</div>}
              <button className="ghost" onClick={() => exec(game, { type: "PASS" })}>
                Pass turn
              </button>
            </div>
          )}

          <div className="log">
            {log.map((l) => (
              <div key={l.id} className={`log-${l.kind}`}>
                {l.text}
              </div>
            ))}
          </div>

          <details className="debug">
            <summary>Debug</summary>
            <div className="row">
              <button onClick={restart}>Restart match</button>
              <button onClick={() => console.log(JSON.stringify(game))}>Dump state to console</button>
            </div>
            <div className="row">
              {(["A", "B"] as const).map((t) => (
                <label key={t}>
                  <input
                    type="checkbox"
                    checked={controllers[t] === "ai"}
                    onChange={(e) => setControllers({ ...controllers, [t]: e.target.checked ? "ai" : "human" })}
                  />{" "}
                  AI plays {TEAM_NAME[t]}
                </label>
              ))}
            </div>
            <div className="row">
              AI speed:
              {[
                [900, "slow"],
                [500, "normal"],
                [80, "fast"],
              ].map(([ms, label]) => (
                <button key={label} className={aiDelay === ms ? "on" : ""} onClick={() => setAiDelay(ms as number)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="row">
              Spawn:
              {(["A", "B"] as const).map((t) => (
                <select
                  key={t}
                  value=""
                  onChange={(e) => e.target.value && setSpawn({ defId: e.target.value, team: t })}
                  style={{ color: TEAM_COLOR[t] }}
                >
                  <option value="">{TEAM_NAME[t]}…</option>
                  {UNIT_ORDER.map((id) => (
                    <option key={id} value={id}>
                      {getDef(id).name}
                    </option>
                  ))}
                </select>
              ))}
              {spawn && <span className="muted small">tap an empty tile</span>}
              <button className="ghost" disabled={!selected} onClick={debugRemove}>
                Remove selected
              </button>
            </div>
            <div className="muted small">
              Seed {setup.seed} · events and rolls are listed in the log above.
            </div>
          </details>
        </aside>
      </div>

      {game.result && resultHidden && (
        <button className="primary floating" onClick={() => setResultHidden(false)}>
          Show result
        </button>
      )}
      {game.result && !resultHidden && (
        <div className="overlay">
          <div className="result">
            <h2 style={{ color: game.result.winner ? TEAM_COLOR[game.result.winner] : undefined }}>
              {game.result.winner ? `${TEAM_NAME[game.result.winner]} wins` : "Draw"}
            </h2>
            <p className="muted">After {game.turn} turns.</p>
            <table>
              <thead>
                <tr>
                  <th />
                  <th style={{ color: TEAM_COLOR.A }}>Blue</th>
                  <th style={{ color: TEAM_COLOR.B }}>Red</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["Damage dealt", "dealt"],
                    ["Kills", "kills"],
                    ["Attacks blocked", "blocks"],
                    ["HP healed", "healed"],
                  ] as const
                ).map(([label, k]) => (
                  <tr key={k}>
                    <td>{label}</td>
                    <td>{stats.A[k]}</td>
                    <td>{stats.B[k]}</td>
                  </tr>
                ))}
                <tr>
                  <td>Survivors</td>
                  <td>{game.units.filter((u) => u.team === "A").length}</td>
                  <td>{game.units.filter((u) => u.team === "B").length}</td>
                </tr>
              </tbody>
            </table>
            <div className="row center">
              <button className="primary" onClick={onRematch}>
                Rematch
              </button>
              <button onClick={onNewGame}>New armies</button>
              <button className="ghost" onClick={() => setResultHidden(true)}>
                Review board &amp; log
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function getUnitIn(s: GameState, id: string | null): Unit | undefined {
  return id ? getUnit(s, id) : undefined;
}

function UnitInfo({ unit, game }: { unit: Unit; game: GameState }) {
  const d = getDef(unit.defId);
  const status =
    game.activation?.unitId === unit.id
      ? "Activated"
      : unit.recovery > 0
        ? `Recovering: ${unit.recovery} more own turn${unit.recovery === 1 ? "" : "s"}`
        : "Ready";
  return (
    <div className="panel unit-info">
      <div className="card-head">
        <span className="token" style={{ background: TEAM_COLOR[unit.team] }}>
          {d.short}
        </span>
        <div>
          <b>{unitLabel(unit)}</b>
          <div className="muted small">{d.role}</div>
        </div>
      </div>
      <div className="stats">
        <span>
          HP {unit.hp}/{d.maxHp}
        </span>
        <span>Move {d.move}</span>
        <span>Jump {d.jump}</span>
        <span>Recov {d.recovery}</span>
        <span>
          Block F{d.blockFront}/S{d.blockSide}/R0
        </span>
        <span>Facing {FACING_ARROW[unit.facing]}</span>
      </div>
      <div className="small">
        {d.abilities.map((a) => `${a.name} ${a.effect === "heal" ? "+" : ""}${a.power} rng ${a.minRange > 1 ? `${a.minRange}–` : ""}${a.range}`).join(" · ")}
      </div>
      <div className={`small ${status === "Ready" ? "ready" : "muted"}`}>{status}</div>
    </div>
  );
}

function flashFor(events: GameEvent[], lookup: (id: string) => Unit | undefined): Flash | null {
  for (const e of [...events].reverse()) {
    if (e.type === "attacked") {
      const t = lookup(e.targetId);
      if (!t) continue;
      const killed = events.some((x) => x.type === "died" && x.unitId === e.targetId);
      return {
        pos: { x: t.x, y: t.y },
        text: e.blocked ? "BLOCK" : killed ? `−${e.damage} KO` : `−${e.damage}${e.direction === "rear" ? " back!" : ""}`,
        kind: e.blocked ? "block" : killed ? "kill" : "hit",
      };
    }
    if (e.type === "healed") {
      const t = lookup(e.targetId);
      if (t) return { pos: { x: t.x, y: t.y }, text: `+${e.amount}`, kind: "heal" };
    }
  }
  return null;
}
