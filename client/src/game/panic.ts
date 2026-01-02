import type { Unit } from "./units";
import type { Pos } from "./grid";
import { dist } from "./grid";
import { getEnemyUnitsInRange, calculateAccuracy, rollHit, calculateShootDamage } from "./combat";

export function findNearestEnemy(
  unit: Unit,
  allUnits: Unit[],
): Unit | null {
  const enemies = allUnits.filter(
    (u) => u.team !== unit.team && u.hp > 0,
  );
  if (enemies.length === 0) return null;

  let nearest: Unit | null = null;
  let nearestDist = Infinity;

  for (const enemy of enemies) {
    const d = dist({ x: unit.x, y: unit.y }, { x: enemy.x, y: enemy.y });
    if (d < nearestDist) {
      nearestDist = d;
      nearest = enemy;
    }
  }

  return nearest;
}

export function findRetreatDirection(
  unit: Unit,
  allUnits: Unit[],
  boardSize: number,
): Pos | null {
  const nearestEnemy = findNearestEnemy(unit, allUnits);
  if (!nearestEnemy) {
    // No enemy, retreat towards edge
    const edgeX = unit.x < boardSize / 2 ? -1 : boardSize;
    const edgeY = unit.y < boardSize / 2 ? -1 : boardSize;
    const dx = edgeX - unit.x;
    const dy = edgeY - unit.y;
    const dirX = dx !== 0 ? Math.sign(dx) : 0;
    const dirY = dy !== 0 ? Math.sign(dy) : 0;

    const retreatX = unit.x + dirX;
    const retreatY = unit.y + dirY;

    if (
      retreatX >= 0 &&
      retreatX < boardSize &&
      retreatY >= 0 &&
      retreatY < boardSize
    ) {
      return { x: retreatX, y: retreatY };
    }
    return null;
  }

  // Retreat away from nearest enemy
  const dx = unit.x - nearestEnemy.x;
  const dy = unit.y - nearestEnemy.y;
  const dirX = dx !== 0 ? Math.sign(dx) : 0;
  const dirY = dy !== 0 ? Math.sign(dy) : 0;

  // Try to move away
  const retreatX = unit.x + dirX;
  const retreatY = unit.y + dirY;

  if (
    retreatX >= 0 &&
    retreatX < boardSize &&
    retreatY >= 0 &&
    retreatY < boardSize
  ) {
    return { x: retreatX, y: retreatY };
  }

  // Try perpendicular directions
  const alternatives: Pos[] = [
    { x: unit.x + dirX, y: unit.y },
    { x: unit.x, y: unit.y + dirY },
  ];

  for (const alt of alternatives) {
    if (
      alt.x >= 0 &&
      alt.x < boardSize &&
      alt.y >= 0 &&
      alt.y < boardSize
    ) {
      return alt;
    }
  }

  return null;
}

export function executePanicRetreat(
  unit: Unit,
  allUnits: Unit[],
  boardSize: number,
  occupiedPositions: Set<string>,
): Pos | null {
  const retreatPos = findRetreatDirection(unit, allUnits, boardSize);
  if (!retreatPos) return null;

  const retreatKey = `${retreatPos.x},${retreatPos.y}`;
  if (occupiedPositions.has(retreatKey)) return null;

  return retreatPos;
}

export function executePanicFire(
  unit: Unit,
  allUnits: Unit[],
): { target: Unit; hit: boolean; damage: number } | null {
  if (unit.ammo <= 0) return null;

  const targets = getEnemyUnitsInRange(unit, allUnits, 7);
  if (targets.length === 0) return null;

  // Random target
  const target = targets[Math.floor(Math.random() * targets.length)];
  const distance = dist({ x: unit.x, y: unit.y }, { x: target.x, y: target.y });

  const accuracy = calculateAccuracy(distance, unit.morale);
  const hit = rollHit(accuracy);
  const damage = hit ? calculateShootDamage() : 0;

  return { target, hit, damage };
}

