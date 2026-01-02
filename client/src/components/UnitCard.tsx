import type { Unit } from "../game/units";

type Props = {
  unit: Unit | null;
  actionMode?: "none" | "shoot" | "bayonet";
  onActionModeChange?: (mode: "none" | "shoot" | "bayonet") => void;
  attackableUnits?: Unit[];
  canAct?: boolean;
};

export function UnitCard({
  unit,
  actionMode = "none",
  onActionModeChange,
  attackableUnits = [],
  canAct = false,
}: Props) {
  if (!unit) {
    return (
      <div
        style={{
          padding: 16,
          background: "rgba(255,255,255,0.05)",
          borderRadius: 8,
          border: "1px solid rgba(255,255,255,0.1)",
          color: "white",
          fontFamily: "system-ui",
        }}
      >
        <div style={{ opacity: 0.6, fontSize: 14 }}>
          Select a unit to view details
        </div>
      </div>
    );
  }

  const hpPercent = (unit.hp / unit.maxHp) * 100;
  const moralePercent = unit.morale;
  const isPanicking = unit.panicState !== "none";

  return (
    <div
      style={{
        padding: 16,
        background: "rgba(255,255,255,0.05)",
        borderRadius: 8,
        border: "1px solid rgba(255,255,255,0.1)",
        color: "white",
        fontFamily: "system-ui",
      }}
    >
      <div
        style={{
          fontSize: 18,
          fontWeight: 700,
          marginBottom: 12,
          color: unit.team === "A" ? "#4A9EFF" : "#FF6B6B",
        }}
      >
        {unit.name}
        {isPanicking && (
          <span style={{ fontSize: 12, color: "#FF6B6B", marginLeft: 8 }}>
            [PANIC]
          </span>
        )}
      </div>

      <div style={{ fontSize: 12, opacity: 0.7, marginBottom: 16 }}>
        Unit ID: {unit.id} | Team {unit.team}
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 8,
          fontSize: 14,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ opacity: 0.8 }}>Position:</span>
          <span style={{ fontWeight: 600 }}>
            ({unit.x}, {unit.y})
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ opacity: 0.8 }}>HP:</span>
          <span style={{ fontWeight: 600 }}>
            {unit.hp}/{unit.maxHp} ({Math.round(hpPercent)}%)
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ opacity: 0.8 }}>Morale:</span>
          <span
            style={{
              fontWeight: 600,
              color: moralePercent > 70 ? "#4CAF50" : moralePercent > 40 ? "#FFA726" : "#F44336",
            }}
          >
            {unit.morale}%
          </span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ opacity: 0.8 }}>Ammo:</span>
          <span style={{ fontWeight: 600 }}>{unit.ammo}</span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ opacity: 0.8 }}>Movement Points:</span>
          <span style={{ fontWeight: 600 }}>{unit.mp}</span>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ opacity: 0.8 }}>Melee Prowess:</span>
          <span style={{ fontWeight: 600 }}>{unit.meleeProwess}</span>
        </div>
      </div>

      {canAct && unit.type === "infantry" && (
        <div
          style={{
            marginTop: 16,
            padding: 12,
            background: "rgba(0,0,0,0.3)",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          <div style={{ marginBottom: 8, fontWeight: 600 }}>Actions</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            {unit.ammo > 0 && (
              <button
                onClick={() => onActionModeChange?.("shoot")}
                style={{
                  padding: "6px 12px",
                  fontSize: 12,
                  background: actionMode === "shoot" ? "#4A9EFF" : "rgba(74, 158, 255, 0.3)",
                  color: "white",
                  border: actionMode === "shoot" ? "2px solid #4A9EFF" : "1px solid rgba(74, 158, 255, 0.5)",
                  borderRadius: 4,
                  cursor: "pointer",
                  fontWeight: actionMode === "shoot" ? 600 : 400,
                }}
              >
                Shoot
              </button>
            )}
            <button
              onClick={() => onActionModeChange?.("bayonet")}
              style={{
                padding: "6px 12px",
                fontSize: 12,
                background: actionMode === "bayonet" ? "#F44336" : "rgba(244, 67, 54, 0.3)",
                color: "white",
                border: actionMode === "bayonet" ? "2px solid #F44336" : "1px solid rgba(244, 67, 54, 0.5)",
                borderRadius: 4,
                cursor: "pointer",
                fontWeight: actionMode === "bayonet" ? 600 : 400,
              }}
            >
              Bayonet
            </button>
            {actionMode !== "none" && (
              <button
                onClick={() => onActionModeChange?.("none")}
                style={{
                  padding: "6px 12px",
                  fontSize: 12,
                  background: "rgba(255,255,255,0.1)",
                  color: "white",
                  border: "1px solid rgba(255,255,255,0.3)",
                  borderRadius: 4,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            )}
          </div>
          {actionMode === "shoot" && attackableUnits.length > 0 && (
            <div style={{ fontSize: 11, opacity: 0.8, marginTop: 8 }}>
              Click an enemy unit to shoot
            </div>
          )}
          {actionMode === "bayonet" && (
            <div style={{ fontSize: 11, opacity: 0.8, marginTop: 8 }}>
              Click an enemy within 2 squares to bayonet charge
            </div>
          )}
          {attackableUnits.length === 0 && actionMode === "none" && (
            <div style={{ opacity: 0.6, fontSize: 11 }}>
              No enemies in range
            </div>
          )}
        </div>
      )}

      <div
        style={{
          marginTop: 16,
          padding: 12,
          background: "rgba(0,0,0,0.3)",
          borderRadius: 6,
          fontSize: 12,
          opacity: 0.8,
        }}
      >
        <div style={{ marginBottom: 4 }}>Status</div>
        <div>
          {isPanicking
            ? `Panicking: ${unit.panicState}`
            : "Ready for orders"}
        </div>
      </div>
    </div>
  );
}

