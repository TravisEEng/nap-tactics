// Faction naming system

export type Faction = "A" | "B";

// Latin/Roman Empire based names for Faction A (18th century military)
const FACTION_A_NAMES = {
  infantry: [
    "Legio Prima",
    "Legio Secunda",
    "Cohors Prima",
    "Cohors Secunda",
    "Manipulus Primus",
    "Manipulus Secundus",
    "Centuria Prima",
    "Centuria Secunda",
    "Legio Augusta",
    "Legio Victrix",
    "Cohors Praetoria",
    "Legio Imperatoris",
  ],
  cavalry: [
    "Equites Primus",
    "Equites Secundus",
    "Ala Prima",
    "Ala Secunda",
    "Equites Imperatoris",
    "Equites Augusta",
  ],
  artillery: [
    "Ballistae Prima",
    "Ballistae Secunda",
    "Catapultae Prima",
    "Artilleria Imperatoris",
    "Tormenta Prima",
  ],
};

// French names for Faction B (18th century military with queen as emperor)
const FACTION_B_NAMES = {
  infantry: [
    "Régiment de la Reine",
    "Régiment Royal",
    "Régiment de France",
    "Régiment de Bourgogne",
    "Régiment de Picardie",
    "Régiment de Normandie",
    "Régiment de Champagne",
    "Régiment de Lorraine",
    "Régiment de Bretagne",
    "Régiment de Provence",
    "Régiment de Dauphiné",
    "Régiment de Languedoc",
  ],
  cavalry: [
    "Régiment de Cavalerie de la Reine",
    "Régiment de Dragons",
    "Régiment de Hussards",
    "Régiment de Cuirassiers",
    "Régiment de Chevau-légers",
  ],
  artillery: [
    "Artillerie de la Reine",
    "Régiment d'Artillerie Royal",
    "Batterie de la Reine",
    "Artillerie de France",
  ],
};

export function generateUnitName(
  faction: Faction,
  unitType: "infantry" | "cavalry" | "artillery",
): string {
  const namePool =
    faction === "A" ? FACTION_A_NAMES[unitType] : FACTION_B_NAMES[unitType];
  return namePool[Math.floor(Math.random() * namePool.length)];
}

/** `count` distinct names for one side (repeats only if the pool runs out). */
export function pickUnitNames(
  faction: Faction,
  unitType: "infantry" | "cavalry" | "artillery",
  count: number,
): string[] {
  const pool = [...(faction === "A" ? FACTION_A_NAMES[unitType] : FACTION_B_NAMES[unitType])];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    if (pool.length === 0) out.push(generateUnitName(faction, unitType));
    else out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return out;
}

export function getFactionDisplayName(faction: Faction): string {
  return faction === "A" ? "Imperium Romanum" : "Royaume de France";
}

export function getFactionLeader(faction: Faction): string {
  return faction === "A" ? "Emperor" : "Queen";
}

