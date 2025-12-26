import { useEffect, useState, useMemo } from "react";
import { IsoBoard } from "./components/IsoBoard";
import { BottomPanel } from "./components/BottomPanel";
import { TEST_UNITS } from "./game/units";
import { reachableTiles } from "./game/movement";
import type { Unit } from "./game/units";
import type { Pos } from "./game/grid";
import { equalsPos } from "./game/grid";
import "./styles/layout.css";

export default function App() {
  const [apiStatus, setApiStatus] = useState<"loading" | "ok" | "error">(
    "loading",
  );
  const [units, setUnits] = useState<Unit[]>(TEST_UNITS);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);

  // Compute reachable tiles when a unit is selected
  const reachable = useMemo(() => {
    if (selectedUnitId === null) return [];
    const unit = units.find((u) => u.id === selectedUnitId);
    if (!unit) return [];
    return reachableTiles(unit, 10, units);
  }, [selectedUnitId, units]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/health`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => setApiStatus("ok"))
      .catch(() => setApiStatus("error"));
  }, []);

  const handleUnitClick = (unitId: string) => {
    // Toggle selection: if same unit clicked, deselect; otherwise select
    setSelectedUnitId(selectedUnitId === unitId ? null : unitId);
  };

  const handleTileClick = (pos: Pos) => {
    if (selectedUnitId === null) {
      // No unit selected, do nothing
      return;
    }

    // Check if the clicked tile is reachable
    const isReachable = reachable.some((r) => equalsPos(r, pos));
    if (!isReachable) {
      // Not reachable, do nothing (or could clear selection)
      return;
    }

    // Move the unit to the clicked position
    setUnits((prevUnits) =>
      prevUnits.map((u) =>
        u.id === selectedUnitId ? { ...u, x: pos.x, y: pos.y } : u,
      ),
    );
    // Keep the unit selected after moving
  };

  const handleClearSelection = () => {
    setSelectedUnitId(null);
  };

  return (
    <div style={{ minHeight: "100dvh", background: "#111" }}>
      <div style={{ padding: 12, color: "white", fontFamily: "system-ui" }}>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Nap Tactics</div>
        <div style={{ opacity: 0.8 }}>API: {apiStatus}</div>
      </div>

      <div className="appMain">
        <div className="boardArea">
          <IsoBoard
            size={10}
            units={units}
            selectedUnitId={selectedUnitId}
            reachable={reachable}
            onTileClick={handleTileClick}
            onUnitClick={handleUnitClick}
          />
        </div>

        <div className="sidePanel">
          <div style={{ opacity: 0.7 }}>Chat / Info (placeholder)</div>
        </div>
      </div>

      <BottomPanel
        selectedUnitId={selectedUnitId}
        units={units}
        onClear={handleClearSelection}
      />
    </div>
  );
}
