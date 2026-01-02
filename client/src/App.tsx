import { useEffect, useState, useMemo, useRef } from "react";
import { IsoBoard } from "./components/IsoBoard";
import { BottomPanel } from "./components/BottomPanel";
import { UnitCard } from "./components/UnitCard";
import { LogDisplay } from "./components/LogDisplay";
import { TEST_UNITS } from "./game/units";
import { reachableTiles } from "./game/movement";
import {
  createInitialTurnState,
  advanceTurn,
  markUnitUsed,
  type TurnState,
} from "./game/turn";
import { checkWinConditions } from "./game/winConditions";
import {
  createLogEntry,
  generateMovementLog,
  generateFireLog,
  generateFireAtLog,
  generateHitLog,
  generateMissLog,
  generateMoraleHitLog,
  generateMoraleHitHardLog,
  generateBayonetChargeLog,
  generateBayonetFightLog,
  generateBayonetWinLog,
  generateBayonetRetreatLog,
  generatePanicLog,
  generatePanicRetreatLog,
  generatePanicFireLog,
  generateMoraleRecoverLog,
  type LogEntry,
} from "./game/log";
import {
  calculateAccuracy,
  calculateShootDamage,
  calculateMoraleLossFromShot,
  getEnemyUnitsInRange,
  getAttackRangeTiles,
  getBayonetRangeTiles,
  isAdjacent,
  calculateMeleeCombat,
  findRetreatPosition,
} from "./game/combat";
import {
  executePanicRetreat,
  executePanicFire,
} from "./game/panic";
import type { Unit } from "./game/units";
import type { Pos } from "./game/grid";
import { equalsPos, dist, posKey } from "./game/grid";
import "./styles/layout.css";

export default function App() {
  // Delay (ms) for action feedback (logs, overlays) to make events readable
  const ACTION_DELAY_MS = 800;
  const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

  const [apiStatus, setApiStatus] = useState<"loading" | "ok" | "error">(
    "loading",
  );
  const [units, setUnits] = useState<Unit[]>(TEST_UNITS);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<"none" | "shoot" | "bayonet">("none");
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [turnState, setTurnState] = useState<TurnState>(
    createInitialTurnState(TEST_UNITS),
  );
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [debugMode, setDebugMode] = useState(false);
  const [dumbAiEnabled, setDumbAiEnabled] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [gameWon, setGameWon] = useState<{ winner: "A" | "B" | null; condition: string } | null>(null);
  const bayonetChargeRef = useRef<{ attackerId: string; targetId: string } | null>(null);
  const [shotFeedback, setShotFeedback] = useState<{ targetId: string; result: "hit" | "miss" } | null>(null);
  const aiBusyRef = useRef<Set<string>>(new Set());

  // Get current unit
  const currentUnit = useMemo(() => {
    if (!turnState.currentUnitId) return null;
    return units.find((u) => u.id === turnState.currentUnitId) || null;
  }, [units, turnState.currentUnitId]);

  // Get units that haven't acted this round
  const remainingUnits = useMemo(() => {
    // Only count alive, unacted units belonging to the current player
    return units.filter(
      (u) => u.hp > 0 && u.team === turnState.currentPlayer && !turnState.usedUnitIds.has(u.id),
    );
  }, [units, turnState]);

  // Compute reachable tiles when a unit is selected
  const reachable = useMemo(() => {
    if (selectedUnitId === null) return [];
    const unit = units.find((u) => u.id === selectedUnitId);
    if (!unit) return [];
    // Only show reachable if it's this unit's turn and not used
    if (
      selectedUnitId !== turnState.currentUnitId ||
      turnState.usedUnitIds.has(unit.id) ||
      unit.hp <= 0
    ) {
      return [];
    }
    return reachableTiles(unit, 10, units);
  }, [selectedUnitId, units, turnState]);

  // Get attackable units for selected unit
  const attackableUnits = useMemo(() => {
    if (selectedUnitId === null) return [];
    const unit = units.find((u) => u.id === selectedUnitId);
    if (!unit || unit.type !== "infantry") return [];
    // Only show attackable if it's this unit's turn and not used
    if (
      selectedUnitId !== turnState.currentUnitId ||
      turnState.usedUnitIds.has(unit.id) ||
      unit.hp <= 0
    ) {
      return [];
    }
    return getEnemyUnitsInRange(unit, units, 7);
  }, [selectedUnitId, units, turnState]);

  // Get attack range tiles for selected unit
  const attackRangeTiles = useMemo(() => {
    if (selectedUnitId === null || actionMode !== "shoot") return [];
    const unit = units.find((u) => u.id === selectedUnitId);
    if (!unit || unit.type !== "infantry") return [];
    if (
      selectedUnitId !== turnState.currentUnitId ||
      turnState.usedUnitIds.has(unit.id) ||
      unit.hp <= 0
    ) {
      return [];
    }
    return getAttackRangeTiles(unit, 10, 7);
  }, [selectedUnitId, units, turnState, actionMode]);

  // Get bayonet range tiles
  const bayonetRangeTiles = useMemo(() => {
    if (selectedUnitId === null || actionMode !== "bayonet") return [];
    const unit = units.find((u) => u.id === selectedUnitId);
    if (!unit || unit.type !== "infantry") return [];
    if (
      selectedUnitId !== turnState.currentUnitId ||
      turnState.usedUnitIds.has(unit.id) ||
      unit.hp <= 0
    ) {
      return [];
    }
    return getBayonetRangeTiles(unit, 10, 2);
  }, [selectedUnitId, units, turnState, actionMode]);

  // Check win conditions
  useEffect(() => {
    const winCheck = checkWinConditions(units);
    if (winCheck.won && !gameWon) {
      setGameWon({
        winner: winCheck.winner,
        condition: winCheck.condition || "Unknown",
      });
      setLogs((prev) => [
        ...prev,
        createLogEntry(
          turnState.roundNumber,
          `🎯 MATCH OVER: ${winCheck.winner ? `Team ${winCheck.winner} wins!` : "Draw!"} (${winCheck.condition})`,
        ),
      ]);
    }
  }, [units, gameWon, turnState.roundNumber]);

  // Auto-advance turn when current unit is used
  useEffect(() => {
    if (turnState.currentUnitId && turnState.usedUnitIds.has(turnState.currentUnitId)) {
      const newTurn = advanceTurn(turnState, units);
      setTurnState(newTurn);
      setSelectedUnitId(null);
      setActionMode("none");
      
      if (newTurn.currentUnitId) {
        const nextUnit = units.find((u) => u.id === newTurn.currentUnitId);
        if (nextUnit) {
          const phaseText = newTurn.phase === "panic" ? "Panic Phase" : "Normal Phase";
          setLogs((prev) => [
            ...prev,
            createLogEntry(
              newTurn.roundNumber,
              `Round ${newTurn.roundNumber} - ${phaseText}: ${nextUnit.name} (${nextUnit.id})'s turn`,
            ),
          ]);
        }
      } else if (newTurn.roundNumber > turnState.roundNumber) {
        setLogs((prev) => [
          ...prev,
          createLogEntry(
            newTurn.roundNumber,
            `Round ${newTurn.roundNumber} begins`,
          ),
        ]);
      }
    }
  }, [turnState, units]);

  // Safety: if there is no allocated current unit and the current player
  // has no unacted units remaining (e.g., all were panicked and auto-processed),
  // advance the turn so play doesn't soft-lock.
  useEffect(() => {
    if (turnState.currentUnitId !== null) return;
    if (!turnState.currentPlayer) return;

    const aliveUnits = units.filter((u) => u.hp > 0 && u.team === turnState.currentPlayer);
    const unactedForPlayer = aliveUnits.filter((u) => !turnState.usedUnitIds.has(u.id));

    if (unactedForPlayer.length === 0) {
      // No units left to act for this player — advance the turn state
      const newTurn = advanceTurn(turnState, units);
      setTurnState(newTurn);
    }
  }, [turnState.currentUnitId, turnState.usedUnitIds, turnState.currentPlayer, units]);

  // Auto-process panicked units at start of their turn
  // Batch-process panic-phase for the active player to avoid soft-locks
  useEffect(() => {
    if (turnState.phase !== "panic" || gameWon) return;

    // Collect panicked, alive, unacted units for the current player
    const panicked = units.filter(
      (u) => u.team === turnState.currentPlayer && u.hp > 0 && u.panicState !== "none" && !turnState.usedUnitIds.has(u.id),
    );

    if (panicked.length === 0) {
      // Nothing to do, switch to normal phase
      setTurnState((prev) => ({ ...prev, phase: "normal", currentUnitId: null }));
      return;
    }

    // Process each panicked unit sequentially inside an async function so we can await feedback delays
    (async () => {
      for (const unit of panicked) {
        // Morale check
        const nearbyRadius = 3;
        const nearbyUnits = units.filter(
          (u) => u.id !== unit.id && u.hp > 0 && dist({ x: u.x, y: u.y }, { x: unit.x, y: unit.y }) <= nearbyRadius,
        );
        const friendsNearby = nearbyUnits.filter((u) => u.team === unit.team).length;
        const enemiesNearby = nearbyUnits.filter((u) => u.team !== unit.team).length;

        let passChance = unit.morale + (friendsNearby - enemiesNearby) * 10;
        passChance = Math.max(15, Math.min(95, passChance));
        const roll = Math.random() * 100;

        if (roll < passChance) {
          // Recover
          const newMorale = Math.min(100, unit.morale + 25);
          setUnits((prev) => prev.map((u) => (u.id === unit.id ? { ...u, panicState: "none" as const, morale: newMorale } : u)));
          setLogs((prev) => [
            ...prev,
            createLogEntry(turnState.roundNumber, generateMoraleRecoverLog(unit.name, newMorale)),
          ]);
          setTurnState((prev) => markUnitUsed(prev, unit.id));
          // small pause so player can read recovery log
          await sleep(220);
          continue;
        }
        else {
          // Slight morale recovery on failed check to avoid perpetual panic
          setUnits((prev) => prev.map((u) => (u.id === unit.id ? { ...u, morale: Math.min(100, u.morale + 5) } : u)));
        }

        // Perform panic action
        const occupiedSet = new Set(units.map((u) => posKey({ x: u.x, y: u.y })));
        if (unit.panicState === "retreating") {
          const retreatPos = executePanicRetreat(unit, units, 10, occupiedSet);
          if (retreatPos) {
            setUnits((prev) => prev.map((u) => (u.id === unit.id ? { ...u, x: retreatPos.x, y: retreatPos.y } : u)));
            setLogs((prev) => [
              ...prev,
              createLogEntry(turnState.roundNumber, generatePanicRetreatLog(unit.name)),
            ]);
          } else {
            setUnits((prev) => prev.map((u) => (u.id === unit.id ? { ...u, hp: 0 } : u)));
          }
          setTurnState((prev) => markUnitUsed(prev, unit.id));
          await sleep(200);
        } else if (unit.panicState === "panic_fire") {
          const result = executePanicFire(unit, units);
          if (result && result.target) {
            await performShoot(unit.id, result.target.id, false);
            setLogs((prev) => [
              ...prev,
              createLogEntry(turnState.roundNumber, generatePanicFireLog(unit.name, result.target.name)),
            ]);
            setTurnState((prev) => markUnitUsed(prev, unit.id));
            await sleep(120);
          } else {
            setUnits((prev) => prev.map((u) => (u.id === unit.id ? { ...u, panicState: "retreating" as const } : u)));
            setTurnState((prev) => markUnitUsed(prev, unit.id));
            await sleep(120);
          }
        }
      }

      // After processing all panicked units for this player, switch to normal phase
      setTurnState((prev) => ({ ...prev, phase: "normal", currentUnitId: null }));
    })();
  }, [turnState.phase, turnState.currentPlayer, units, turnState.usedUnitIds, gameWon]);

  // Dumb AI processing for Team B when enabled
  useEffect(() => {
    (async () => {
      if (!dumbAiEnabled) return;
      if (gameWon) return;

      // Only run AI when it's Team B's normal phase
      if (turnState.phase !== "normal" || turnState.currentPlayer !== "B") return;

      // Choose a unit to act: prefer allocated currentUnit if it's a valid AI unit,
      // otherwise find the first unacted Team B unit that's not panicking.
      let aiUnit = currentUnit && currentUnit.team === "B" && !turnState.usedUnitIds.has(currentUnit.id) && currentUnit.panicState === "none" ? currentUnit : null;
      if (!aiUnit) {
        const candidates = units.filter((u) => u.team === "B" && u.hp > 0 && !turnState.usedUnitIds.has(u.id) && u.panicState === "none");
        if (candidates.length === 0) return; // no AI units to act
        aiUnit = candidates[0];
        // allocate this unit
        setTurnState((prev) => ({ ...prev, currentUnitId: aiUnit!.id }));
      }

      // Prevent duplicate concurrent AI runs for the same unit
      const aiId = aiUnit!.id;
      if (aiBusyRef.current.has(aiId)) return;
      aiBusyRef.current.add(aiId);
      try {

      // Very simple AI: find nearest enemy unit (team A)
      const enemies = units.filter((u) => u.team === "A" && u.hp > 0);
      if (enemies.length === 0) {
        // Nothing to do, mark used
        setTurnState((prev) => markUnitUsed(prev, aiUnit!.id));
        return;
      }

      const findNearest = (u: typeof aiUnit) => {
        // Prefer low-morale targets; score = distance - (100 - morale) * 0.1
        let bestTarget = enemies[0];
        let bestScore = dist({ x: u!.x, y: u!.y }, { x: bestTarget.x, y: bestTarget.y }) - (100 - bestTarget.morale) * 0.1;
        for (const e of enemies) {
          const d = dist({ x: u!.x, y: u!.y }, { x: e.x, y: e.y });
          const score = d - (100 - e.morale) * 0.1;
          if (score < bestScore) {
            bestScore = score;
            bestTarget = e;
          }
        }
        const bestDist = dist({ x: u!.x, y: u!.y }, { x: bestTarget.x, y: bestTarget.y });
        return { nearest: bestTarget, best: bestDist };
      };

      const { nearest, best } = findNearest(aiUnit);

      // If has ammo, try to get within 3 and shoot
      if (aiUnit!.ammo > 0) {
        if (best <= 3) {
          // In shooting range for AI's simple tactic
          await performShoot(aiUnit!.id, nearest.id, true);
          return;
        }

        // Not in range: move towards target, preferring to group with allies
        const reachable = reachableTiles(aiUnit!, 10, units);
        if (reachable.length === 0) {
          setTurnState((prev) => markUnitUsed(prev, aiUnit!.id));
          return;
        }

        // Compute ally centroid to prefer grouping
        const allies = units.filter((u) => u.team === "B" && u.id !== aiUnit!.id && u.hp > 0);
        const centroid = allies.length
          ? {
              x: Math.round(allies.reduce((s, a) => s + a.x, 0) / allies.length),
              y: Math.round(allies.reduce((s, a) => s + a.y, 0) / allies.length),
            }
          : { x: aiUnit!.x, y: aiUnit!.y };

        // Choose reachable tile that minimizes distance to target, with slight bonus for being near centroid
        let bestTile = reachable[0];
        let bestScore =
          dist(bestTile, nearest) - 0.1 * dist(bestTile, centroid as any as { x: number; y: number });
        for (const r of reachable) {
          const score = dist(r, nearest) - 0.1 * dist(r, centroid as any as { x: number; y: number });
          if (score < bestScore) {
            bestScore = score;
            bestTile = r;
          }
        }

        // Move AI unit
        setUnits((prevUnits) =>
          prevUnits.map((u) => (u.id === aiUnit!.id ? { ...u, x: bestTile.x, y: bestTile.y } : u)),
        );

        setLogs((prev) => [
          ...prev,
          createLogEntry(turnState.roundNumber, generateMovementLog(aiUnit!.name, aiUnit!.type, dist({ x: aiUnit!.x, y: aiUnit!.y }, bestTile))),
        ]);

        setTurnState((prev) => markUnitUsed(prev, aiUnit!.id));
        return;
      }

      // Out of ammo: attempt bayonet charge only if adjacent, otherwise move toward target
      if (aiUnit!.ammo <= 0) {
        if (isAdjacent(aiUnit!, nearest)) {
          performBayonet(aiUnit!.id, nearest.id);
          setTurnState((prev) => markUnitUsed(prev, aiUnit!.id));
          return;
        }

        // Not adjacent: move toward target to get into bayonet range next turn
        const reachable = reachableTiles(aiUnit!, 10, units);
        if (reachable.length === 0) {
          setTurnState((prev) => markUnitUsed(prev, aiUnit!.id));
          return;
        }

        // pick tile minimizing distance to nearest
        let bestTile = reachable[0];
        let bestScore = dist(bestTile, nearest);
        for (const r of reachable) {
          const score = dist(r, nearest);
          if (score < bestScore) {
            bestScore = score;
            bestTile = r;
          }
        }

        setUnits((prevUnits) => prevUnits.map((u) => (u.id === aiUnit!.id ? { ...u, x: bestTile.x, y: bestTile.y } : u)));
        setLogs((prev) => [
          ...prev,
          createLogEntry(turnState.roundNumber, generateMovementLog(aiUnit!.name, aiUnit!.type, dist({ x: aiUnit!.x, y: aiUnit!.y }, bestTile))),
        ]);
        setTurnState((prev) => markUnitUsed(prev, aiUnit!.id));
        return;
      }
      } finally {
        aiBusyRef.current.delete(aiId);
      }
    })();
  }, [dumbAiEnabled, currentUnit, units, turnState, gameWon]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL}/health`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(() => setApiStatus("ok"))
      .catch(() => setApiStatus("error"));
  }, []);

  const handleUnitClick = async (unitId: string) => {
    const clickedUnit = units.find((u) => u.id === unitId);
    if (!clickedUnit) return;

    // If action mode is active and clicking an enemy unit
    if (actionMode === "shoot" && selectedUnitId) {
      const attacker = units.find((u) => u.id === selectedUnitId);
      if (attacker && clickedUnit.team !== attacker.team) {
        // Shoot at enemy
        await performShoot(selectedUnitId, unitId);
        setActionMode("none");
        setSelectedUnitId(null);
        return;
      }
    }

    if (actionMode === "bayonet" && selectedUnitId) {
      const attacker = units.find((u) => u.id === selectedUnitId);
      if (attacker && clickedUnit.team !== attacker.team) {
        // Bayonet enemy
        performBayonet(selectedUnitId, unitId);
        setActionMode("none");
        setSelectedUnitId(null);
        return;
      }
    }

    // Allow selecting any alive unit to view stats.
    const clickedIsAlive = clickedUnit.hp > 0;
    if (!clickedIsAlive) return;

    // If we're in the normal phase and this unit belongs to current player
    // and it hasn't acted and isn't panicking, selecting it also allocates
    // it as the current unit so the player can act with it.
    if (
      turnState.phase === "normal" &&
      clickedUnit.team === turnState.currentPlayer &&
      !turnState.usedUnitIds.has(unitId) &&
      clickedUnit.panicState === "none"
    ) {
      if (selectedUnitId === unitId) {
        // Deselecting clears allocation
        setSelectedUnitId(null);
        setActionMode("none");
        setTurnState((prev) => ({ ...prev, currentUnitId: null }));
      } else {
        setSelectedUnitId(unitId);
        setActionMode("none");
        setTurnState((prev) => ({ ...prev, currentUnitId: unitId }));
      }
      return;
    }

    // Otherwise allow select/deselect for viewing (including panicked units)
    if (selectedUnitId === unitId) {
      setSelectedUnitId(null);
      setActionMode("none");
    } else {
      setSelectedUnitId(unitId);
      setActionMode("none");
    }
  };

  const handleTileClick = (pos: Pos) => {
    // Check if there's a unit on this tile - if so, handle as unit click
    const unitOnTile = units.find((u) => u.x === pos.x && u.y === pos.y);
    if (unitOnTile) {
      handleUnitClick(unitOnTile.id);
      return;
    }

    // No unit on tile, handle movement/actions
    if (selectedUnitId === null) {
      // No unit selected, do nothing
      return;
    }

    const unit = units.find((u) => u.id === selectedUnitId);
    if (!unit) return;

    // Only allow moving the current unit whose turn it is
    if (selectedUnitId !== turnState.currentUnitId) {
      return;
    }

    // Only allow moving units that haven't been used this round
    if (turnState.usedUnitIds.has(selectedUnitId)) {
      return;
    }

    // Panicking units can't be manually moved
    if (unit.panicState !== "none") {
      return;
    }

    // Check if the clicked tile is reachable
    const isReachable = reachable.some((r) => equalsPos(r, pos));
    if (!isReachable) {
      // Not reachable, do nothing
      return;
    }

    // Check if moving adjacent to enemy infantry (bayonet opportunity)
    const enemyAtPos = units.find(
      (u) => u.x === pos.x && u.y === pos.y && u.team !== unit.team,
    );
    if (enemyAtPos && enemyAtPos.type === "infantry") {
      // Don't move, let user choose bayonet action instead
      return;
    }

    // Calculate movement distance
    const steps = dist({ x: unit.x, y: unit.y }, pos);

    // Move the unit to the clicked position
    setUnits((prevUnits) =>
      prevUnits.map((u) =>
        u.id === selectedUnitId ? { ...u, x: pos.x, y: pos.y } : u,
      ),
    );

    // Mark unit as used
    setTurnState((prev) => markUnitUsed(prev, selectedUnitId));

    // Add movement log
    const logText = generateMovementLog(unit.name, unit.type, steps);
    setLogs((prev) => [
      ...prev,
      createLogEntry(turnState.roundNumber, logText),
    ]);

    // Clear selection after moving
    setSelectedUnitId(null);
    setActionMode("none");
  };

  // Reusable shoot function that can be called from handleShoot or panic fire
  const performShoot = async (
    attackerId: string,
    targetId: string,
    markUsed: boolean = true,
  ): Promise<boolean> => {
    const attacker = units.find((u) => u.id === attackerId);
    const target = units.find((u) => u.id === targetId);
    if (!attacker || !target) return false;

    // Check ammo
    if (attacker.ammo <= 0) {
      if (markUsed) {
        setNotification(`${attacker.name} is out of ammunition!`);
        setTimeout(() => setNotification(null), 2000);
      }
      return false;
    }

    if (attacker.team === target.team) return false;

    const distance = dist(
      { x: attacker.x, y: attacker.y },
      { x: target.x, y: target.y },
    );

    // Check range
    if (distance > 7) {
      if (markUsed) {
        setNotification("Target is out of range!");
        setTimeout(() => setNotification(null), 2000);
      }
      return false;
    }

    const accuracy = calculateAccuracy(distance, attacker.morale);
    const roll = Math.random() * 100;
    const hit = roll < accuracy;

    // Debug logging
    if (debugMode) {
      const baseAccuracy = calculateAccuracy(distance, 100);
      setLogs((prev) => [
        ...prev,
        createLogEntry(
          turnState.roundNumber,
          `[DEBUG] ${attacker.name} shooting at ${target.name}: Distance=${distance}, Base Accuracy=${baseAccuracy.toFixed(1)}%, Morale=${attacker.morale}%, Final Accuracy=${accuracy.toFixed(1)}%, Roll=${roll.toFixed(1)}%, ${hit ? "HIT" : "MISS"}`,
        ),
      ]);
    }

    // Immediately consume ammo (shot fired) and clear player's reachable grid quickly
    setUnits((prevUnits) =>
      prevUnits.map((u) => (u.id === attackerId ? { ...u, ammo: u.ammo - 1 } : u)),
    );

    // If this was the selected unit for the player, clear selection immediately
    if (markUsed && selectedUnitId === attackerId) {
      setSelectedUnitId(null);
      setActionMode("none");
    }

    const LOG_STEP_MS = 1000; // 1s steps => 2s total sequence

    // 1) Shot announced immediately
    setLogs((prev) => [
      ...prev,
      createLogEntry(turnState.roundNumber, generateFireAtLog(attacker.name, target.name), { type: "fire", attackerId: attackerId, targetId }),
    ]);

    // Wait before revealing hit/miss
    await sleep(LOG_STEP_MS);

    // 2) Reveal hit/miss and show flash
    setShotFeedback({ targetId, result: hit ? "hit" : "miss" });
    if (hit) {
      setLogs((prev) => [
        ...prev,
        createLogEntry(turnState.roundNumber, generateHitLog(target.name), { result: "hit", targetId }),
      ]);
    } else {
      setLogs((prev) => [
        ...prev,
        createLogEntry(turnState.roundNumber, generateMissLog(target.name), { result: "miss", targetId }),
      ]);
    }

    // Wait before applying effects (morale/hp) and logging morale change
    await sleep(LOG_STEP_MS);

    // Apply damage/morale changes now and emit morale log
    if (hit) {
      const damage = calculateShootDamage();
      const moraleLoss = calculateMoraleLossFromShot(true);
      const currentTarget = units.find((u) => u.id === targetId);
      const finalMorale = currentTarget ? Math.max(0, currentTarget.morale - moraleLoss) : 0;

      setUnits((prevUnits) =>
        prevUnits.map((u) => {
          if (u.id === targetId) {
            const newHp = Math.max(0, u.hp - damage);
            let panicState = u.panicState;
            if (finalMorale === 0 && u.panicState === "none") {
              panicState = Math.random() < 0.5 ? ("retreating" as const) : ("panic_fire" as const);
            }
            return { ...u, hp: newHp, morale: finalMorale, panicState };
          }
          return u;
        }),
      );

      setLogs((prev) => [
        ...prev,
        createLogEntry(turnState.roundNumber, generateMoraleHitHardLog(target.name, finalMorale), { type: "morale", unitId: targetId, morale: finalMorale }),
      ]);
    } else {
      const moraleLoss = calculateMoraleLossFromShot(false);
      const currentTarget = units.find((u) => u.id === targetId);
      const finalMorale = currentTarget ? Math.max(0, currentTarget.morale - moraleLoss) : 0;

      setUnits((prevUnits) =>
        prevUnits.map((u) => (u.id === targetId ? { ...u, morale: finalMorale } : u)),
      );

      setLogs((prev) => [
        ...prev,
        createLogEntry(turnState.roundNumber, generateMoraleHitLog(target.name, finalMorale), { type: "morale", unitId: targetId, morale: finalMorale }),
      ]);
    }

    // Clear flash shortly after final log
    setTimeout(() => setShotFeedback(null), 250);

    // Mark unit as used if requested (done after sequence so grid is hidden quickly)
    if (markUsed) {
      setTurnState((prev) => markUnitUsed(prev, attackerId));
      await sleep(120);
    }

    return true;
  };


  // Attempt a bayonet action: move one step toward the target if needed,
  // or perform the melee attack when adjacent. Movement that reaches
  // adjacency will set `bayonetChargeRef` so the attack continues in an effect.
  const performBayonet = (attackerId: string, targetId: string) => {
    const attacker = units.find((u) => u.id === attackerId);
    const target = units.find((u) => u.id === targetId);
    if (!attacker || !target) return;

    if (attacker.type !== "infantry" || target.type !== "infantry") return;

    // If already adjacent, perform the attack immediately
    if (isAdjacent(attacker, target)) {
      performBayonetAttack(attackerId, targetId);
      return;
    }

    // Not adjacent: attempt a one-step approach (max charge distance = 2)
    const distance = dist(
      { x: attacker.x, y: attacker.y },
      { x: target.x, y: target.y },
    );
    if (distance > 2) {
      // Too far to attempt a charge
      return;
    }

    const dx = target.x - attacker.x;
    const dy = target.y - attacker.y;
    const dirX = dx !== 0 ? Math.sign(dx) : 0;
    const dirY = dy !== 0 ? Math.sign(dy) : 0;

    const moveX = attacker.x + dirX;
    const moveY = attacker.y + dirY;
    const occupiedSet = new Set(units.map((u) => posKey({ x: u.x, y: u.y })));
    const moveKey = posKey({ x: moveX, y: moveY });

    // If the step is free, move and set the charge ref so the effect continues
    if (!occupiedSet.has(moveKey)) {
      setUnits((prev) => prev.map((u) => (u.id === attackerId ? { ...u, x: moveX, y: moveY } : u)));
      setLogs((prev) => [
        ...prev,
        createLogEntry(turnState.roundNumber, generateBayonetChargeLog(attacker.name)),
      ]);
      // Store the intent so the bayonet continuation effect can pick it up
      bayonetChargeRef.current = { attackerId, targetId };
      return;
    }

    // If the step is blocked, still register the intent so it can retry later
    bayonetChargeRef.current = { attackerId, targetId };
    return;
  };

  // Perform the resolved bayonet melee attack (async to allow paced logs)
  const performBayonetAttack = async (attackerId: string, targetId: string) => {
    const attacker = units.find((u) => u.id === attackerId);
    const target = units.find((u) => u.id === targetId);
    if (!attacker || !target) return;
    if (attacker.type !== "infantry" || target.type !== "infantry") return;

    // Announce charge and fight
    setLogs((prev) => [
      ...prev,
      createLogEntry(turnState.roundNumber, generateBayonetChargeLog(attacker.name)),
    ]);
    await sleep(140);

    setLogs((prev) => [
      ...prev,
      createLogEntry(turnState.roundNumber, generateBayonetFightLog(attacker.name, target.name)),
    ]);
    await sleep(140);

    // Resolve melee combat
    const combat = calculateMeleeCombat(attacker, target);

    // Apply damage to loser and attempt to retreat
    const occupiedSet = new Set(units.map((u) => posKey({ x: u.x, y: u.y })));
    const retreatPos = findRetreatPosition(combat.loser, combat.winner, 10, occupiedSet);

    setUnits((prev) =>
      prev.map((u) => {
        if (u.id === combat.loser.id) {
          const newHp = Math.max(0, u.hp - combat.damage);
          // Slight morale hit from losing melee
          const newMorale = Math.max(0, u.morale - Math.floor(Math.random() * 16 + 5));
          const newPanic = newHp > 0 && newMorale === 0 && u.panicState === "none" ? (Math.random() < 0.5 ? "retreating" : "panic_fire") : u.panicState;
          return {
            ...u,
            hp: newHp,
            morale: newMorale,
            panicState: newPanic,
            x: retreatPos ? retreatPos.x : u.x,
            y: retreatPos ? retreatPos.y : u.y,
          };
        }
        return u;
      }),
    );

    // Win log
    setLogs((prev) => [
      ...prev,
      createLogEntry(turnState.roundNumber, generateBayonetWinLog(combat.winner.name, combat.loser.name)),
    ]);

    await sleep(140);

    // Retreat log
    setLogs((prev) => [
      ...prev,
      createLogEntry(turnState.roundNumber, generateBayonetRetreatLog(combat.loser.name)),
    ]);

    await sleep(140);

    // Panic log
    setLogs((prev) => [
      ...prev,
      createLogEntry(
        turnState.roundNumber,
        generatePanicLog(combat.loser.name),
      ),
    ]);

    // Mark attacker as used
    setTurnState((prev) => markUnitUsed(prev, attackerId));
    await sleep(120);
  };

  // Handle bayonet charge continuation after movement
  useEffect(() => {
    if (bayonetChargeRef.current) {
      const { attackerId, targetId } = bayonetChargeRef.current;
      bayonetChargeRef.current = null; // Clear ref
      
      // Check current state after movement
      const attacker = units.find((u) => u.id === attackerId);
      const target = units.find((u) => u.id === targetId);
      
      if (attacker && target) {
        if (isAdjacent(attacker, target)) {
          // Now adjacent, perform bayonet attack
          performBayonetAttack(attackerId, targetId);
        } else {
          // Still not adjacent, continue moving
          const distance = dist(
            { x: attacker.x, y: attacker.y },
            { x: target.x, y: target.y },
          );
          if (distance <= 2) {
            // Still in range, continue charge
            performBayonet(attackerId, targetId);
          }
        }
      }
    }
  }, [units]);


  const handleClearSelection = () => {
    setSelectedUnitId(null);
  };

  const selectedUnit = selectedUnitId
    ? units.find((u) => u.id === selectedUnitId) ?? null
    : null;

  return (
    <div style={{ minHeight: "100dvh", background: "#111" }}>
      <div style={{ padding: 12, color: "white", fontFamily: "system-ui" }}>
        <div style={{ fontSize: 18, fontWeight: 700 }}>Nap Tactics</div>
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            marginTop: 8,
            color: currentUnit
              ? currentUnit.team === "A"
                ? "#4A9EFF"
                : "#FF6B6B"
              : "#999",
          }}
        >
          Round {turnState.roundNumber} - {turnState.phase === "panic" ? "Panic Phase" : "Normal Phase"}
          <span style={{ fontSize: 13, marginLeft: 10, padding: "2px 8px", borderRadius: 6, background: turnState.currentPlayer === "A" ? "rgba(74,158,255,0.12)" : "rgba(255,107,107,0.12)", color: turnState.currentPlayer === "A" ? "#4A9EFF" : "#FF6B6B", border: "1px solid rgba(255,255,255,0.06)", verticalAlign: "middle" }}>
            Player: {turnState.currentPlayer}
          </span>
          {currentUnit && (
            <span style={{ fontSize: 14, opacity: 0.8, marginLeft: 8 }}>
              : {currentUnit.name} ({currentUnit.id})'s turn
            </span>
          )}
          {remainingUnits.length > 0 && (
            <span style={{ fontSize: 12, opacity: 0.7, marginLeft: 8 }}>
              ({remainingUnits.length} unit{remainingUnits.length !== 1 ? "s" : ""} remaining this round)
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 4, alignItems: "center" }}>
          <div style={{ opacity: 0.8, fontSize: 12 }}>
            API: {apiStatus}
          </div>
          <button
            onClick={() => setDebugMode(!debugMode)}
            style={{
              padding: "4px 8px",
              fontSize: 11,
              background: debugMode ? "#4CAF50" : "rgba(255,255,255,0.1)",
              color: "white",
              border: "1px solid rgba(255,255,255,0.2)",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            Debug: {debugMode ? "ON" : "OFF"}
          </button>
          <button
            onClick={() => setDumbAiEnabled(!dumbAiEnabled)}
            style={{
              padding: "4px 8px",
              fontSize: 11,
              background: dumbAiEnabled ? "#4CAF50" : "rgba(255,255,255,0.1)",
              color: "white",
              border: "1px solid rgba(255,255,255,0.2)",
              borderRadius: 4,
              cursor: "pointer",
            }}
          >
            Dumb AI: {dumbAiEnabled ? "ON" : "OFF"}
          </button>
        </div>
        {notification && (
          <div
            style={{
              marginTop: 8,
              padding: 8,
              background: "rgba(255, 100, 100, 0.2)",
              border: "1px solid rgba(255, 100, 100, 0.5)",
              borderRadius: 4,
              color: "#FF6B6B",
              fontSize: 14,
            }}
          >
            {notification}
          </div>
        )}
        {gameWon && (
          <div
            style={{
              marginTop: 8,
              padding: 12,
              background: "rgba(76, 175, 80, 0.2)",
              border: "2px solid rgba(76, 175, 80, 0.8)",
              borderRadius: 4,
              color: "#4CAF50",
              fontSize: 16,
              fontWeight: 700,
            }}
          >
            🎯 MATCH OVER: {gameWon.winner ? `Team ${gameWon.winner} wins!` : "Draw!"} ({gameWon.condition})
          </div>
        )}
      </div>

      <div className="appMain">
        <div className="boardArea">
          <IsoBoard
            size={10}
            units={units}
            selectedUnitId={selectedUnitId}
            reachable={reachable}
            attackableUnits={attackableUnits}
            attackRangeTiles={attackRangeTiles}
            bayonetRangeTiles={bayonetRangeTiles}
            hoveredUnitId={hoveredUnitId}
            onTileClick={handleTileClick}
            onUnitClick={handleUnitClick}
            onUnitHover={setHoveredUnitId}
            shotFeedback={shotFeedback}
          />
        </div>

        <div className="sidePanel">
          <UnitCard
            unit={selectedUnit}
            actionMode={actionMode}
            onActionModeChange={setActionMode}
            attackableUnits={attackableUnits}
            canAct={
              selectedUnit !== null &&
              selectedUnit.id === turnState.currentUnitId &&
              !turnState.usedUnitIds.has(selectedUnit.id) &&
              selectedUnit.panicState === "none" &&
              selectedUnit.hp > 0
            }
          />
          <LogDisplay logs={logs} units={units} />
        </div>
      </div>

      <BottomPanel
        selectedUnitId={selectedUnitId}
        units={units}
        onClear={handleClearSelection}
      />
    </div>
  );
}
