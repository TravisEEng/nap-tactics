import type { LogEntry } from "../game/log";
import type { Unit } from "../game/units";
import { useMemo } from "react";

type Props = {
  logs: LogEntry[];
  units: Unit[];
};

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function moraleColor(morale: number) {
  // green (high) -> yellow (mid) -> red (low)
  const p = Math.max(0, Math.min(100, morale)) / 100;
  const r = Math.round(Math.min(1, 2 * (1 - p)) * 255);
  const g = Math.round(Math.min(1, 2 * p) * 200 + Math.max(0, (p - 0.5) * 55));
  return `rgb(${r}, ${g}, 40)`;
}

export function LogDisplay({ logs, units }: Props) {
  const nameOrder = useMemo(() => units.map((u) => u.name).sort((a, b) => b.length - a.length), [units]);
  return (
    <div
      style={{
        marginTop: 16,
        padding: 12,
        background: "rgba(0,0,0,0.3)",
        borderRadius: 8,
        maxHeight: 300,
        overflowY: "auto",
        fontFamily: "system-ui",
      }}
    >
      <div
        style={{
          fontSize: 14,
          fontWeight: 600,
          marginBottom: 8,
          color: "white",
        }}
      >
        Battle Log
      </div>
      {logs.length === 0 ? (
        <div style={{ fontSize: 12, opacity: 0.6, color: "white" }}>
          No actions yet...
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {logs
            .slice()
            .reverse()
            .map((log, idx) => {
              const baseStyle: React.CSSProperties = {
                fontSize: 12,
                color: "white",
                opacity: 0.95,
                padding: 6,
                background: "rgba(255,255,255,0.03)",
                borderRadius: 4,
              };

              // Highlight container based on hit/miss
              if (log.meta && (log.meta.result === "hit" || log.meta.result === "miss")) {
                baseStyle.background = log.meta.result === "hit" ? "rgba(50,200,50,0.08)" : "rgba(230,200,50,0.10)";
              }

              // Render text: if it's a string, replace unit names and morale percentages
              const renderContent = () => {
                if (typeof log.text !== "string") return log.text;
                let html = escapeHtml(log.text);

                // Replace unit names with colored spans
                for (const name of nameOrder) {
                  const u = units.find((x) => x.name === name);
                  if (!u) continue;
                  const color = u.team === "A" ? "#4A9EFF" : "#FF6B6B";
                  const re = new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g");
                  html = html.replace(re, `<span style=\"color:${color};font-weight:600;\">${escapeHtml(name)}</span>`);
                }

                // If morale meta is present, highlight the percentage accordingly
                if (log.meta && log.meta.type === "morale" && typeof log.meta.morale === "number") {
                  const m = log.meta.morale;
                  const color = moraleColor(m);
                  const reNum = new RegExp(`${log.meta.morale}%`);
                  html = html.replace(reNum, `<span style=\"color:${color};font-weight:700;\">${log.meta.morale}%</span>`);
                }

                return <span dangerouslySetInnerHTML={{ __html: html }} />;
              };

              return (
                <div key={idx} style={baseStyle}>
                  <span style={{ opacity: 0.6 }}>Turn {log.turn}: </span>
                  {renderContent()}
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

