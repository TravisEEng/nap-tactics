// src/game/log.ts
import type { ReactNode } from "react";

export type LogEntry = {
  turn: number;
  text: ReactNode;
  timestamp: number;
  meta?: Record<string, any> | null;
};

export function createLogEntry(turn: number, text: ReactNode, meta?: Record<string, any> | null): LogEntry {
  return {
    turn,
    text,
    timestamp: Date.now(),
    meta: meta ?? null,
  };
}

// Scalable flavor text system - easy to add more variants
type FlavorTextGenerator<T extends any[] = any[]> = (
  ...args: T
) => string;

class FlavorTextSystem<T extends Record<string, FlavorTextGenerator[]>> {
  private variants: T;

  constructor(variants: T) {
    this.variants = variants;
  }

  generate(category: keyof T, ...args: Parameters<T[keyof T][number]>): string {
    const categoryVariants = this.variants[category];
    if (!categoryVariants || categoryVariants.length === 0) {
      return "Action performed";
    }
    const randomVariant =
      categoryVariants[Math.floor(Math.random() * categoryVariants.length)];
    return randomVariant(...args);
  }

  addVariant(category: keyof T, generator: FlavorTextGenerator): void {
    if (!this.variants[category]) {
      this.variants[category] = [] as any;
    }
    (this.variants[category] as any[]).push(generator);
  }
}

// Movement flavor text variants
type MoveLine = (name: string, steps: number) => string;
const MOVEMENT_VARIANTS: Record<"infantry" | "cavalry" | "artillery", MoveLine[]> = {
  infantry: [
    (name: string, steps: number) =>
      `${name} advances forward ${steps} step${steps !== 1 ? "s" : ""}`,
    (name: string, steps: number) =>
      `${name} marches ${steps} tile${steps !== 1 ? "s" : ""} forward`,
    (name) => `${name} moves into position`,
    (name: string, steps: number) =>
      `${name} advances ${steps} step${steps !== 1 ? "s" : ""}`,
    (name: string, steps: number) =>
      `${name} moves forward ${steps} tile${steps !== 1 ? "s" : ""}`,
    (name: string, steps: number) =>
      `${name} steps forward ${steps} tile${steps !== 1 ? "s" : ""}`,
    (name: string, steps: number) =>
      `${name} advances steadily ${steps} step${steps !== 1 ? "s" : ""}`,
  ],
  cavalry: [
    (name: string, steps: number) =>
      `${name} charges forward ${steps} step${steps !== 1 ? "s" : ""}`,
    (name: string, steps: number) =>
      `${name} gallops ${steps} tile${steps !== 1 ? "s" : ""} ahead`,
    (name) => `${name} rides into position`,
    (name: string, steps: number) =>
      `${name} advances ${steps} step${steps !== 1 ? "s" : ""} on horseback`,
  ],
  artillery: [
    (name: string, steps: number) =>
      `${name} moves forward ${steps} step${steps !== 1 ? "s" : ""}`,
    (name: string, steps: number) =>
      `${name} advances ${steps} tile${steps !== 1 ? "s" : ""} with cannons`,
    (name: string, steps: number) =>
      `${name} relocates ${steps} step${steps !== 1 ? "s" : ""} forward`,
  ],
};

// Combat flavor text variants
const COMBAT_VARIANTS = {
  fire: [
    (name: string) => `${name} fires a volley!`,
    (name: string) => `${name} unleashes musket fire!`,
    (name: string) => `${name} takes aim and fires!`,
    (name: string) => `${name} discharges their weapons!`,
    (name: string) => `${name} lets loose a volley of shots!`,
  ],
  fireAt: [
    (attacker: string, target: string) => `${attacker} fires at ${target}!`,
    (attacker: string, target: string) => `${attacker} shoots a volley directed at ${target}!`,
    (attacker: string, target: string) => `${attacker} takes aim and fires on ${target}!`,
  ],
  hit: [
    (name: string) => `${name} is struck by enemy fire!`,
    (name: string) => `${name} takes fire from the enemy!`,
    (name: string) => `${name} is hit by musket balls!`,
    (name: string) => `${name} suffers casualties from enemy volley!`,
  ],
  miss: [
    (name: string) => `${name} is missed by enemy fire!`,
    (name: string) => `Shots fly past ${name}!`,
    (name: string) => `${name} escapes unscathed!`,
  ],
  moraleHit: [
    (name: string, morale: number) =>
      `${name}'s morale drops to ${morale}% after being shot at!`,
    (name: string, morale: number) =>
      `${name} wavers as morale falls to ${morale}%!`,
    (name: string, morale: number) =>
      `${name} shows signs of distress (Morale: ${morale}%)!`,
  ],
  moraleHitHard: [
    (name: string, morale: number) =>
      `${name}'s morale plummets to ${morale}% after taking casualties!`,
    (name: string, morale: number) =>
      `${name} is shaken by enemy fire (Morale: ${morale}%)!`,
    (name: string, morale: number) =>
      `${name} reels from the impact (Morale: ${morale}%)!`,
  ],
  bayonetCharge: [
    (name: string) => `${name} charges with bayonets fixed!`,
    (name: string) => `${name} launches a bayonet charge!`,
    (name: string) => `${name} rushes forward with bayonets!`,
  ],
  bayonetFight: [
    (attacker: string, defender: string) =>
      `${attacker} clashes with ${defender} in brutal melee!`,
    (attacker: string, defender: string) =>
      `${attacker} engages ${defender} in close combat!`,
    (attacker: string, defender: string) =>
      `${attacker} and ${defender} lock in fierce hand to hand combat!`,
  ],
  bayonetWin: [
    (winner: string, loser: string) =>
      `${winner} drives back ${loser} in melee!`,
    (winner: string, loser: string) =>
      `${winner} overpowers ${loser} in close quarters!`,
    (winner: string, loser: string) =>
      `${winner} breaks through ${loser}'s defense!`,
  ],
  bayonetRetreat: [
    (name: string) => `${name} falls back in disarray!`,
    (name: string) => `${name} retreats from the melee!`,
    (name: string) => `${name} breaks and runs!`,
  ],
  panic: [
    (name: string) => `${name} panics and breaks formation!`,
    (name: string) => `${name} loses all discipline!`,
    (name: string) => `${name} is in a state of panic!`,
  ],
  panicRetreat: [
    (name: string) => `${name} flees in panic!`,
    (name: string) => `${name} runs from the battlefield!`,
    (name: string) => `${name} retreats in terror!`,
  ],
  panicFire: [
    (name: string, target: string) =>
      `${name} fires wildly at ${target} in panic!`,
    (name: string, target: string) =>
      `${name} shoots frantically at ${target}!`,
    (name: string, target: string) =>
      `${name} discharges weapons randomly at ${target}!`,
  ],
  moraleRecover: [
    (name: string, morale: number) =>
      `${name} regains composure (Morale: ${morale}%)!`,
    (name: string, morale: number) =>
      `${name} steadies their ranks and recovers to ${morale}% morale!`,
  ],
};

export const flavorText = new FlavorTextSystem({
  ...MOVEMENT_VARIANTS,
  ...COMBAT_VARIANTS,
});

// Convenience helper to add new flavor variants at runtime
export function addFlavorVariant(category: keyof typeof COMBAT_VARIANTS | keyof typeof MOVEMENT_VARIANTS, generator: FlavorTextGenerator) {
  flavorText.addVariant(category as any, generator as any);
}

export function generateMovementLog(
  unitName: string,
  unitType: string,
  steps: number,
): string {
  return flavorText.generate(unitType as any, unitName, steps);
}

export function generateFireLog(unitName: string): string {
  return flavorText.generate("fire", unitName);
}

export function generateFireAtLog(attacker: string, target: string): string {
  return flavorText.generate("fireAt", attacker, target);
}

export function generateHitLog(unitName: string): string {
  return flavorText.generate("hit", unitName);
}

export function generateMissLog(unitName: string): string {
  return flavorText.generate("miss", unitName);
}

export function generateMoraleHitLog(unitName: string, morale: number): string {
  return flavorText.generate("moraleHit", unitName, morale);
}

export function generateMoraleHitHardLog(
  unitName: string,
  morale: number,
): string {
  return flavorText.generate("moraleHitHard", unitName, morale);
}

export function generateBayonetChargeLog(unitName: string): string {
  return flavorText.generate("bayonetCharge", unitName);
}

export function generateBayonetFightLog(
  attacker: string,
  defender: string,
): string {
  return flavorText.generate("bayonetFight", attacker, defender);
}

export function generateBayonetWinLog(
  winner: string,
  loser: string,
): string {
  return flavorText.generate("bayonetWin", winner, loser);
}

export function generateBayonetRetreatLog(unitName: string): string {
  return flavorText.generate("bayonetRetreat", unitName);
}

export function generatePanicLog(unitName: string): string {
  return flavorText.generate("panic", unitName);
}

export function generatePanicRetreatLog(unitName: string): string {
  return flavorText.generate("panicRetreat", unitName);
}

export function generatePanicFireLog(unitName: string, target: string): string {
  return flavorText.generate("panicFire", unitName, target);
}

export function generateMoraleRecoverLog(unitName: string, morale: number): string {
  return flavorText.generate("moraleRecover", unitName, morale);
}
