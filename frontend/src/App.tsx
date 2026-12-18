import React, { useEffect, useState } from 'react';
import { Backpack, Coins, Flame, Gem, LogOut, Play, ShieldAlert, ShoppingBag, Trophy, Users } from 'lucide-react';
import { apiFetch } from './api/client';
import { AdminPage } from './pages/AdminPage';
import { PowerUpGuide } from './components/PowerUpGuide';
import { ArenaView } from './pages/ArenaView';
import { InventoryPage } from './pages/InventoryPage';
import { ProgressionPage } from './pages/ProgressionPage';
import { ShopPage } from './pages/ShopPage';
import { SocialPage } from './pages/SocialPage';

type Tab = 'play' | 'shop' | 'locker' | 'progression' | 'social' | 'admin';

interface RoomSummary {
  id: string;
  code: string;
  arenaCode: string;
  playerCount: number;
  maxPlayers: number;
  aiFill: boolean;
  status: string;
  hostUserId: string;
  slots: Array<{ slot: number; name: string; isAi: boolean; ready: boolean }>;
  settings: { arenaCode: string; aiDifficulty: string; maxPlayers: number; aiFill: boolean; isPrivate: boolean };
}

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('bf_token'));
  const [user, setUser] = useState<{ id: string; username: string; role: string } | null>(null);
  const [wallets, setWallets] = useState<{ COINS: number; GEMS: number }>({ COINS: 0, GEMS: 0 });
  const [tab, setTab] = useState<Tab>('play');

  // Auth form
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('BlasterOne');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('Player123!');
  const [authError, setAuthError] = useState<string | null>(null);

  // Lobby / Match state
  const [arenaCode, setArenaCode] = useState<'GREEN_FOREST' | 'DESERT_TEMPLE' | 'FROZEN_CASTLE'>('GREEN_FOREST');
  const [aiDifficulty, setAiDifficulty] = useState<'easy' | 'normal' | 'hard'>('normal');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [aiFill, setAiFill] = useState(true);
  const [isPrivate, setIsPrivate] = useState(false);
  const [charColor, setCharColor] = useState<string>(() => localStorage.getItem('bf_char_color') ?? '#ef4444');
  const [joinCode, setJoinCode] = useState('');
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomSummary | null>(null);
  const [inMatchRoomId, setInMatchRoomId] = useState<string | null>(null);
  const [lobbyError, setLobbyError] = useState<string | null>(null);

  const loadMe = async (t: string) => {
    try {
      const me = await apiFetch<{ user: typeof user; wallets: typeof wallets }>('/auth/me', {}, t);
      setUser(me.user);
      if (me.wallets) setWallets(me.wallets);
    } catch {
      localStorage.removeItem('bf_token');
      setToken(null);
      setUser(null);
    }
  };

  const loadRooms = async (t: string) => {
    try {
      const res = await apiFetch<{ rooms: RoomSummary[] }>('/rooms', {}, t);
      setPublicRooms(res.rooms);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (token) {
      void loadMe(token);
      void loadRooms(token);
    }
  }, [token]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        authMode === 'login' ? { identifier, password } : { username: identifier, email, password };
      const res = await apiFetch<{ user: typeof user; accessToken: string }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      localStorage.setItem('bf_token', res.accessToken);
      setToken(res.accessToken);
      setUser(res.user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    }
  };

  const quickLogin = async (id: string, pw: string) => {
    setIdentifier(id);
    setPassword(pw);
    const res = await apiFetch<{ user: typeof user; accessToken: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: id, password: pw }),
    });
    localStorage.setItem('bf_token', res.accessToken);
    setToken(res.accessToken);
    setUser(res.user);
  };

  const launchSolo = async () => {
    if (!token) return;
    setLobbyError(null);
    try {
      const res = await apiFetch<{ room: RoomSummary }>(
        '/rooms/create',
        {
          method: 'POST',
          body: JSON.stringify({
            mode: 'solo',
            customColor: charColor,
            settings: { arenaCode, aiDifficulty, maxPlayers, aiFill: true },
          }),
        },
        token,
      );
      setInMatchRoomId(res.room.id);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Failed to launch solo match');
    }
  };

  const createOnlineRoom = async () => {
    if (!token) return;
    setLobbyError(null);
    try {
      const res = await apiFetch<{ room: RoomSummary }>(
        '/rooms/create',
        {
          method: 'POST',
          body: JSON.stringify({
            mode: 'online',
            customColor: charColor,
            settings: { arenaCode, aiDifficulty, maxPlayers, aiFill, isPrivate },
          }),
        },
        token,
      );
      setActiveRoom(res.room);
      void loadRooms(token);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Failed to create room');
    }
  };

  const joinRoom = async (codeOrId: string) => {
    if (!token || !codeOrId.trim()) return;
    setLobbyError(null);
    try {
      const res = await apiFetch<{ room: RoomSummary }>(
        '/rooms/join',
        { method: 'POST', body: JSON.stringify({ roomCodeOrId: codeOrId.trim(), customColor: charColor }) },
        token,
      );
      setActiveRoom(res.room);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Failed to join room');
    }
  };

  const startOnlineMatch = async () => {
    if (!token || !activeRoom) return;
    setLobbyError(null);
    try {
      const res = await apiFetch<{ room: RoomSummary }>(`/rooms/${activeRoom.id}/start`, { method: 'POST' }, token);
      setInMatchRoomId(res.room.id);
      setActiveRoom(null);
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Could not start match');
    }
  };

  if (!token || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-8 max-w-md w-full space-y-6 shadow-2xl">
          <div className="text-center space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-400 text-xs font-bold">
              <Flame className="w-4 h-4" /> 3D MULTIPLAYER ARENA
            </div>
            <h1 className="text-3xl font-black tracking-tight">BLASTFORGE ARENA</h1>
            <p className="text-sm text-slate-400">100% Procedural 3D • Authoritative Server • Tactical AI</p>
          </div>

          {authError && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-sm">{authError}</div>}

          <form onSubmit={handleAuth} className="space-y-3">
            <input
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Username or Email"
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm"
              required
            />
            {authMode === 'register' && (
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm"
                required
              />
            )}
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-4 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm"
              required
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold">
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div className="flex gap-2">
            <button
              onClick={() => quickLogin('BlasterOne', 'Player123!')}
              className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
            >
              Demo Player
            </button>
            <button
              onClick={() => quickLogin('BlastAdmin', 'Admin123!')}
              className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300"
            >
              Demo Admin
            </button>
          </div>

          <button
            onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}
            className="w-full text-center text-xs text-slate-400 hover:text-slate-200"
          >
            {authMode === 'login' ? "Don't have an account? Register" : 'Already have an account? Sign In'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Navbar */}
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <div className="font-black text-lg tracking-tight flex items-center gap-2 text-amber-400">
              <Flame className="w-5 h-5" /> BLASTFORGE
            </div>
            {!inMatchRoomId && (
              <nav className="flex flex-wrap gap-1">
                {(
                  [
                    ['play', 'Play', Play],
                    ['shop', 'Shop', ShoppingBag],
                    ['locker', 'Locker', Backpack],
                    ['progression', 'Season & Missions', Trophy],
                    ['social', 'Profile & Social', Users],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 transition ${
                      tab === id ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" /> {label}
                  </button>
                ))}
                {['admin', 'superadmin', 'moderator', 'liveops'].includes(user.role) && (
                  <button
                    onClick={() => setTab('admin')}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1.5 ${
                      tab === 'admin' ? 'bg-rose-500 text-white font-bold' : 'text-rose-300 hover:bg-slate-800'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4" /> Admin
                  </button>
                )}
              </nav>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 text-xs font-bold">
              <Coins className="w-3.5 h-3.5" /> {wallets.COINS}
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/15 text-purple-300 text-xs font-bold">
              <Gem className="w-3.5 h-3.5" /> {wallets.GEMS}
            </div>
            <span className="text-sm font-semibold text-slate-300">{user.username}</span>
            <button
              onClick={() => {
                localStorage.removeItem('bf_token');
                setToken(null);
                setUser(null);
                setInMatchRoomId(null);
              }}
              className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4">
        {inMatchRoomId ? (
          <ArenaView
            roomId={inMatchRoomId}
            token={token}
            currentUserId={user.id}
            onExit={() => {
              setInMatchRoomId(null);
              void loadMe(token);
            }}
          />
        ) : tab === 'play' ? (
          <div className="space-y-6">
            {lobbyError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-sm">{lobbyError}</div>
            )}

            {activeRoom ? (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 space-y-4 max-w-2xl mx-auto">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-xl font-bold">Room Code: <span className="text-amber-400 font-mono">{activeRoom.code}</span></h2>
                    <p className="text-xs text-slate-400">Arena: {activeRoom.settings.arenaCode} • Max {activeRoom.settings.maxPlayers} Players • AI Fill: {activeRoom.settings.aiFill ? 'ON' : 'OFF'}</p>
                  </div>
                  <button
                    onClick={async () => {
                      await apiFetch(`/rooms/${activeRoom.id}/leave`, { method: 'POST' }, token);
                      setActiveRoom(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs"
                  >
                    Leave Room
                  </button>
                </div>

                <div className="space-y-2">
                  {activeRoom.slots.map((s) => (
                    <div key={s.slot} className="flex items-center justify-between bg-slate-950/70 px-4 py-2.5 rounded-xl text-sm">
                      <span>{s.name}</span>
                      <span className={s.ready ? 'text-emerald-400 text-xs font-bold' : 'text-slate-400 text-xs'}>
                        {s.ready ? 'READY' : 'WAITING'}
                      </span>
                    </div>
                  ))}
                </div>

                {activeRoom.hostUserId === user.id && (
                  <button
                    onClick={startOnlineMatch}
                    className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                  >
                    Start Match (4–8 Participants)
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Match Configurator */}
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <h2 className="text-xl font-bold">Match Setup</h2>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <label className="space-y-1">
                      <span className="text-xs text-slate-400">Arena Theme</span>
                      <select
                        value={arenaCode}
                        onChange={(e) => setArenaCode(e.target.value as typeof arenaCode)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl"
                      >
                        <option value="GREEN_FOREST">Green Forest</option>
                        <option value="DESERT_TEMPLE">Desert Temple</option>
                        <option value="FROZEN_CASTLE">Frozen Castle</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-slate-400">AI Difficulty</span>
                      <select
                        value={aiDifficulty}
                        onChange={(e) => setAiDifficulty(e.target.value as typeof aiDifficulty)}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl"
                      >
                        <option value="easy">Easy</option>
                        <option value="normal">Normal (A*)</option>
                        <option value="hard">Hard (Tactical)</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-slate-400">Total Participants (4–8)</span>
                      <select
                        value={maxPlayers}
                        onChange={(e) => setMaxPlayers(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl"
                      >
                        {[4, 5, 6, 7, 8].map((n) => (
                          <option key={n} value={n}>{n} Players</option>
                        ))}
                      </select>
                    </label>
                    <div className="flex flex-col justify-end gap-2 pb-1">
                      <label className="flex items-center gap-2 text-xs">
                        <input type="checkbox" checked={aiFill} onChange={(e) => setAiFill(e.target.checked)} />
                        AI Fill Empty Slots (Online)
                      </label>
                      <label className="flex items-center gap-2 text-xs">
                        <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
                        Private Room
                      </label>
                    </div>
                  </div>

                  {/* Character Color Picker */}
                  <div className="space-y-1.5">
                    <span className="text-xs text-slate-400">Character Color</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#06b6d4', '#ec4899', '#f97316'].map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setCharColor(c);
                            localStorage.setItem('bf_char_color', c);
                          }}
                          className={`w-7 h-7 rounded-full border-2 transition ${
                            charColor.toLowerCase() === c ? 'border-white scale-110' : 'border-slate-700 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                          title={c}
                        />
                      ))}
                      <label className="flex items-center gap-1.5 text-xs text-slate-300 bg-slate-950 border border-slate-700 rounded-full px-2.5 py-1 cursor-pointer">
                        <input
                          type="color"
                          value={charColor}
                          onChange={(e) => {
                            setCharColor(e.target.value);
                            localStorage.setItem('bf_char_color', e.target.value);
                          }}
                          className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                        />
                        <span>Custom</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      onClick={launchSolo}
                      className="py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                    >
                      Solo vs AI
                    </button>
                    <button
                      onClick={createOnlineRoom}
                      className="py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold"
                    >
                      Create Online Room
                    </button>
                  </div>
                </div>

                {/* Join Public / Private Room */}
                <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <h2 className="text-xl font-bold">Join Multiplayer Room</h2>
                  <div className="flex gap-2">
                    <input
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      placeholder="Enter Room Code (e.g. A1B2C3)"
                      className="flex-1 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm uppercase"
                    />
                    <button
                      onClick={() => joinRoom(joinCode)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
                    >
                      Join
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>Public Lobbies</span>
                      <button onClick={() => loadRooms(token)} className="text-sky-400 hover:underline">Refresh</button>
                    </div>
                    {publicRooms.length === 0 && (
                      <div className="text-xs text-slate-500 py-4 text-center">No public rooms open right now. Create one!</div>
                    )}
                    {publicRooms.map((r) => (
                      <div key={r.id} className="flex items-center justify-between bg-slate-950/60 px-3 py-2.5 rounded-xl text-sm">
                        <div>
                          <span className="font-mono font-bold text-amber-400">{r.code}</span> • {r.arenaCode}
                          <div className="text-xs text-slate-400">{r.playerCount}/{r.maxPlayers} Humans</div>
                        </div>
                        <button onClick={() => joinRoom(r.id)} className="px-3 py-1 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold">
                          Join
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <PowerUpGuide />
          </div>
        ) : tab === 'shop' ? (
          <ShopPage token={token} onBalanceUpdate={() => loadMe(token)} />
        ) : tab === 'locker' ? (
          <InventoryPage token={token} />
        ) : tab === 'progression' ? (
          <ProgressionPage token={token} onBalanceUpdate={() => loadMe(token)} />
        ) : tab === 'social' ? (
          <SocialPage token={token} userId={user.id} />
        ) : (
          <AdminPage token={token} />
        )}
      </main>
    </div>
  );
}

export default App;
