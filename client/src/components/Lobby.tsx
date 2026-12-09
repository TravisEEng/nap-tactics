import { useState } from "react";
import { API_BASE, createMatch, joinMatch, getPlayerId } from "../api/multiplayer";

export function Lobby({ onJoined }: { onJoined: (opts: { matchId: string; playerId: string; team?: string }) => void }) {
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);
  const playerId = getPlayerId();

  const handleCreate = async () => {
    try {
      setLoading(true);
      const data = await createMatch();
      // Auto-join created match
      const joinResp = await fetch(`${API_BASE}/matches/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ joinCode: data.joinCode }),
      });
      const j = await joinResp.json();
      onJoined({ matchId: j.matchId, playerId: j.playerId, team: j.team });
    } catch (e) {
      console.error(e);
      alert("Failed to create/join match");
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    try {
      setLoading(true);
      const resp = await joinMatch(joinCode);
      onJoined({ matchId: resp.matchId, playerId: resp.playerId, team: resp.team });
    } catch (e) {
      console.error(e);
      alert("Failed to join match");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: 12 }}>
      <div style={{ marginBottom: 8 }}>
        <button onClick={handleCreate} disabled={loading} style={{ marginRight: 8 }}>Create Match</button>
        <span style={{ fontSize: 12, color: "#ccc" }}>Your PlayerId: {playerId}</span>
      </div>
      <div>
        <input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} placeholder="Join Code" />
        <button onClick={handleJoin} disabled={loading || !joinCode}>Join</button>
      </div>
    </div>
  );
}
