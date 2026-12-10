import { PRESET_SQUADS, UNIT_ORDER, getDef, squadCost, type Squad, type TeamId } from "../engine";
import { TEAM_NAME } from "./describe";
import { TEAM_COLOR } from "./theme";

type Props = {
  team: TeamId;
  budget: number;
  squad: Squad;
  onChange: (squad: Squad) => void;
  onDone: () => void;
  onBack: () => void;
};

export function SquadBuilder({ team, budget, squad, onChange, onDone, onBack }: Props) {
  const cost = squadCost(squad);
  const left = budget - cost;

  return (
    <div className="screen builder">
      <header className="screen-head">
        <button className="ghost" onClick={onBack}>
          ← Back
        </button>
        <h2 style={{ color: TEAM_COLOR[team] }}>{TEAM_NAME[team]}: build your squad</h2>
      </header>

      <div className="budget">
        <div className="budget-bar">
          <div className="budget-fill" style={{ width: `${Math.min(100, (cost / budget) * 100)}%` }} />
        </div>
        <span>
          <b>{cost}</b> / {budget} pts · <b>{left}</b> left · {squad.length} unit{squad.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="presets">
        <span>Presets:</span>
        {Object.entries(PRESET_SQUADS).map(([name, s]) => (
          <button key={name} onClick={() => onChange([...s])} disabled={squadCost(s) > budget}>
            {name}
          </button>
        ))}
        <button className="ghost" onClick={() => onChange([])}>
          Clear
        </button>
      </div>

      <div className="roster">
        {UNIT_ORDER.map((id) => {
          const d = getDef(id);
          const count = squad.filter((s) => s === id).length;
          const abilities = d.abilities
            .map((a) => `${a.name} ${a.effect === "heal" ? "+" : ""}${a.power} (rng ${a.minRange > 1 ? `${a.minRange}–` : ""}${a.range})`)
            .join(" · ");
          return (
            <div className="card" key={id}>
              <div className="card-head">
                <span className="token" style={{ background: TEAM_COLOR[team] }}>
                  {d.short}
                </span>
                <div>
                  <b>{d.name}</b>
                  <div className="muted">{d.role}</div>
                </div>
                <span className="cost">{d.cost}</span>
              </div>
              <div className="stats">
                <span>HP {d.maxHp}</span>
                <span>Move {d.move}</span>
                <span>Jump {d.jump}</span>
                <span>Recov {d.recovery}</span>
                <span>
                  Block {d.blockFront}/{d.blockSide}/0
                </span>
              </div>
              <div className="muted small">{abilities}</div>
              <div className="card-actions">
                <button onClick={() => onChange(removeOne(squad, id))} disabled={count === 0} aria-label={`Remove ${d.name}`}>
                  −
                </button>
                <b className="count">{count}</b>
                <button onClick={() => onChange([...squad, id])} disabled={d.cost > left} aria-label={`Add ${d.name}`}>
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <footer className="screen-foot">
        <button className="primary" onClick={onDone} disabled={squad.length === 0 || cost > budget}>
          Deploy →
        </button>
      </footer>
    </div>
  );
}

function removeOne(squad: Squad, id: string): Squad {
  const i = squad.lastIndexOf(id);
  return i < 0 ? squad : [...squad.slice(0, i), ...squad.slice(i + 1)];
}
