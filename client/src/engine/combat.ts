import type { Rng } from "./rng";
import type { Unit } from "./types";

// Combat formulas. Pure functions; any randomness comes from the Rng argument.

/** Musket accuracy by distance: best at 3-5 tiles, poor up close and far out. */
export function baseAccuracy(distance: number): number {
  if (distance <= 1) return 40; // close range is chaotic
  if (distance <= 2) return 50;
  if (distance <= 3) return 70;
  if (distance <= 4) return 75; // best range
  if (distance <= 5) return 70;
  if (distance <= 6) return 55;
  if (distance <= 7) return 40;
  return 25;
}

/** Morale 0..100 maps to -30..+10 accuracy. */
export function moraleAccuracyModifier(morale: number): number {
  return (morale / 100) * 40 - 30;
}

export function calculateAccuracy(distance: number, morale: number): number {
  const acc = baseAccuracy(distance) + moraleAccuracyModifier(morale);
  return Math.max(0, Math.min(100, acc));
}

export function rollShootDamage(rng: Rng): number {
  return rng.int(15, 25);
}

export function rollMoraleLossFromShot(rng: Rng, hit: boolean): number {
  return hit ? rng.int(15, 30) : rng.int(5, 10);
}

export function rollMeleeMoraleLoss(rng: Rng): number {
  return rng.int(5, 20);
}

export function rollPanicState(rng: Rng): "retreating" | "panic_fire" {
  return rng.next() < 0.5 ? "retreating" : "panic_fire";
}

function meleePower(u: Unit): number {
  return u.meleeProwess * 0.4 + u.morale * 0.3 + u.hp * 0.3;
}

export function resolveMelee(
  rng: Rng,
  attacker: Unit,
  defender: Unit,
): { winnerId: string; loserId: string; damage: number } {
  const attackerPower = meleePower(attacker);
  const defenderPower = meleePower(defender);
  // +/-10% swing on each side
  const attackerRoll = attackerPower * (0.9 + rng.next() * 0.2);
  const defenderRoll = defenderPower * (0.9 + rng.next() * 0.2);
  const attackerWins = attackerRoll > defenderRoll;
  const damage = Math.floor(Math.abs(attackerPower - defenderPower) * 0.5 + rng.next() * 20);
  return {
    winnerId: attackerWins ? attacker.id : defender.id,
    loserId: attackerWins ? defender.id : attacker.id,
    damage,
  };
}
