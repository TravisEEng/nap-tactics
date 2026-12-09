import { TILE_W, TILE_H, gridToIso, tilePolygonPoints } from "../game/iso";
import type { Pos, Unit } from "../engine";
import { spriteFor } from "../game/sprites";

const SPRITE_RENDER = 64; // render size on screen
const FEET_NUDGE = 10; // pushes sprite down so "feet" sit on tile

const SHADOW_W = TILE_W * 0.45;
const SHADOW_H = TILE_H * 0.25;

type Props = {
  size: number;
  units: Unit[];
  selectedUnitId: string | null;
  reachable: Pos[];
  attackableUnits?: Unit[];
  attackRangeTiles?: Pos[];
  bayonetRangeTiles?: Pos[];
  hoveredUnitId?: string | null;
  onTileClick: (pos: Pos) => void;
  onUnitClick: (unitId: string) => void;
  onUnitHover?: (unitId: string | null) => void;
  shotFeedback?: { targetId: string; result: "hit" | "miss" } | null;
};

export function IsoBoard({
  size,
  units,
  selectedUnitId,
  reachable = [],
  attackableUnits = [],
  attackRangeTiles = [],
  bayonetRangeTiles = [],
  hoveredUnitId = null,
  onTileClick,
  onUnitClick,
  onUnitHover,
  shotFeedback,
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
  const attackableSet = new Set(attackableUnits.map((u) => u.id));
  const attackRangeSet = new Set(attackRangeTiles.map((p) => `${p.x},${p.y}`));
  const bayonetRangeSet = new Set(bayonetRangeTiles.map((p) => `${p.x},${p.y}`));
  const flashTargetId = shotFeedback?.targetId ?? null;
  const flashResult = shotFeedback?.result ?? null;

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
            const isAttackRange = attackRangeSet.has(key);
            const isBayonetRange = bayonetRangeSet.has(key);

            return (
              <polygon
                key={key}
                points={tilePolygonPoints(cx, cy)}
                onClick={() => onTileClick({ x, y })}
                style={{ cursor: "pointer" }}
                fill={
                  isReachable
                    ? "rgba(80, 200, 255, 0.20)"
                    : isAttackRange
                    ? "rgba(255, 150, 50, 0.15)"
                    : isBayonetRange
                    ? "rgba(255, 100, 100, 0.15)"
                    : "rgba(255,255,255,0.06)"
                }
                stroke={
                  isReachable
                    ? "rgba(80, 200, 255, 0.85)"
                    : isAttackRange
                    ? "rgba(255, 150, 50, 0.7)"
                    : isBayonetRange
                    ? "rgba(255, 100, 100, 0.7)"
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
            const isAttackable = attackableSet.has(u.id);
            const isHovered = u.id === hoveredUnitId;
            const isPanicking = u.panicState !== "none";

            const imgX = cx - SPRITE_RENDER / 2;
            const imgY = cy - SPRITE_RENDER + FEET_NUDGE;

            return (
              <g
                key={u.id}
                onClick={(e) => {
                  e.stopPropagation(); // clicking unit shouldn't click tile
                  onUnitClick(u.id);
                }}
                onMouseEnter={() => onUnitHover?.(u.id)}
                onMouseLeave={() => onUnitHover?.(null)}
                style={{ cursor: "pointer" }}
              >
                {/* hover highlight for attackable enemies */}
                {isHovered && isAttackable && !isSelected && (
                  <ellipse
                    cx={cx}
                    cy={cy + 6}
                    rx={SHADOW_W * 0.8}
                    ry={SHADOW_H * 0.8}
                    fill="rgba(255, 200, 100, 0.25)"
                    stroke="rgba(255, 200, 100, 1)"
                    strokeWidth={2}
                  />
                )}
                {/* attackable ring */}
                {isAttackable && !isSelected && (
                  <ellipse
                    cx={cx}
                    cy={cy + 6}
                    rx={SHADOW_W * 0.7}
                    ry={SHADOW_H * 0.7}
                    fill="rgba(255, 100, 100, 0.15)"
                    stroke="rgba(255, 100, 100, 0.8)"
                    strokeWidth={1.5}
                  />
                )}

                {/* panic indicator */}
                {isPanicking && (
                  <ellipse
                    cx={cx}
                    cy={cy + 6}
                    rx={SHADOW_W * 0.75}
                    ry={SHADOW_H * 0.75}
                    fill="rgba(255, 0, 0, 0.2)"
                    stroke="rgba(255, 0, 0, 0.9)"
                    strokeWidth={2}
                    strokeDasharray="4,4"
                  />
                )}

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

                {/* hit/miss flash overlay */}
                {u.id === flashTargetId && flashResult === "hit" && (
                  <polygon
                    points={tilePolygonPoints(cx, cy)}
                    fill="rgba(255,0,0,0.75)"
                    stroke="rgba(255,0,0,0.9)"
                    strokeWidth={2}
                  />
                )}
                {u.id === flashTargetId && flashResult === "miss" && (
                  <polygon
                    points={tilePolygonPoints(cx, cy)}
                    fill="rgba(255,255,0,0.75)"
                    stroke="rgba(255,255,0,0.9)"
                    strokeWidth={2}
                  />
                )}

                {/* sprite */}
                <image
                  href={spriteFor(u)}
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