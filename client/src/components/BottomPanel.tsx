import type { Unit } from "../game/units";

type Props = {
  selectedUnitId: string | null;
  units: Unit[];
  onClear: () => void;
};

export function BottomPanel({ selectedUnitId, units, onClear }: Props) {
  const selectedUnit = selectedUnitId
    ? units.find((u) => u.id === selectedUnitId)
    : null;

  return (
    <div
      style={{
        position: "sticky",
        bottom: 0,
        padding: 12,
        background: "rgba(0,0,0,0.85)",
        color: "white",
        fontFamily: "system-ui",
      }}
    >
      <div
        style={{ display: "flex", justifyContent: "space-between", gap: 12 }}
      >
        <div style={{ fontSize: 16 }}>
          {selectedUnit
            ? `Selected: ${selectedUnit.id} at (${selectedUnit.x}, ${selectedUnit.y}) - MP: ${selectedUnit.mp}`
            : "Click a unit to select"}
        </div>
        <button
          onClick={onClear}
          disabled={!selectedUnitId}
          style={{
            padding: "10px 12px",
            fontSize: 14,
            borderRadius: 10,
          }}
        >
          Clear
        </button>
      </div>
    </div>
  );
}
