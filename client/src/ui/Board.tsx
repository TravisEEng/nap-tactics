import { useLayoutEffect, useRef, useState } from "react";
import { FACING_ARROW, TEAM_COLOR } from "./theme";
import {
  FACINGS,
  getDef,
  posKey,
  tileAt,
  type Board as BoardData,
  type Facing,
  type Pos,
  type Unit,
} from "../engine";

// Isometric projection of the square grid. Logical +x goes down-right on
// screen, +y goes down-left, and each height level lifts a tile by HZ px.
const TW = 64;
const TH = 32;
const HZ = 14;
const BASE = 8;
const ZOOMS = [1, 1.5, 2.2];

export type Highlight =
  | "move"
  | "range"
  | "target"
  | "heal"
  | "deploy"
  | "selected"
  | "pending"
  | "blocked";

export type Flash = {
  pos: Pos;
  text: string;
  kind: "hit" | "block" | "heal" | "kill";
};

type Props = {
  board: BoardData;
  units: Unit[];
  highlights: Map<string, Highlight>;
  selectedId?: string | null;
  activeId?: string | null;
  facingPickerFor?: Unit | null;
  flash?: Flash | null;
  onTile: (p: Pos) => void;
  onFacing?: (f: Facing) => void;
};

const FACING_SCREEN: Record<Facing, { x: number; y: number }> = {
  N: { x: TW / 2, y: -TH / 2 },
  E: { x: TW / 2, y: TH / 2 },
  S: { x: -TW / 2, y: TH / 2 },
  W: { x: -TW / 2, y: -TH / 2 },
};

const HIGHLIGHT_STYLE: Record<Highlight, { fill: string; stroke?: string }> = {
  move: { fill: "rgba(56,189,248,0.45)", stroke: "#7dd3fc" },
  range: { fill: "rgba(248,113,113,0.18)" },
  target: { fill: "rgba(239,68,68,0.55)", stroke: "#fecaca" },
  heal: { fill: "rgba(74,222,128,0.5)", stroke: "#bbf7d0" },
  deploy: { fill: "rgba(250,204,21,0.25)", stroke: "rgba(250,204,21,0.6)" },
  selected: { fill: "rgba(255,255,255,0.25)", stroke: "#fff" },
  pending: { fill: "rgba(239,68,68,0.8)", stroke: "#fff" },
  blocked: { fill: "rgba(148,163,184,0.35)", stroke: "#94a3b8" },
};

function tileColor(
  terrain: string,
  height: number,
): { top: string; left: string; right: string } {
  if (terrain === "water")
    return { top: "#2563eb", left: "#1e3a8a", right: "#1e40af" };
  if (terrain === "rock")
    return { top: "#78716c", left: "#44403c", right: "#57534e" };
  const g = [
    ["#4d7c2f", "#2f4d1c", "#3a5f22"],
    ["#5a8a36", "#344f1f", "#416a26"],
    ["#6b9a3f", "#3b5723", "#49742b"],
    ["#7ba84a", "#425f27", "#527e30"],
    ["#8ab554", "#49672b", "#5a8834"],
  ][Math.min(height, 4)];
  return { top: g[0], left: g[1], right: g[2] };
}

export function Board({
  board,
  units,
  highlights,
  selectedId,
  activeId,
  facingPickerFor,
  flash,
  onTile,
  onFacing,
}: Props) {
  const project = (x: number, y: number, h: number) => ({
    x: ((x - y) * TW) / 2,
    y: ((x + y) * TH) / 2 - h * HZ,
  });
  const hAt = (p: Pos) => tileAt(board, p).height;

  const minX = (-(board.height - 1) * TW) / 2 - TW / 2;
  const maxX = ((board.width - 1) * TW) / 2 + TW / 2;
  const minY = -4 * HZ - TH / 2 - 60;
  const maxY = ((board.width + board.height - 2) * TH) / 2 + TH / 2 + BASE + 4;

  const [zoomIndex, setZoomIndex] = useState(0);
  const zoom = ZOOMS[zoomIndex];
  const scrollRef = useRef<HTMLDivElement>(null);
  const focusUnit = units.find(
    (u) => u.id === (facingPickerFor?.id ?? activeId ?? selectedId),
  );
  const focus = focusUnit ? { x: focusUnit.x, y: focusUnit.y } : null;
  const focusKey = focus ? posKey(focus) : "";

  // When zoomed in, keep the unit being played on screen: centre on it after a
  // zoom change, and scroll to it when it is off screen (e.g. the AI's turn).
  const lastZoom = useRef(zoom);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const zoomChanged = lastZoom.current !== zoom;
    lastZoom.current = zoom;
    if (zoom === 1) return;
    const target = focus ?? {
      x: (board.width - 1) / 2,
      y: (board.height - 1) / 2,
    };
    const c = project(target.x, target.y, hAt(target));
    const px = ((c.x - minX) / (maxX - minX)) * el.scrollWidth;
    const py = ((c.y - minY) / (maxY - minY)) * el.scrollHeight;
    const visible =
      px > el.scrollLeft + 40 &&
      px < el.scrollLeft + el.clientWidth - 40 &&
      py > el.scrollTop + 40 &&
      py < el.scrollTop + el.clientHeight - 40;
    if (zoomChanged || !visible)
      el.scrollTo({
        left: px - el.clientWidth / 2,
        top: py - el.clientHeight / 2,
        behavior: zoomChanged ? "auto" : "smooth",
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, focusKey]);

  const unitByKey = new Map(units.map((u) => [posKey(u), u]));
  const order: Pos[] = [];
  for (let s = 0; s < board.width + board.height - 1; s++)
    for (let x = 0; x < board.width; x++) {
      const y = s - x;
      if (y >= 0 && y < board.height) order.push({ x, y });
    }

  return (
    <>
      <div
        className={`board-scroll${zoom > 1 ? " zoomed" : ""}`}
        ref={scrollRef}
      >
        <svg
          className="board"
          style={
            zoom > 1
              ? { width: `${zoom * 100}%`, maxHeight: "none" }
              : undefined
          }
          viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Battlefield"
        >
          {order.map((p) => {
            const tile = tileAt(board, p);
            const c = project(p.x, p.y, tile.height);
            const depth = tile.height * HZ + BASE;
            const col = tileColor(tile.terrain, tile.height);
            const hl = highlights.get(posKey(p));
            const style = hl ? HIGHLIGHT_STYLE[hl] : null;
            const top = `${c.x},${c.y - TH / 2} ${c.x + TW / 2},${c.y} ${c.x},${c.y + TH / 2} ${c.x - TW / 2},${c.y}`;
            const unit = unitByKey.get(posKey(p));
            return (
              <g key={posKey(p)}>
                <g
                  onClick={() => onTile(p)}
                  className="tile"
                  data-tile={posKey(p)}
                >
                  <polygon
                    points={`${c.x - TW / 2},${c.y} ${c.x},${c.y + TH / 2} ${c.x},${c.y + TH / 2 + depth} ${c.x - TW / 2},${c.y + depth}`}
                    fill={col.left}
                  />
                  <polygon
                    points={`${c.x + TW / 2},${c.y} ${c.x},${c.y + TH / 2} ${c.x},${c.y + TH / 2 + depth} ${c.x + TW / 2},${c.y + depth}`}
                    fill={col.right}
                  />
                  <polygon
                    points={top}
                    fill={col.top}
                    stroke="rgba(0,0,0,0.25)"
                    strokeWidth={1}
                  />
                  {tile.terrain === "rock" && (
                    <polygon
                      points={`${c.x - 14},${c.y + 2} ${c.x - 4},${c.y - 16} ${c.x + 6},${c.y - 4} ${c.x + 14},${c.y + 3}`}
                      fill="#a8a29e"
                    />
                  )}
                  {style && (
                    <polygon
                      points={top}
                      fill={style.fill}
                      stroke={style.stroke ?? "none"}
                      strokeWidth={1.5}
                    />
                  )}
                </g>
                {unit && (
                  <UnitToken
                    unit={unit}
                    cx={c.x}
                    cy={c.y}
                    selected={unit.id === selectedId}
                    active={unit.id === activeId}
                    onClick={() => onTile(p)}
                  />
                )}
              </g>
            );
          })}

          {facingPickerFor &&
            onFacing &&
            FACINGS.map((f) => {
              const c = project(
                facingPickerFor.x,
                facingPickerFor.y,
                hAt(facingPickerFor),
              );
              const v = FACING_SCREEN[f];
              // Sit on the edge of the unit's own tile, so neighbours stay visible.
              const bx = c.x + v.x * 0.72;
              const by = c.y + v.y * 0.72;
              return (
                <g
                  key={f}
                  className="facing-btn"
                  data-facing={f}
                  onClick={() => onFacing(f)}
                  opacity={0.92}
                >
                  <circle
                    cx={bx}
                    cy={by}
                    r={12}
                    fill="#facc15"
                    stroke="#111"
                    strokeWidth={1.5}
                  />
                  <text
                    x={bx}
                    y={by + 5}
                    textAnchor="middle"
                    fontSize={14}
                    fontWeight={700}
                    fill="#111"
                  >
                    {FACING_ARROW[f]}
                  </text>
                </g>
              );
            })}

          {flash && (
            <FlashText flash={flash} project={project} h={hAt(flash.pos)} />
          )}
        </svg>
      </div>
      <div className="zoom-ctl">
        <button
          aria-label="Zoom out"
          disabled={zoomIndex === 0}
          onClick={() => setZoomIndex(zoomIndex - 1)}
        >
          −
        </button>
        <button
          aria-label="Zoom in"
          disabled={zoomIndex === ZOOMS.length - 1}
          onClick={() => setZoomIndex(zoomIndex + 1)}
        >
          +
        </button>
      </div>
    </>
  );
}

function UnitToken({
  unit,
  cx,
  cy,
  selected,
  active,
  onClick,
}: {
  unit: Unit;
  cx: number;
  cy: number;
  selected: boolean;
  active: boolean;
  onClick: () => void;
}) {
  const def = getDef(unit.defId);
  const color = TEAM_COLOR[unit.team];
  const v = FACING_SCREEN[unit.facing];
  const tip = { x: cx + v.x * 0.62, y: cy + v.y * 0.62 };
  const perp = { x: -v.y * 0.35, y: v.x * 0.35 };
  const base = { x: cx + v.x * 0.3, y: cy + v.y * 0.3 };
  const hpFrac = unit.hp / def.maxHp;
  const recovering = unit.recovery > 0;
  const bodyH = 30;

  return (
    <g
      className="unit"
      data-unit={unit.id}
      onClick={onClick}
      opacity={recovering ? 0.72 : 1}
    >
      <ellipse cx={cx} cy={cy} rx={20} ry={9} fill="rgba(0,0,0,0.35)" />
      {/* facing wedge on the ground */}
      <polygon
        points={`${tip.x},${tip.y} ${base.x + perp.x},${base.y + perp.y} ${base.x - perp.x},${base.y - perp.y}`}
        fill="#fde047"
        stroke="#111"
        strokeWidth={1}
      />
      {(selected || active) && (
        <ellipse
          cx={cx}
          cy={cy}
          rx={23}
          ry={11}
          fill="none"
          stroke={active ? "#facc15" : "#fff"}
          strokeWidth={2.5}
        />
      )}
      <rect
        x={cx - 13}
        y={cy - bodyH}
        width={26}
        height={bodyH}
        rx={8}
        fill={color}
        stroke="#111"
        strokeWidth={1.5}
      />
      <text
        x={cx}
        y={cy - bodyH / 2 + 5}
        textAnchor="middle"
        fontSize={13}
        fontWeight={800}
        fill="#fff"
      >
        {def.short}
      </text>
      {/* hp bar */}
      <rect x={cx - 16} y={cy - bodyH - 9} width={32} height={5} fill="#111" />
      <rect
        x={cx - 16}
        y={cy - bodyH - 9}
        width={32 * hpFrac}
        height={5}
        fill={hpFrac > 0.5 ? "#4ade80" : hpFrac > 0.25 ? "#facc15" : "#f87171"}
      />
      {recovering && (
        <g>
          <circle
            cx={cx + 15}
            cy={cy - bodyH}
            r={8}
            fill="#111"
            stroke="#fff"
            strokeWidth={1}
          />
          <text
            x={cx + 15}
            y={cy - bodyH + 4}
            textAnchor="middle"
            fontSize={11}
            fontWeight={700}
            fill="#fff"
          >
            {unit.recovery}
          </text>
        </g>
      )}
    </g>
  );
}

function FlashText({
  flash,
  project,
  h,
}: {
  flash: Flash;
  project: (x: number, y: number, h: number) => { x: number; y: number };
  h: number;
}) {
  const c = project(flash.pos.x, flash.pos.y, h);
  const color = {
    hit: "#fca5a5",
    block: "#e5e7eb",
    heal: "#86efac",
    kill: "#fde047",
  }[flash.kind];
  return (
    <text
      key={`${flash.pos.x},${flash.pos.y},${flash.text}`}
      className="flash"
      x={c.x}
      y={c.y - 48}
      textAnchor="middle"
      fontSize={18}
      fontWeight={900}
      fill={color}
      stroke="#111"
      strokeWidth={4}
      paintOrder="stroke"
    >
      {flash.text}
    </text>
  );
}
