from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, Any, List, Optional
from uuid import uuid4
import secrets
import time

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class UnitModel(BaseModel):
    id: str
    team: str
    x: int
    y: int
    hp: int
    morale: int
    ammo: int
    panicState: str
    type: str
    name: str


class TurnStateModel(BaseModel):
    currentPlayer: str
    currentUnitId: Optional[str]
    usedUnitIds: List[str]
    roundNumber: int


class MatchState(BaseModel):
    id: str
    joinCode: str
    players: Dict[str, str]  # playerId -> team (A/B)
    units: List[UnitModel]
    turnState: TurnStateModel
    version: int
    events: List[Dict[str, Any]]
    processedClientActions: Dict[str, Any]


MATCHES: Dict[str, MatchState] = {}


def make_join_code() -> str:
    return secrets.token_hex(2).upper()


def create_default_units() -> List[UnitModel]:
    # Minimal initial units: 2 per team, simple placements
    return [
        UnitModel(id=str(uuid4()), team="A", x=1, y=1, hp=100, morale=100, ammo=5, panicState="none", type="infantry", name="A1"),
        UnitModel(id=str(uuid4()), team="A", x=1, y=3, hp=100, morale=100, ammo=5, panicState="none", type="infantry", name="A2"),
        UnitModel(id=str(uuid4()), team="B", x=8, y=8, hp=100, morale=100, ammo=5, panicState="none", type="infantry", name="B1"),
        UnitModel(id=str(uuid4()), team="B", x=8, y=6, hp=100, morale=100, ammo=5, panicState="none", type="infantry", name="B2"),
    ]


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/matches")
def create_match():
    match_id = str(uuid4())
    join_code = make_join_code()
    units = create_default_units()
    # initial turn state: Player A starts
    turn = TurnStateModel(currentPlayer="A", currentUnitId=None, usedUnitIds=[], roundNumber=1)
    match = MatchState(id=match_id, joinCode=join_code, players={}, units=units, turnState=turn, version=1, events=[], processedClientActions={})
    MATCHES[match_id] = match
    return {"matchId": match_id, "joinCode": join_code}


class JoinRequest(BaseModel):
    joinCode: str


@app.post("/matches/join")
def join_match(req: JoinRequest):
    # Find match by joinCode
    for m in MATCHES.values():
        if m.joinCode == req.joinCode:
            # Assign playerId and team: first joiner A, second B
            player_id = str(uuid4())
            if "A" not in m.players.values():
                team = "A"
            elif "B" not in m.players.values():
                team = "B"
            else:
                # Spectator support not implemented
                raise HTTPException(status_code=400, detail="Match full")
            m.players[player_id] = team
            m.events.append({"time": time.time(), "type": "player_join", "playerId": player_id, "team": team})
            return {"matchId": m.id, "playerId": player_id, "team": team}
    raise HTTPException(status_code=404, detail="Match not found")


@app.get("/matches/{match_id}")
def get_match(match_id: str):
    m = MATCHES.get(match_id)
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")
    return {"match": m.dict()}


class ActionBase(BaseModel):
    type: str
    actorId: str


class MoveAction(ActionBase):
    toX: int
    toY: int


class ActionEnvelope(BaseModel):
    action: Dict[str, Any]
    playerId: str
    expectedVersion: int
    clientActionId: str


def manhattan(a: Dict[str, int], b: Dict[str, int]) -> int:
    return abs(a["x"] - b["x"]) + abs(a["y"] - b["y"])


@app.post("/matches/{match_id}/actions")
def post_action(match_id: str, envelope: ActionEnvelope):
    m = MATCHES.get(match_id)
    if not m:
        raise HTTPException(status_code=404, detail="Match not found")

    # Version / idempotency checks
    if envelope.clientActionId in m.processedClientActions:
        return {"status": "ok", "result": m.processedClientActions[envelope.clientActionId], "match": m.dict()}

    if envelope.expectedVersion != m.version:
        raise HTTPException(status_code=409, detail={"message": "version_mismatch", "currentVersion": m.version})

    # Validate player is in match
    player_team = m.players.get(envelope.playerId)
    if not player_team:
        raise HTTPException(status_code=403, detail="player_not_in_match")

    action = envelope.action
    act_type = action.get("type")

    # Only support MOVE for now
    if act_type == "MOVE":
        actorId = action.get("actorId")
        toX = action.get("toX")
        toY = action.get("toY")

        # Find actor unit
        actor = next((u for u in m.units if u.id == actorId), None)
        if not actor:
            raise HTTPException(status_code=400, detail="actor_not_found")

        if actor.team != player_team:
            raise HTTPException(status_code=403, detail="unit_not_owned_by_player")

        if actor.hp <= 0:
            raise HTTPException(status_code=400, detail="unit_dead")

        # Check it's this player's turn
        if m.turnState.currentPlayer != player_team:
            raise HTTPException(status_code=403, detail="not_your_turn")

        # Check unit not used already
        if actor.id in m.turnState.usedUnitIds:
            raise HTTPException(status_code=400, detail="unit_already_used")

        # Simple movement legality: manhattan distance <= 3 (movement points)
        dist = abs(actor.x - toX) + abs(actor.y - toY)
        if dist > 3:
            raise HTTPException(status_code=400, detail="move_too_far")

        # Check destination not occupied
        occupied = any((u.hp > 0 and u.x == toX and u.y == toY and u.id != actor.id) for u in m.units)
        if occupied:
            raise HTTPException(status_code=400, detail="destination_occupied")

        # Apply move
        for u in m.units:
            if u.id == actor.id:
                u.x = toX
                u.y = toY

        # Mark used
        m.turnState.usedUnitIds.append(actor.id)

        # Append event/log
        ev = {"time": time.time(), "type": "move", "actorId": actor.id, "playerId": envelope.playerId, "to": {"x": toX, "y": toY}, "turn": m.turnState.roundNumber}
        m.events.append(ev)

        # Bump version
        m.version += 1

        result = {"ok": True, "event": ev}
        m.processedClientActions[envelope.clientActionId] = result
        return {"status": "ok", "result": result, "match": m.dict()}

    else:
        raise HTTPException(status_code=400, detail="unsupported_action_type")
