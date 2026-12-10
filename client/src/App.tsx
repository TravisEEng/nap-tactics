import { useState } from "react";
import {
  DEFAULT_BUDGET,
  MAPS,
  PRESET_SQUADS,
  autoDeploy,
  boardFromMap,
  getMap,
  type Placement,
  type Squad,
  type TeamId,
} from "./engine";
import { Battle, type Controller } from "./ui/Battle";
import { Deploy } from "./ui/Deploy";
import { SquadBuilder } from "./ui/SquadBuilder";
import "./ui/app.css";

// Screen flow: setup → squad (A, then B in hot-seat) → deploy (A, then B) → battle.
// In vs-AI mode the AI's squad is a preset and it deploys automatically.

type Mode = "ai" | "hotseat";
type Screen = { kind: "setup" } | { kind: "build"; team: TeamId } | { kind: "deploy"; team: TeamId } | { kind: "battle" };

const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const presetNames = Object.keys(PRESET_SQUADS);

export default function App() {
  const [screen, setScreen] = useState<Screen>({ kind: "setup" });
  const [mode, setMode] = useState<Mode>("ai");
  const [mapId, setMapId] = useState(MAPS[0].id);
  const [budget, setBudget] = useState(DEFAULT_BUDGET);
  const [aiPreset, setAiPreset] = useState("Random");
  const [squads, setSquads] = useState<Record<TeamId, Squad>>({ A: [...PRESET_SQUADS.Balanced], B: [] });
  const [placements, setPlacements] = useState<Record<TeamId, Placement[]>>({ A: [], B: [] });
  const [seed, setSeed] = useState(newSeed);
  const [battleKey, setBattleKey] = useState(0);

  const board = boardFromMap(getMap(mapId));
  const controllers: Record<TeamId, Controller> = { A: "human", B: mode === "ai" ? "ai" : "human" };

  const pickAiSquad = (): Squad => {
    const name = aiPreset === "Random" ? presetNames[seed % presetNames.length] : aiPreset;
    return [...PRESET_SQUADS[name]];
  };

  const startBattle = (p: Record<TeamId, Placement[]>) => {
    setPlacements(p);
    setSeed(newSeed());
    setBattleKey((k) => k + 1);
    setScreen({ kind: "battle" });
  };

  const quickBattle = () => {
    const a = [...PRESET_SQUADS.Balanced];
    const b = pickAiSquad();
    setSquads({ A: a, B: b });
    startBattle({ A: autoDeploy(board, "A", a), B: autoDeploy(board, "B", b) });
  };

  switch (screen.kind) {
    case "setup":
      return (
        <div className="screen setup">
          <h1>Nap Tactics</h1>
          <p className="muted">Core-loop prototype · one unit per turn · facing, elevation and recovery decide fights.</p>

          <div className="panel">
            <label>
              Opponent
              <div className="row">
                <button className={mode === "ai" ? "on" : ""} onClick={() => setMode("ai")}>
                  vs AI
                </button>
                <button className={mode === "hotseat" ? "on" : ""} onClick={() => setMode("hotseat")}>
                  Hot-seat (2 players)
                </button>
              </div>
            </label>
            {mode === "ai" && (
              <label>
                AI army
                <select value={aiPreset} onChange={(e) => setAiPreset(e.target.value)}>
                  <option>Random</option>
                  {presetNames.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Battlefield
              <select value={mapId} onChange={(e) => setMapId(e.target.value)}>
                {MAPS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Point budget
              <input
                type="number"
                min={10}
                max={500}
                step={10}
                value={budget}
                onChange={(e) => setBudget(Math.max(10, Number(e.target.value) || DEFAULT_BUDGET))}
              />
            </label>
          </div>

          <div className="row">
            <button className="primary" onClick={() => setScreen({ kind: "build", team: "A" })}>
              Build squad →
            </button>
            {mode === "ai" && <button onClick={quickBattle}>Quick battle (presets, auto-deploy)</button>}
          </div>

          <details className="panel rules">
            <summary>How to play</summary>
            <ul>
              <li>Players alternate turns. On your turn, activate ONE ready unit: move once and act once, in either order (both optional), then choose its final facing.</li>
              <li>After activating, a unit recovers: it sits out that many of your turns (badge number on the unit).</li>
              <li>Attacks from the front are blocked most often, from the side less, from behind never. The yellow wedge shows where a unit faces.</li>
              <li>High ground: +10% damage per level above the target (−10% per level below, max ±30%). Melee can't reach across more than 1 level. Units can only climb as high as their Jump.</li>
              <li>Destroy every enemy unit to win.</li>
            </ul>
          </details>
        </div>
      );

    case "build":
      return (
        <SquadBuilder
          key={screen.team}
          team={screen.team}
          budget={budget}
          squad={squads[screen.team]}
          onChange={(s) => setSquads({ ...squads, [screen.team]: s })}
          onBack={() => setScreen(screen.team === "A" ? { kind: "setup" } : { kind: "build", team: "A" })}
          onDone={() => {
            if (screen.team === "A" && mode === "hotseat") setScreen({ kind: "build", team: "B" });
            else {
              if (mode === "ai") setSquads({ ...squads, B: pickAiSquad() });
              setScreen({ kind: "deploy", team: "A" });
            }
          }}
        />
      );

    case "deploy":
      return (
        <Deploy
          key={screen.team}
          board={board}
          team={screen.team}
          squad={squads[screen.team]}
          enemy={screen.team === "B" ? placements.A : []}
          onBack={() => setScreen({ kind: "build", team: screen.team })}
          onDone={(p) => {
            if (screen.team === "A") {
              if (mode === "hotseat") {
                setPlacements({ ...placements, A: p });
                setScreen({ kind: "deploy", team: "B" });
              } else {
                startBattle({ A: p, B: autoDeploy(board, "B", squads.B) });
              }
            } else {
              startBattle({ ...placements, B: p });
            }
          }}
        />
      );

    case "battle":
      return (
        <Battle
          key={battleKey}
          setup={{ board, armies: placements, seed }}
          controllers={controllers}
          onRematch={() => startBattle(placements)}
          onNewGame={() => setScreen({ kind: "build", team: "A" })}
        />
      );
  }
}
