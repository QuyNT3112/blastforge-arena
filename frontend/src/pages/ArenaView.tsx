import React, { useEffect, useRef, useState } from 'react';
import { Bomb, Flame, Heart, Shield, Trophy, Zap } from 'lucide-react';
import { WS_BASE } from '../api/client';
import { ArenaCanvas3D, Snapshot } from '../three/ArenaCanvas3D';
import { PowerUpGuide } from '../components/PowerUpGuide';

interface Props {
  roomId: string;
  token: string;
  currentUserId: string;
  onExit: () => void;
}

export const ArenaView: React.FC<Props> = ({ roomId, token, currentUserId, onExit }) => {
  const [snapshot, setSnapshot] = useState<Snapshot & {
    timeRemaining?: number;
    status?: string;
    winnerId?: string | null;
    isDraw?: boolean;
    players: Array<Snapshot['players'][number] & {
      lives: number;
      maxBombs: number;
      bombRange: number;
      speed: number;
      hasRemote: boolean;
      hasKick: boolean;
      hasBombPass: boolean;
      eliminations: number;
      finalRank: number | null;
    }>;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const pendingBombRef = useRef(false);
  const pendingDetonateRef = useRef(false);

  useEffect(() => {
    const ws = new WebSocket(`${WS_BASE}?token=${encodeURIComponent(token)}&roomId=${encodeURIComponent(roomId)}`);
    wsRef.current = ws;

    const sendInput = (placeBomb = false, detonateRemote = false) => {
      if (ws.readyState !== WebSocket.OPEN) {
        if (placeBomb) pendingBombRef.current = true;
        if (detonateRemote) pendingDetonateRef.current = true;
        return;
      }
      const keys = keysRef.current;
      let move: 'none' | 'up' | 'down' | 'left' | 'right' = 'none';
      if (keys.has('KeyW') || keys.has('ArrowUp')) move = 'up';
      else if (keys.has('KeyS') || keys.has('ArrowDown')) move = 'down';
      else if (keys.has('KeyA') || keys.has('ArrowLeft')) move = 'left';
      else if (keys.has('KeyD') || keys.has('ArrowRight')) move = 'right';

      const doBomb = placeBomb || pendingBombRef.current;
      const doDetonate = detonateRemote || pendingDetonateRef.current;
      pendingBombRef.current = false;
      pendingDetonateRef.current = false;

      ws.send(JSON.stringify({ type: 'player_input', move, placeBomb: doBomb, detonateRemote: doDetonate }));
    };

    ws.onopen = () => {
      if (pendingBombRef.current || pendingDetonateRef.current || keysRef.current.size > 0) {
        sendInput(false, false);
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'game_snapshot') {
          setSnapshot(msg.snapshot);
        }
      } catch {
        // ignore
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keysRef.current.add(e.code);
      sendInput(e.code === 'Space', e.code === 'KeyE');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      sendInput(false, false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const interval = setInterval(() => sendInput(false, false), 60);

    return () => {
      clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      ws.close();
    };
  }, [roomId, token]);

  const me = snapshot?.players.find((p) => p.userId === currentUserId);
  const winner = snapshot?.players.find((p) => p.id === snapshot.winnerId);

  return (
    <div className="flex flex-col gap-3 h-[calc(100vh-110px)]">
      {/* Top HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 rounded-xl px-4 py-2.5">
        <div className="flex items-center gap-4">
          <span className="text-amber-400 font-bold tracking-wide">
            TIME: {snapshot?.timeRemaining ?? '--'}s
          </span>
          {me && (
            <div className="flex items-center gap-3 text-sm">
              <span className="flex items-center gap-1 text-rose-400"><Heart className="w-4 h-4" /> {me.lives}</span>
              <span className="flex items-center gap-1 text-sky-400"><Bomb className="w-4 h-4" /> {me.maxBombs}</span>
              <span className="flex items-center gap-1 text-orange-400"><Flame className="w-4 h-4" /> {me.bombRange}</span>
              <span className="flex items-center gap-1 text-emerald-400"><Zap className="w-4 h-4" /> {me.speed}</span>
              {me.hasShield && <span className="px-2 py-0.5 bg-cyan-500/20 text-cyan-300 rounded text-xs flex items-center gap-1"><Shield className="w-3 h-3" /> Shield</span>}
              {me.hasRemote && <span className="px-2 py-0.5 bg-purple-500/20 text-purple-300 rounded text-xs">Remote (E)</span>}
              {me.hasKick && <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 rounded text-xs">Kick</span>}
              {me.hasBombPass && <span className="px-2 py-0.5 bg-pink-500/20 text-pink-300 rounded text-xs">Bomb Pass</span>}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span>WASD / Arrows: Move • Space: Bomb • E: Remote Detonate</span>
          <button onClick={onExit} className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium">
            Leave Match
          </button>
        </div>
      </div>

      {/* Main 3D Viewport + Sidebar */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-3 min-h-0">
        <div className="lg:col-span-3 relative min-h-[480px]">
          <ArenaCanvas3D snapshot={snapshot} />

          {me && !me.alive && snapshot?.status !== 'finished' && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-slate-950/90 border border-rose-500/50 px-5 py-2 rounded-full text-rose-300 text-sm font-semibold">
              You were eliminated — Spectating remaining survivors
            </div>
          )}

          {snapshot?.status === 'finished' && (
            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 rounded-xl">
              <div className="bg-slate-900 border border-amber-500/40 rounded-2xl p-6 max-w-md w-full text-center space-y-4">
                <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
                <h2 className="text-2xl font-bold">
                  {snapshot.isDraw ? 'Match Draw!' : `${winner?.name ?? 'Champion'} Wins!`}
                </h2>
                <div className="space-y-1.5 text-left text-sm">
                  {[...snapshot.players]
                    .sort((a, b) => (a.finalRank ?? 9) - (b.finalRank ?? 9))
                    .map((p) => (
                      <div key={p.id} className="flex justify-between bg-slate-800/70 px-3 py-1.5 rounded-lg">
                        <span>#{p.finalRank ?? 1} {p.name}</span>
                        <span className="text-amber-300">{p.eliminations} KOs</span>
                      </div>
                    ))}
                </div>
                <button
                  onClick={onExit}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                >
                  Return to Lobby
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Participants */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 space-y-2 overflow-y-auto">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Participants</h3>
          {snapshot?.players.map((p) => (
            <div
              key={p.id}
              className={`flex items-center justify-between px-3 py-2 rounded-lg border ${
                p.alive ? 'bg-slate-800/60 border-slate-700' : 'bg-slate-950/60 border-slate-800/60 opacity-50'
              }`}
            >
              <div>
                <div className="text-sm font-medium">{p.name}</div>
                <div className="text-xs text-slate-400">{p.alive ? 'Alive' : `Eliminated (#${p.finalRank ?? '-'})`}</div>
              </div>
              <div className="text-xs font-bold text-amber-400">{p.eliminations} KO</div>
            </div>
          ))}
          <div className="pt-2">
            <PowerUpGuide compact />
          </div>
        </div>
      </div>
    </div>
  );
};
