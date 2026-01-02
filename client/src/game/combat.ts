import type { Unit } from "./units";
import type { Pos } from "./grid";
import { dist } from "./grid";

// Musket accuracy curve - best at medium range (3-5 tiles), worse at close and far
export function calculateAccuracy(
  distance: number,
  morale: number,
): number {
  // Base accuracy curve for musket (best at 3-5 tiles)
  let baseAccuracy = 0;
  if (distance <= 1) {
    baseAccuracy = 40; // Close range is chaotic
  } else if (distance <= 2) {
    baseAccuracy = 50;
  } else if (distance <= 3) {
    baseAccuracy = 70; // Sweet spot
  } else if (distance <= 4) {
    baseAccuracy = 75; // Best range
  } else if (distance <= 5) {
    baseAccuracy = 70;
  } else if (distance <= 6) {
    baseAccuracy = 55;
  } else if (distance <= 7) {
    baseAccuracy = 40;
  } else {
    baseAccuracy = 25; // Long range
  }

  // Morale affects accuracy (0-100 morale maps to -30% to +10%)
  const moraleModifier = (morale / 100) * 40 - 30;
  const finalAccuracy = Math.max(0, Math.min(100, baseAccuracy + moraleModifier));

  return finalAccuracy;
}

export function rollHit(accuracy: number): boolean {
  return Math.random() * 100 < accuracy;
}

export function calculateShootDamage(): number {
  // Base damage 15-25
  return Math.floor(Math.random() * 11) + 15;
}

export function calculateMoraleLossFromShot(hit: boolean): number {
  if (hit) {
    // Hit causes significant morale loss
    return Math.floor(Math.random() * 16) + 15; // 15-30
  } else {
    // Near miss still causes some fear
    return Math.floor(Math.random() * 6) + 5; // 5-10
  }
}

export function getEnemyUnitsInRange(
  unit: Unit,
  allUnits: Unit[],
  maxRange: number = 7,
): Unit[] {
  return allUnits.filter((u) => {
    if (u.team === unit.team) return false; // Not enemy
    if (u.hp <= 0) return false; // Not dead
    const distance = dist({ x: unit.x, y: unit.y }, { x: u.x, y: u.y });
    return distance <= maxRange;
  });
}

export function getAttackRangeTiles(
  unit: Unit,
  boardSize: number,
  maxRange: number = 7,
): Pos[] {
  const tiles: Pos[] = [];
  for (let y = 0; y < boardSize; y++) {
    for (let x = 0; x < boardSize; x++) {
      const distance = dist({ x: unit.x, y: unit.y }, { x, y });
      if (distance > 0 && distance <= maxRange) {
        tiles.push({ x, y });
      }
    }
  }
  return tiles;
}

export function getBayonetRangeTiles(
  unit: Unit,
  boardSize: number,
  maxRange: number = 2,
): Pos[] {
  const tiles: Pos[] = [];
  for (let y = 0; y < boardSize; y++) {
    for (let x = 0; x < boardSize; x++) {
      const distance = dist({ x: unit.x, y: unit.y }, { x, y });
      if (distance > 0 && distance <= maxRange) {
        tiles.push({ x, y });
      }
    }
  }
  return tiles;
}

export function isAdjacent(unit1: Unit, unit2: Unit): boolean {
  const distance = dist({ x: unit1.x, y: unit1.y }, { x: unit2.x, y: unit2.y });
  return distance === 1;
}

export function calculateMeleeCombat(
  attacker: Unit,
  defender: Unit,
): { winner: Unit; loser: Unit; damage: number } {
  // Combat power = (meleeProwess * 0.4) + (morale * 0.3) + (hp * 0.3)
  const attackerPower =
    attacker.meleeProwess * 0.4 +
    attacker.morale * 0.3 +
    attacker.hp * 0.3;
  const defenderPower =
    defender.meleeProwess * 0.4 +
    defender.morale * 0.3 +
    defender.hp * 0.3;

  // Add some randomness (±10%)
  const attackerRoll = attackerPower * (0.9 + Math.random() * 0.2);
  const defenderRoll = defenderPower * (0.9 + Math.random() * 0.2);

  const winner = attackerRoll > defenderRoll ? attacker : defender;
  const loser = attackerRoll > defenderRoll ? defender : attacker;

  // Damage is based on power difference
  const powerDiff = Math.abs(attackerPower - defenderPower);
  const damage = Math.floor(powerDiff * 0.5 + Math.random() * 20);

  return { winner, loser, damage };
}

export function findRetreatPosition(
  loser: Unit,
  winner: Unit,
  boardSize: number,
  occupiedPositions: Set<string>,
): Pos | null {
  // Find a position 1 step away from winner, moving away
  const dx = loser.x - winner.x;
  const dy = loser.y - winner.y;

  // Normalize direction
  const dirX = dx !== 0 ? Math.sign(dx) : 0;
  const dirY = dy !== 0 ? Math.sign(dy) : 0;

  // Try primary retreat direction
  const retreatX = loser.x + dirX;
  const retreatY = loser.y + dirY;
  const retreatKey = `${retreatX},${retreatY}`;

  if (
    retreatX >= 0 &&
    retreatX < boardSize &&
    retreatY >= 0 &&
    retreatY < boardSize &&
    !occupiedPositions.has(retreatKey)
  ) {
    return { x: retreatX, y: retreatY };
  }

  // Try alternative directions (perpendicular)
  const alternatives: Pos[] = [
    { x: loser.x + dirX, y: loser.y },
    { x: loser.x, y: loser.y + dirY },
    { x: loser.x - dirX, y: loser.y },
    { x: loser.x, y: loser.y - dirY },
  ];

  for (const alt of alternatives) {
    const altKey = `${alt.x},${alt.y}`;
    if (
      alt.x >= 0 &&
      alt.x < boardSize &&
      alt.y >= 0 &&
      alt.y < boardSize &&
      !occupiedPositions.has(altKey)
    ) {
      return alt;
    }
  }

  return null; // No valid retreat position
}

