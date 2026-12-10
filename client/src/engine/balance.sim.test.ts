// Balance report, skipped in the normal test run. Run with `pnpm sim`.
import { describe, it } from "vitest";
import { MAPS } from "./maps";
import { simulateMatch, type SimResult } from "./sim";
import { PRESET_SQUADS } from "./squad";

// Node globals without pulling in @types/node for one file.
declare const process: { env: Record<string, string | undefined> };

const SEEDS = Number(process.env.SIM_SEEDS ?? 4);

describe.runIf(process.env.SIM)("balance report", () => {
  it("plays every preset pairing on every map", () => {
    const presets = Object.keys(PRESET_SQUADS);
    const all: (SimResult & { a: string; b: string; map: string })[] = [];
    for (const map of MAPS)
      for (const a of presets)
        for (const b of presets)
          for (let seed = 1; seed <= SEEDS; seed++)
            all.push({ ...simulateMatch(map, PRESET_SQUADS[a], PRESET_SQUADS[b], seed * 7919), a, b, map: map.id });

    const pct = (n: number, d: number) => `${d ? Math.round((100 * n) / d) : 0}%`;
    const quantile = (xs: number[], q: number) => [...xs].sort((x, y) => x - y)[Math.floor(q * (xs.length - 1))];
    const turns = all.map((r) => r.turns);
    const decisions = all.map((r) => r.decisions);
    const lines = [
      `${all.length} matches, ${SEEDS} seeds per pairing per map`,
      `turns: p25 ${quantile(turns, 0.25)} · median ${quantile(turns, 0.5)} · p75 ${quantile(turns, 0.75)} · max ${quantile(turns, 1)}`,
      `decisions (turns actually played): p25 ${quantile(decisions, 0.25)} · median ${quantile(decisions, 0.5)} · p75 ${quantile(decisions, 0.75)}`,
      `draws: ${pct(all.filter((r) => !r.winner).length, all.length)} · first player (Blue) wins: ${pct(all.filter((r) => r.winner === "A").length, all.length)}`,
      "",
      "preset win rate (mirror matches excluded):",
    ];
    for (const p of presets) {
      const games = all.filter((r) => r.a !== r.b && (r.a === p || r.b === p));
      const wins = games.filter((r) => (r.a === p && r.winner === "A") || (r.b === p && r.winner === "B")).length;
      lines.push(`  ${p.padEnd(10)} ${pct(wins, games.length).padStart(4)} of ${games.length}`);
    }
    lines.push("", "median turns by map:");
    for (const map of MAPS) lines.push(`  ${map.id.padEnd(10)} ${quantile(all.filter((r) => r.map === map.id).map((r) => r.turns), 0.5)}`);
    console.log("\n" + lines.join("\n"));
  }, 600_000);
});
