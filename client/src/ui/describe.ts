// Turns engine events into plain-English log lines that explain every roll.

import { getAbility, getDef, type GameEvent, type TeamId, type Unit } from "../engine";

export const TEAM_NAME: Record<TeamId, string> = { A: "Blue", B: "Red" };

export type LogLine = { id: number; text: string; kind: "turn" | "hit" | "block" | "heal" | "kill" | "info" };

/** Unit label stays valid after the unit dies, so look it up in the pre-command state. */
export function unitLabel(u: Unit): string {
  return `${TEAM_NAME[u.team]} ${getDef(u.defId).name} (${u.id})`;
}

function heightNote(diff: number): string {
  if (diff > 0) return `, +${diff} high ground +${Math.min(diff, 3) * 10}% dmg`;
  if (diff < 0) return `, ${diff} low ground −${Math.min(-diff, 3) * 10}% dmg`;
  return "";
}

const FACING_NAME = { N: "↗ NE", E: "↘ SE", S: "↙ SW", W: "↖ NW" } as const;

export function describe(event: GameEvent, lookup: (id: string) => Unit | undefined): Omit<LogLine, "id"> | null {
  const name = (id: string) => {
    const u = lookup(id);
    return u ? unitLabel(u) : id;
  };
  switch (event.type) {
    case "turnStarted":
      return { kind: "turn", text: `— Turn ${event.turn}: ${TEAM_NAME[event.team]} —` };
    case "passed":
      return { kind: "info", text: event.auto ? `${TEAM_NAME[event.team]} has no ready units and passes.` : `${TEAM_NAME[event.team]} passes.` };
    case "moved":
      return { kind: "info", text: `${name(event.unitId)} moves ${event.path.length} tile${event.path.length === 1 ? "" : "s"}.` };
    case "attacked": {
      const attacker = lookup(event.attackerId);
      const ability = attacker ? getAbility(attacker.defId, event.abilityId)?.name : event.abilityId;
      const why = `${event.direction.toUpperCase()} attack, block ${event.blockChance}%${heightNote(event.heightDiff)}`;
      if (event.blocked)
        return { kind: "block", text: `${name(event.attackerId)} ${ability} → ${name(event.targetId)}: ${why}. Rolled ${event.roll} → BLOCKED.` };
      const rollNote = event.blockChance > 0 ? ` Rolled ${event.roll} → hit` : " Can't be blocked → hit";
      return {
        kind: "hit",
        text: `${name(event.attackerId)} ${ability} → ${name(event.targetId)}: ${why}.${rollNote} for ${event.damage} (${event.hp} HP left).`,
      };
    }
    case "healed":
      return { kind: "heal", text: `${name(event.unitId)} mends ${name(event.targetId)} for ${event.amount} (${event.hp} HP).` };
    case "died":
      return { kind: "kill", text: `${name(event.unitId)} is destroyed!` };
    case "activationEnded":
      return {
        kind: "info",
        text: `${name(event.unitId)} faces ${FACING_NAME[event.facing]} and recovers for ${event.recovery} turn${event.recovery === 1 ? "" : "s"}.`,
      };
    case "gameOver":
      return {
        kind: "turn",
        text: event.result.winner ? `${TEAM_NAME[event.result.winner]} wins!` : "Draw — turn limit reached.",
      };
    case "activationStarted":
      return null;
  }
}
