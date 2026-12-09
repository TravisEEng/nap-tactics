import type { GameEvent, Unit } from "../engine";
import {
  generateBayonetChargeLog,
  generateBayonetFightLog,
  generateBayonetRetreatLog,
  generateBayonetWinLog,
  generateFireAtLog,
  generateHitLog,
  generateMissLog,
  generateMoraleHitHardLog,
  generateMoraleHitLog,
  generateMoraleRecoverLog,
  generateMovementLog,
  generatePanicFireLog,
  generatePanicLog,
  generatePanicRetreatLog,
} from "./log";

// Turns engine events into battle-log lines. Presentation only: the flavor
// text is chosen with Math.random, which is fine here because the outcome has
// already been decided by the engine.

export type Line = { text: string; meta?: Record<string, unknown> };

type Lookup = (unitId: string) => Unit | undefined;

export function narrate(ev: GameEvent, unit: Lookup, debug: boolean): Line[] {
  const name = (id: string) => unit(id)?.name ?? id;
  switch (ev.type) {
    case "moved": {
      const u = unit(ev.unitId);
      return [{ text: generateMovementLog(name(ev.unitId), u?.type ?? "infantry", ev.steps) }];
    }
    case "held":
      return [{ text: `${name(ev.unitId)} holds position.` }];
    case "fired": {
      const lines: Line[] = [
        {
          text: ev.panicked
            ? generatePanicFireLog(name(ev.attackerId), name(ev.targetId))
            : generateFireAtLog(name(ev.attackerId), name(ev.targetId)),
          meta: { type: "fire" },
        },
      ];
      if (debug) {
        lines.push({
          text: `[DEBUG] distance=${ev.distance}, accuracy=${ev.accuracy.toFixed(1)}%, roll=${ev.roll.toFixed(1)} → ${ev.hit ? "HIT" : "MISS"}`,
        });
      }
      return lines;
    }
    case "moraleChanged":
      if (ev.cause === "rally_failed") return [];
      return [
        {
          text: (ev.cause === "shot_hit" ? generateMoraleHitHardLog : generateMoraleHitLog)(name(ev.unitId), ev.morale),
          meta: { type: "morale", morale: ev.morale },
        },
      ];
    case "panicked":
      return [{ text: generatePanicLog(name(ev.unitId)) }];
    case "charged":
      return [{ text: generateBayonetChargeLog(name(ev.unitId)) }];
    case "meleeStarted":
      return [{ text: generateBayonetFightLog(name(ev.attackerId), name(ev.defenderId)) }];
    case "meleeResolved":
      return [{ text: generateBayonetWinLog(name(ev.winnerId), name(ev.loserId)) }];
    case "fellBack":
      return [{ text: generateBayonetRetreatLog(name(ev.unitId)) }];
    case "panicPhase":
      return [{ text: `Panic phase: Player ${ev.team}'s shaken units try to rally.` }];
    case "rallyCheck":
      return debug
        ? [{ text: `[DEBUG] rally ${name(ev.unitId)}: chance=${ev.chance}%, roll=${ev.roll.toFixed(1)} → ${ev.passed ? "PASS" : "FAIL"}` }]
        : [];
    case "rallied":
      return [{ text: generateMoraleRecoverLog(name(ev.unitId), ev.morale), meta: { type: "morale", morale: ev.morale } }];
    case "panicRetreated":
      return [{ text: generatePanicRetreatLog(name(ev.unitId)) }];
    case "cowered":
      return [{ text: `${name(ev.unitId)} cowers in place, hemmed in.` }];
    case "routed":
      return [{ text: `${name(ev.unitId)} flees the battlefield!` }];
    case "died":
      return [{ text: `${name(ev.unitId)} has fallen.` }];
    case "turnStarted":
      return [{ text: `Round ${ev.round}: Player ${ev.team}'s turn` }];
    case "gameOver":
      return [
        {
          text: `🎯 MATCH OVER: ${ev.result.winner ? `Team ${ev.result.winner} wins!` : "Draw!"} (${ev.result.condition})`,
        },
      ];
    case "damaged":
      return []; // covered by the hit/miss line
  }
}

/** The hit/miss line, revealed a beat after the shot is announced. */
export function narrateShotResult(ev: Extract<GameEvent, { type: "fired" }>, unit: Lookup): Line {
  const target = unit(ev.targetId)?.name ?? ev.targetId;
  return ev.hit
    ? { text: generateHitLog(target), meta: { result: "hit" } }
    : { text: generateMissLog(target), meta: { result: "miss" } };
}

/** Advance the board's displayed units by one event, so playback can show each step. */
export function applyEventToView(units: Unit[], ev: GameEvent): Unit[] {
  const patch = (id: string, change: Partial<Unit>) => units.map((u) => (u.id === id ? { ...u, ...change } : u));
  switch (ev.type) {
    case "moved":
    case "charged":
    case "fellBack":
    case "panicRetreated":
      return patch(ev.unitId, { x: ev.to.x, y: ev.to.y });
    case "fired": {
      const a = units.find((u) => u.id === ev.attackerId);
      return a ? patch(a.id, { ammo: a.ammo - 1 }) : units;
    }
    case "damaged":
      return patch(ev.unitId, { hp: ev.hp });
    case "moraleChanged":
      return patch(ev.unitId, { morale: ev.morale });
    case "panicked":
      return patch(ev.unitId, { panicState: ev.panicState });
    case "rallied":
      return patch(ev.unitId, { panicState: "none", morale: ev.morale });
    case "routed":
    case "died":
      return patch(ev.unitId, { hp: 0 });
    default:
      return units;
  }
}
