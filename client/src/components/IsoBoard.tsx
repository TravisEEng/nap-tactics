import { TILE_W, TILE_H, gridToIso, tilePolygonPoints } from "../game/iso";
import type { Unit } from "../game/units";
import type { Pos } from "../game/grid";

const SPRITE_RENDER = 64; // render size on screen
const FEET_NUDGE = 10; // pushes sprite down so "feet" sit on tile

const SHADOW_W = TILE_W * 0.45;
const SHADOW_H = TILE_H * 0.25;

type Props = {
  size: number;
  units: Unit[];
  selectedUnitId: string | null;
  reachable: Pos[];
  onTileClick: (pos: Pos) => void;
  onUnitClick: (unitId: string) => void;
};

export function IsoBoard({
  size,
  units,
  selectedUnitId,
  reachable = [],
  onTileClick,
  onUnitClick,
}: Props) {
  // board bounds for centering
  const corners = [
    gridToIso(0, 0),
    gridToIso(size - 1, 0),
    gridToIso(0, size - 1),
    gridToIso(size - 1, size - 1),
  ];

  const minX = Math.min(...corners.map((p) => p.x)) - TILE_W / 2;
  const maxX = Math.max(...corners.map((p) => p.x)) + TILE_W / 2;
  const minY = Math.min(...corners.map((p) => p.y)) - TILE_H / 2;
  const maxY = Math.max(...corners.map((p) => p.y)) + TILE_H / 2;

  const width = maxX - minX;
  const height = maxY - minY;
  const offsetX = -minX;
  const offsetY = -minY;

  // quick lookup for reachable tiles
  const reachableSet = new Set(reachable.map((p) => `${p.x},${p.y}`));

  return (
    <div style={{ width: "100%", height: "100%", touchAction: "manipulation" }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ width: "100%", height: "100%", display: "block" }}
      >
        {/* tiles */}
        {Array.from({ length: size }).map((_, y) =>
          Array.from({ length: size }).map((__, x) => {
            const p = gridToIso(x, y);
            const cx = p.x + offsetX;
            const cy = p.y + offsetY;

            const key = `${x},${y}`;
            const isReachable = reachableSet.has(key);

            return (
              <polygon
                key={key}
                points={tilePolygonPoints(cx, cy)}
                onClick={() => onTileClick({ x, y })}
                style={{ cursor: "pointer" }}
                fill={
                  isReachable
                    ? "rgba(80, 200, 255, 0.20)"
                    : "rgba(255,255,255,0.06)"
                }
                stroke={
                  isReachable
                    ? "rgba(80, 200, 255, 0.85)"
                    : "rgba(255,255,255,0.25)"
                }
                strokeWidth={1}
              />
            );
          })
        )}

        {/* units (draw order back-to-front) */}
        {units
          .slice()
          .sort((a, b) => a.x + a.y - (b.x + b.y))
          .map((u) => {
            const p = gridToIso(u.x, u.y);
            const cx = p.x + offsetX;
            const cy = p.y + offsetY;

            const isSelected = u.id === selectedUnitId;

            const imgX = cx - SPRITE_RENDER / 2;
            const imgY = cy - SPRITE_RENDER + FEET_NUDGE;

            return (
              <g
                key={u.id}
                onClick={(e) => {
                  e.stopPropagation(); // clicking unit shouldn't click tile
                  onUnitClick(u.id);
                }}
                style={{ cursor: "pointer" }}
              >
                {/* selection ring */}
                {isSelected && (
                  <ellipse
                    cx={cx}
                    cy={cy + 6}
                    rx={SHADOW_W * 0.65}
                    ry={SHADOW_H * 0.65}
                    fill="rgba(255,255,255,0.10)"
                    stroke="rgba(255,255,255,0.8)"
                    strokeWidth={1}
                  />
                )}

                {/* shadow */}
                <ellipse
                  cx={cx}
                  cy={cy + 5}
                  rx={SHADOW_W / 2}
                  ry={SHADOW_H / 2}
                  fill="rgba(0,0,0,0.35)"
                />

                {/* sprite */}
                <image
                  href={u.spriteUrl}
                  x={imgX}
                  y={imgY}
                  width={SPRITE_RENDER}
                  height={SPRITE_RENDER}
                  preserveAspectRatio="xMidYMid meet"
                  style={{ pointerEvents: "none" }}
                />
              </g>
            );
          })}
      </svg>
    </div>
  );
}