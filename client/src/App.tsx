import { useEffect, useEffectEvent, useRef, useState } from "react";
import { IsoBoard } from "./components/IsoBoard";
import { BottomPanel } from "./components/BottomPanel";
import { UnitCard, type ActionMode } from "./components/UnitCard";
import { LogDisplay } from "./components/LogDisplay";
import { Lobby } from "./components/Lobby";
import {
  actionableUnits,
  applyAction,
  chargeRangeTiles,
  chooseAiAction,
  enemiesInChargeRange,
  enemiesInShootRange,
  equalsPos,
  getUnit,
  hasAbility,
  isActionable,
  reachableTiles,
  shootRangeTiles,
  unitAt,
  validateAction,
  type Action,
  type GameEvent,
  type GameState,
  type Pos,
  type TeamId,
  type Unit,
} from "./engine";
import { createLogEntry, type LogEntry } from "./game/log";
import { applyEventToView, narrate, narrateShotResult, type Line } from "./game/narrate";
import { BOARD_SIZE, createLocalGame } from "./game/scenario";
import {
  API_BASE,
  fromServerMatch,
  getMatch,
  postAction,
  type ServerMatch,
} from "./api/multiplayer";
import "./styles/layout.css";

// The UI never decides outcomes: it sends an Action to the engine, gets back
// the new state plus a list of events, and plays those events back at a
// readable pace before showing the final state.

const SHOT_BEAT_MS = 1000; // shot announced -> hit/miss revealed -> effects
const EVENT_BEAT_MS = 180;
const AI_DELAY_MS = 500;
const NOTICE_MS = 2000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const REASON_TEXT: Record<string, string> = {
  game_over: "The match is over.",
  not_your_turn: "It's not that side's turn.",
  already_acted: "That unit has already acted this turn.",
  unit_panicking: "That unit is panicking and won't take orders.",
  unit_dead: "That unit is down.",
  out_of_ammo: "Out of ammunition!",
  out_of_range: "Target is out of range!",
  charge_blocked: "No clear path to charge that target.",
  tile_unreachable: "Can't reach that tile.",
  invalid_target: "Not a valid target.",
  player_not_in_match: "The server doesn't recognise this player.",
  unit_not_owned_by_player: "You don't control that unit.",
  version_mismatch: "The match changed on the server; try again.",
};

function describeServerError(err: unknown): string {
  const detail = (err as { detail?: unknown })?.detail;
  if (typeof detail === "string") return REASON_TEXT[detail] ?? detail;
  const message = (detail as { message?: unknown })?.message;
  if (typeof message === "string") return REASON_TEXT[message] ?? message;
  return err instanceof Error ? err.message : JSON.stringify(err);
}

type OnlineMatch = { matchId: string; playerId: string; team: TeamId | null };

export default function App() {
  const [game, setGame] = useState<GameState>(createLocalGame);
  const gameRef = useRef(game);
  // What the board shows. Trails `game` while an action's events play back.
  const [viewUnits, setViewUnits] = useState<Unit[]>(game.units);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode>("none");
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [shotFeedback, setShotFeedback] = useState<{ targetId: string; result: "hit" | "miss" } | null>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const [debugMode, setDebugMode] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(false);
  const [apiStatus, setApiStatus] = useState<"loading" | "ok" | "error">("loading");
  const [online, setOnline] = useState<OnlineMatch | null>(null);
  const serverVersionRef = useRef<number | null>(null);

  const commit = (state: GameState) => {
    gameRef.current = state;
    setGame(state);
    setViewUnits(state.units);
  };

  const notify = (text: string) => {
    window.clearTimeout(noticeTimer.current);
    setNotification(text);
    noticeTimer.current = window.setTimeout(() => setNotification(null), NOTICE_MS);
  };

  /** Show an action's events one by one, then settle on the final state. */
  const play = async (events: GameEvent[], final: GameState) => {
    busyRef.current = true;
    setBusy(true);
    setSelectedUnitId(null);
    setActionMode("none");

    let units = gameRef.current.units;
    let round = gameRef.current.turn.round;
    const lookup = (id: string) => units.find((u) => u.id === id);
    const log = (lines: Line[]) => {
      if (lines.length === 0) return;
      setLogs((prev) => [...prev, ...lines.map((l) => createLogEntry(round, l.text, l.meta ?? null))]);
    };

    for (const ev of events) {
      if (ev.type === "turnStarted") round = ev.round;
      const lines = narrate(ev, lookup, debugMode);
      log(lines);
      const next = applyEventToView(units, ev);
      const changed = next !== units;
      units = next;
      setViewUnits(units);

      if (ev.type === "fired") {
        await sleep(SHOT_BEAT_MS);
        setShotFeedback({ targetId: ev.targetId, result: ev.hit ? "hit" : "miss" });
        log([narrateShotResult(ev, lookup)]);
        await sleep(SHOT_BEAT_MS);
        setTimeout(() => setShotFeedback(null), 250);
      } else if (lines.length > 0 || changed) {
        await sleep(EVENT_BEAT_MS);
      }
    }

    commit(final);
    busyRef.current = false;
    setBusy(false);
  };

  const dispatch = async (action: Action) => {
    if (busyRef.current) return;

    if (online) {
      // The prototype server only understands MOVE so far.
      if (action.type !== "MOVE") {
        notify("Online matches only support movement so far.");
        return;
      }
      const reason = validateAction(gameRef.current, action);
      if (reason) return notify(REASON_TEXT[reason] ?? reason);
      if (serverVersionRef.current === null) return;
      try {
        const res = await postAction(online.matchId, {
          action: { type: "MOVE", actorId: action.unitId, toX: action.to.x, toY: action.to.y },
          playerId: online.playerId,
          expectedVersion: serverVersionRef.current,
          clientActionId: crypto.randomUUID(),
        });
        serverVersionRef.current = res.match.version;
        commit(fromServerMatch(res.match));
        setSelectedUnitId(null);
      } catch (err) {
        notify("Move failed: " + describeServerError(err));
      }
      return;
    }

    const result = applyAction(gameRef.current, action);
    if (!result.ok) return notify(REASON_TEXT[result.reason] ?? result.reason);
    await play(result.events, result.state);
  };

  // --- AI (local games only) ------------------------------------------------
  const runAiStep = useEffectEvent(() => {
    const action = chooseAiAction(gameRef.current, "B");
    if (action) void dispatch(action);
  });

  useEffect(() => {
    if (!aiEnabled || online || busy || game.result || game.turn.currentPlayer !== "B") return;
    const t = window.setTimeout(runAiStep, AI_DELAY_MS);
    return () => window.clearTimeout(t);
  }, [aiEnabled, online, busy, game]);

  // --- Online match polling -------------------------------------------------
  const adoptServerMatch = useEffectEvent((match: ServerMatch) => {
    if (busyRef.current || match.version === serverVersionRef.current) return;
    serverVersionRef.current = match.version;
    commit(fromServerMatch(match));
  });

  useEffect(() => {
    if (!online) return;
    let alive = true;
    const fetchOnce = async () => {
      try {
        const { match } = await getMatch(online.matchId);
        if (alive) adoptServerMatch(match);
      } catch (e) {
        console.error("poll error", e);
      }
    };
    fetchOnce();
    const id = window.setInterval(fetchOnce, 1000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [online]);

  useEffect(() => {
    fetch(`${API_BASE}/health`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => setApiStatus("ok"))
      .catch(() => setApiStatus("error"));
  }, []);

  const handleJoined = (opts: { matchId: string; playerId: string; team?: string }) => {
    serverVersionRef.current = null;
    setOnline({
      matchId: opts.matchId,
      playerId: opts.playerId, // the id the server issued; it rejects any other
      team: opts.team === "A" || opts.team === "B" ? opts.team : null,
    });
    setAiEnabled(false);
    setLogs([]);
    setSelectedUnitId(null);
  };

  const startNewSkirmish = () => {
    if (busyRef.current) return;
    commit(createLocalGame());
    setLogs([]);
    setSelectedUnitId(null);
    setActionMode("none");
  };

  // --- Derived view state ---------------------------------------------------
  const canOrder = (u: Unit) =>
    !busy &&
    isActionable(game, u.id) &&
    (online ? u.team === online.team : !(aiEnabled && u.team === "B"));

  const selected = selectedUnitId ? getUnit(game, selectedUnitId) ?? null : null;
  const actor = selected && canOrder(selected) ? selected : null;
  const reachable: Pos[] = actor ? reachableTiles(game, actor) : [];
  const shootTargets = actor && hasAbility(actor, "shoot") && actor.ammo > 0 ? enemiesInShootRange(game, actor) : [];
  const chargeTargets = actor && hasAbility(actor, "bayonet") ? enemiesInChargeRange(game, actor) : [];
  const attackableUnits = actionMode === "bayonet" ? chargeTargets : shootTargets;
  const attackRangeTiles = actor && actionMode === "shoot" ? shootRangeTiles(game, actor) : [];
  const bayonetRangeTiles = actor && actionMode === "bayonet" ? chargeRangeTiles(game, actor) : [];
  const remaining = actionableUnits(game).length;

  // --- Input ----------------------------------------------------------------
  const handleUnitClick = (unitId: string) => {
    if (busyRef.current) return;
    const clicked = getUnit(game, unitId);
    if (!clicked) return;

    if (actor && actionMode !== "none" && clicked.team !== actor.team) {
      void dispatch(
        actionMode === "shoot"
          ? { type: "SHOOT", unitId: actor.id, targetId: unitId }
          : { type: "BAYONET", unitId: actor.id, targetId: unitId },
      );
      return;
    }

    if (clicked.hp <= 0) return;
    setSelectedUnitId(selectedUnitId === unitId ? null : unitId);
    setActionMode("none");
  };

  const handleTileClick = (pos: Pos) => {
    const occupant = unitAt(game, pos);
    if (occupant) return handleUnitClick(occupant.id);
    if (actor && reachable.some((p) => equalsPos(p, pos))) {
      void dispatch({ type: "MOVE", unitId: actor.id, to: pos });
    }
  };

  const teamColor = (team: TeamId) => (team === "A" ? "#4A9EFF" : "#FF6B6B");
  const toggleStyle = (on: boolean): React.CSSProperties => ({
    padding: "4px 8px",
    fontSize: 11,
    background: on ? "#4CAF50" : "rgba(255,255,255,0.1)",
    color: "white",
    border: "1px solid rgba(255,255,255,0.2)",
    borderRadius: 4,
    cursor: "pointer",
  });

  return (
    <div style={{ minHeight: "100dvh", background: "#111" }}>
      <div style={{ padding: 12, color: "white", fontFamily: "system-ui" }}>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Nap Tactics</div>
        <div style={{ fontSize: 16, fontWeight: 600, marginTop: 8 }}>
          Round {game.turn.round}
          <span
            style={{
              fontSize: 13,
              marginLeft: 10,
              padding: "2px 8px",
              borderRadius: 6,
              background: game.turn.currentPlayer === "A" ? "rgba(74,158,255,0.12)" : "rgba(255,107,107,0.12)",
              color: teamColor(game.turn.currentPlayer),
              border: "1px solid rgba(255,255,255,0.06)",
              verticalAlign: "middle",
            }}
          >
            Player: {game.turn.currentPlayer}
          </span>
          {busy ? (
            <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 8 }}>resolving…</span>
          ) : (
            remaining > 0 &&
            !game.result && (
              <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 8 }}>
                ({remaining} unit{remaining !== 1 ? "s" : ""} left to order this turn)
              </span>
            )
          )}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 4, alignItems: "center" }}>
          <div style={{ opacity: 0.8, fontSize: 12 }}>API: {apiStatus}</div>
          <button onClick={() => setDebugMode(!debugMode)} style={toggleStyle(debugMode)}>
            Debug: {debugMode ? "ON" : "OFF"}
          </button>
          {!online && (
            <>
              <button onClick={() => setAiEnabled(!aiEnabled)} style={toggleStyle(aiEnabled)}>
                Dumb AI: {aiEnabled ? "ON" : "OFF"}
              </button>
              <button onClick={startNewSkirmish} style={toggleStyle(false)}>
                New skirmish
              </button>
            </>
          )}
        </div>
        {notification && (
          <div
            style={{
              marginTop: 8,
              padding: 8,
              background: "rgba(255, 100, 100, 0.2)",
              border: "1px solid rgba(255, 100, 100, 0.5)",
              borderRadius: 4,
              color: "#FF6B6B",
              fontSize: 14,
            }}
          >
            {notification}
          </div>
        )}
        {game.result && !busy && (
          <div
            style={{
              marginTop: 8,
              padding: 12,
              background: "rgba(76, 175, 80, 0.2)",
              border: "2px solid rgba(76, 175, 80, 0.8)",
              borderRadius: 4,
              color: "#4CAF50",
              fontSize: 16,
              fontWeight: 700,
            }}
          >
            🎯 MATCH OVER: {game.result.winner ? `Team ${game.result.winner} wins!` : "Draw!"} ({game.result.condition})
          </div>
        )}
      </div>

      <div className="appMain">
        <div className="boardArea">
          <IsoBoard
            size={BOARD_SIZE}
            units={viewUnits.filter((u) => u.hp > 0)}
            selectedUnitId={selectedUnitId}
            reachable={reachable}
            attackableUnits={attackableUnits}
            attackRangeTiles={attackRangeTiles}
            bayonetRangeTiles={bayonetRangeTiles}
            hoveredUnitId={hoveredUnitId}
            onTileClick={handleTileClick}
            onUnitClick={handleUnitClick}
            onUnitHover={setHoveredUnitId}
            shotFeedback={shotFeedback}
          />
        </div>

        <div className="sidePanel">
          {online ? (
            <div style={{ padding: 8, fontSize: 13, color: "#ddd" }}>
              Match: {online.matchId} • Team: {online.team ?? "?"}
            </div>
          ) : (
            <Lobby onJoined={handleJoined} />
          )}
          <UnitCard
            unit={selected}
            actionMode={actionMode}
            onActionModeChange={setActionMode}
            attackableUnits={attackableUnits}
            canAct={actor !== null}
            canShoot={selected ? hasAbility(selected, "shoot") : false}
            canBayonet={selected ? hasAbility(selected, "bayonet") : false}
            onHold={actor ? () => void dispatch({ type: "HOLD", unitId: actor.id }) : undefined}
          />
          <LogDisplay logs={logs} units={game.units} />
        </div>
      </div>

      <BottomPanel selectedUnitId={selectedUnitId} units={game.units} onClear={() => setSelectedUnitId(null)} />
    </div>
  );
}
