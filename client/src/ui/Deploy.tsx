import { useMemo, useState } from "react";
import {
  FACINGS,
  autoDeploy,
  defaultFacing,
  getDef,
  inDeployZone,
  isPassable,
  posKey,
  validateDeployment,
  type Board as BoardData,
  type Facing,
  type Placement,
  type Pos,
  type Squad,
  type TeamId,
  type Unit,
} from "../engine";
import { Board, type Highlight } from "./Board";
import { FACING_ARROW, TEAM_COLOR } from "./theme";
import { TEAM_NAME } from "./describe";

type Props = {
  board: BoardData;
  team: TeamId;
  squad: Squad;
  /** Already-confirmed enemy placements, shown for reference. */
  enemy: Placement[];
  onDone: (placements: Placement[]) => void;
  onBack: () => void;
};

/** Placements are indexed like the squad: slot i holds squad[i] or null when unplaced. */
type Slots = (Placement | null)[];

export function Deploy({ board, team, squad, enemy, onDone, onBack }: Props) {
  const [slots, setSlots] = useState<Slots>(() => squad.map(() => null));
  const [picked, setPicked] = useState<number | null>(0);
  const enemyTeam: TeamId = team === "A" ? "B" : "A";

  const placements = slots.filter((s): s is Placement => s !== null);
  const error = validateDeployment(board, team, squad, placements);

  const units: Unit[] = useMemo(
    () => [
      ...slots.flatMap((s, i) => (s ? [toUnit(s, team, `${team}${i + 1}`)] : [])),
      ...enemy.map((p, i) => toUnit(p, enemyTeam, `${enemyTeam}${i + 1}`)),
    ],
    [slots, enemy, team, enemyTeam],
  );

  const highlights = useMemo(() => {
    const m = new Map<string, Highlight>();
    for (let y = 0; y < board.height; y++)
      for (let x = 0; x < board.width; x++) {
        const p = { x, y };
        if (inDeployZone(board, team, p) && isPassable(board, p)) m.set(posKey(p), "deploy");
      }
    const sel = picked !== null ? slots[picked] : null;
    if (sel) m.set(posKey(sel), "selected");
    return m;
  }, [board, team, slots, picked]);

  const onTile = (p: Pos) => {
    const occupantIdx = slots.findIndex((s) => s && s.x === p.x && s.y === p.y);
    if (occupantIdx >= 0) {
      setPicked(occupantIdx);
      return;
    }
    if (picked === null || !inDeployZone(board, team, p) || !isPassable(board, p)) return;
    const next = [...slots];
    next[picked] = { defId: squad[picked], x: p.x, y: p.y, facing: slots[picked]?.facing ?? defaultFacing(team) };
    setSlots(next);
    // Move on to the next unplaced unit.
    const nextFree = next.findIndex((s) => s === null);
    setPicked(nextFree >= 0 ? nextFree : picked);
  };

  const setFacing = (f: Facing) => {
    if (picked === null || !slots[picked]) return;
    const next = [...slots];
    next[picked] = { ...slots[picked]!, facing: f };
    setSlots(next);
  };

  const unplace = () => {
    if (picked === null) return;
    const next = [...slots];
    next[picked] = null;
    setSlots(next);
  };

  const auto = () => {
    const placed = autoDeploy(board, team, squad);
    // autoDeploy returns placements in its own order: match them back to squad slots.
    const remaining = [...placed];
    setSlots(
      squad.map((defId) => {
        const i = remaining.findIndex((p) => p.defId === defId);
        return i >= 0 ? remaining.splice(i, 1)[0] : null;
      }),
    );
    setPicked(null);
  };

  const pickedSlot = picked !== null ? slots[picked] : null;

  return (
    <div className="screen deploy">
      <header className="screen-head">
        <button className="ghost" onClick={onBack}>
          ← Squad
        </button>
        <h2 style={{ color: TEAM_COLOR[team] }}>{TEAM_NAME[team]}: deploy</h2>
      </header>
      <p className="muted small">Pick a unit below, then tap a yellow tile. Tap a placed unit to select it again.</p>

      <div className="deploy-layout">
        <div className="board-wrap">
          <Board board={board} units={units} highlights={highlights} selectedId={null} onTile={onTile} />
        </div>
        <aside className="side">
          <div className="tray">
            {squad.map((defId, i) => (
              <button
                key={i}
                className={`chip ${picked === i ? "on" : ""} ${slots[i] ? "placed" : ""}`}
                onClick={() => setPicked(i)}
              >
                <span className="token sm" style={{ background: TEAM_COLOR[team] }}>
                  {getDef(defId).short}
                </span>
                {getDef(defId).name}
                {slots[i] ? " ✓" : ""}
              </button>
            ))}
          </div>

          {pickedSlot && (
            <div className="row">
              <span>Facing:</span>
              {FACINGS.map((f) => (
                <button key={f} className={pickedSlot.facing === f ? "on" : ""} onClick={() => setFacing(f)}>
                  {FACING_ARROW[f]}
                </button>
              ))}
              <button className="ghost" onClick={unplace}>
                Remove
              </button>
            </div>
          )}

          <div className="row">
            <button onClick={auto}>Auto-deploy</button>
            <button
              className="ghost"
              onClick={() => {
                setSlots(squad.map(() => null));
                setPicked(0);
              }}
            >
              Clear
            </button>
          </div>
          <button className="primary" disabled={error !== null} onClick={() => onDone(placements)}>
            {error === "not_all_deployed" ? `Place ${squad.length - placements.length} more` : "Confirm deployment"}
          </button>
        </aside>
      </div>
    </div>
  );
}

function toUnit(p: Placement, team: TeamId, id: string): Unit {
  return { id, defId: p.defId, team, x: p.x, y: p.y, hp: getDef(p.defId).maxHp, facing: p.facing, recovery: 0 };
}
