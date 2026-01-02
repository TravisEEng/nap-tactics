// src/game/turn.ts

export type PlayerTeam = "A" | "B";

export type TurnState = {
  currentUnitId: string | null; // Current unit taking turn
  roundNumber: number;
  usedUnitIds: Set<string>;
  phase: "panic" | "normal"; // Panic phase or normal phase
  currentPlayer: PlayerTeam; // Whose normal-phase turn it is
};

export function createInitialTurnState(units: Array<{ id: string; panicState: string }>): TurnState {
  // Find first panicked unit, or first unit if none panicked
  const panickedUnits = units.filter((u) => u.panicState !== "none");
  const firstUnit = panickedUnits.length > 0 
    ? panickedUnits[0] 
    : units[0];
  
  return {
    currentUnitId: panickedUnits.length > 0 ? firstUnit?.id || null : null,
    roundNumber: 1,
    usedUnitIds: new Set(),
    phase: panickedUnits.length > 0 ? "panic" : "normal",
    currentPlayer: "A",
  };
}

export function getNextUnit(
  turn: TurnState,
  units: Array<{ id: string; panicState: string; hp: number; team: PlayerTeam }>,
): string | null {
  const aliveUnits = units.filter((u) => u.hp > 0);
  if (aliveUnits.length === 0) return null;

  // Get units that haven't acted this round
  const unactedUnits = aliveUnits.filter((u) => !turn.usedUnitIds.has(u.id));
  if (unactedUnits.length === 0) return null; // All units have acted

  // In panic phase, prioritize panicked units
  if (turn.phase === "panic") {
    // Only consider panicked units belonging to the current player
    const panickedUnacted = unactedUnits.filter((u) => u.panicState !== "none" && u.team === turn.currentPlayer);
    if (panickedUnacted.length > 0) {
      return panickedUnacted[0].id;
    }
    // No more panicked units for this player
    return null;
  }

  // Normal phase - return first unacted unit for current player
  const playerUnacted = unactedUnits.filter((u) => u.team === turn.currentPlayer as any);
  return playerUnacted.length > 0 ? playerUnacted[0].id : null;
}

export function advanceTurn(
  turn: TurnState,
  units: Array<{ id: string; panicState: string; hp: number; team: PlayerTeam }>,
): TurnState {
  const aliveUnits = units.filter((u) => u.hp > 0);
  const unactedUnits = aliveUnits.filter((u) => !turn.usedUnitIds.has(u.id));

  // Check if we need to switch phases
  if (turn.phase === "panic") {
    // Only process panicked units for the current player during their panic phase
    const panickedUnacted = unactedUnits.filter((u) => u.panicState !== "none" && u.team === turn.currentPlayer);
    if (panickedUnacted.length === 0) {
      // No more panicked units for this player, switch to normal phase and allow player to choose
      return {
        ...turn,
        phase: "normal",
        currentUnitId: null,
      };
    }
    // There are still panicked units for this player to process - pick next one
    return {
      ...turn,
      currentUnitId: panickedUnacted[0].id,
    };
  }

  // Normal phase: check if current player's units are all used
  const currentPlayerUnits = aliveUnits.filter((u) => u.team === turn.currentPlayer);
  const currentPlayerUnacted = currentPlayerUnits.filter((u) => !turn.usedUnitIds.has(u.id));

  if (currentPlayerUnacted.length === 0) {
    // Current player's turn is over - switch player
    const nextPlayer: PlayerTeam = turn.currentPlayer === "A" ? "B" : "A";

    // If switching from B back to A, increment round
    const nextRound = turn.currentPlayer === "B" ? turn.roundNumber + 1 : turn.roundNumber;

    // Reset usedUnitIds for the next player's turn
    // Check if the next player has panicked units — if so enter panic phase
    const panickedForNext = aliveUnits.filter((u) => u.panicState !== "none" && u.team === nextPlayer);
    if (panickedForNext.length > 0) {
      return {
        ...turn,
        currentPlayer: nextPlayer,
        roundNumber: nextRound,
        usedUnitIds: new Set(),
        phase: "panic",
        currentUnitId: panickedForNext[0].id,
      };
    }

    return {
      ...turn,
      currentPlayer: nextPlayer,
      roundNumber: nextRound,
      usedUnitIds: new Set(),
      currentUnitId: null,
    };
  }

  // Otherwise allow player to choose next unit (no allocation)
  return {
    ...turn,
    currentUnitId: null,
  };
}

export function markUnitUsed(turn: TurnState, unitId: string): TurnState {
  const newUsed = new Set(turn.usedUnitIds);
  newUsed.add(unitId);
  return {
    ...turn,
    usedUnitIds: newUsed,
  };
}

export function allUnitsUsed(
  turn: TurnState,
  units: Array<{ id: string; hp: number }>,
): boolean {
  const aliveUnits = units.filter((u) => u.hp > 0);
  return (
    aliveUnits.length > 0 &&
    aliveUnits.every((u) => turn.usedUnitIds.has(u.id))
  );
}
