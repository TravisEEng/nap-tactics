import type { Facing } from "../engine";

export const TEAM_COLOR = { A: "#3b82f6", B: "#ef4444" } as const;

/** Screen arrow for a logical facing in the isometric view. */
export const FACING_ARROW: Record<Facing, string> = { N: "↗", E: "↘", S: "↙", W: "↖" };
