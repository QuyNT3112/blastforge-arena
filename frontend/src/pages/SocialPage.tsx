import React, { useEffect, useState } from 'react';
import { Trophy, UserPlus, Users } from 'lucide-react';
import { apiFetch } from '../api/client';

interface Props {
  token: string;
  userId: string;
}

export const SocialPage: React.FC<Props> = ({ token, userId }) => {
  const [profileData, setProfileData] = useState<{
    user: { username: string };
    profile: { displayName: string; bio: string };
    stats: { totalMatches: number; totalWins: number; totalLosses: number; totalEliminations: number };
    progression: { playerLevel: number; totalXp: number };
    recentMatches: Array<{ id: string; matchCode: string; arenaCode: string; durationSeconds: number; endedAt: string }>;
  } | null>(null);
  const [friends, setFriends] = useState<Array<{ friendshipId: string; status: string; direction: string; user: { id: string; username: string } | null; level: number }>>([]);
  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<Array<{ id: string; username: string; level: number }>>([]);
  const [lbType, setLbType] = useState('wins');
  const [leaderboard, setLeaderboard] = useState<Array<{ userId: string; username: string; level: number; wins: number; eliminations: number; totalXp: number }>>([]);

  const loadAll = async () => {
    const [prof, fr, lb] = await Promise.all([
      apiFetch<typeof profileData>(`/social/profile/${userId}`, {}, token),
      apiFetch<{ friends: typeof friends }>('/social/friends', {}, token),
      apiFetch<{ leaderboard: typeof leaderboard }>(`/social/leaderboards?type=${lbType}`, {}, token),
    ]);
    setProfileData(prof);
    setFriends(fr.friends);
    setLeaderboard(lb.leaderboard);
  };

  useEffect(() => {
    void loadAll();
  }, [lbType]);

  const doSearch = async () => {
    const res = await apiFetch<{ players: typeof searchResults }>(`/social/search?q=${encodeURIComponent(searchQ)}`, {}, token);
    setSearchResults(res.players);
  };

  const sendFriendRequest = async (targetUserId: string) => {
    await apiFetch('/social/friends/request', { method: 'POST', body: JSON.stringify({ targetUserId }) }, token);
    await loadAll();
  };

  const respondFriend = async (friendshipId: string, accept: boolean) => {
    await apiFetch(`/social/friends/${friendshipId}/respond`, { method: 'POST', body: JSON.stringify({ accept }) }, token);
    await loadAll();
  };

  const winRate =
    profileData && profileData.stats.totalMatches > 0
      ? Math.round((profileData.stats.totalWins / profileData.stats.totalMatches) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {profileData && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <div className="text-xs text-slate-400">Player</div>
            <div className="text-xl font-bold">{profileData.profile.displayName}</div>
            <div className="text-xs text-amber-400">Level {profileData.progression.playerLevel}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Matches</div>
            <div className="text-xl font-bold">{profileData.stats.totalMatches}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Wins</div>
            <div className="text-xl font-bold text-emerald-400">{profileData.stats.totalWins}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Eliminations</div>
            <div className="text-xl font-bold text-rose-400">{profileData.stats.totalEliminations}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Win Rate</div>
            <div className="text-xl font-bold text-sky-400">{winRate}%</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Friends & Search */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h2 className="text-lg font-bold flex items-center gap-2"><Users className="w-5 h-5 text-sky-400" /> Friends & Search</h2>
          <div className="flex gap-2">
            <input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Find player by username..."
              className="flex-1 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-sm"
            />
            <button onClick={doSearch} className="px-4 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-bold text-sm">
              Search
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="space-y-1.5 border-b border-slate-800 pb-3">
              {searchResults.map((p) => (
                <div key={p.id} className="flex items-center justify-between bg-slate-950/60 px-3 py-2 rounded-lg text-sm">
                  <span>{p.username} (Lvl {p.level})</span>
                  <button
                    onClick={() => sendFriendRequest(p.id)}
                    className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300 text-xs flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            {friends.length === 0 && <div className="text-xs text-slate-500">No friends yet. Search above to add players!</div>}
            {friends.map((f) => (
              <div key={f.friendshipId} className="flex items-center justify-between bg-slate-950/60 px-3 py-2 rounded-lg text-sm">
                <span>{f.user?.username ?? 'Player'} (Lvl {f.level})</span>
                {f.status === 'pending' && f.direction === 'incoming' ? (
                  <div className="flex gap-1.5">
                    <button onClick={() => respondFriend(f.friendshipId, true)} className="px-2 py-1 rounded bg-emerald-500 text-slate-950 text-xs font-bold">Accept</button>
                    <button onClick={() => respondFriend(f.friendshipId, false)} className="px-2 py-1 rounded bg-slate-700 text-xs">Decline</button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 uppercase">{f.status}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Leaderboards */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold flex items-center gap-2"><Trophy className="w-5 h-5 text-amber-400" /> Leaderboards</h2>
            <select
              value={lbType}
              onChange={(e) => setLbType(e.target.value)}
              className="px-3 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs"
            >
              <option value="wins">Most Wins</option>
              <option value="eliminations">Most Eliminations</option>
              <option value="xp">Highest XP</option>
            </select>
          </div>
          <div className="space-y-2">
            {leaderboard.map((row, idx) => (
              <div key={row.userId} className="flex items-center justify-between bg-slate-950/60 px-3 py-2 rounded-lg text-sm">
                <div className="flex items-center gap-3">
                  <span className="text-amber-400 font-bold w-6">#{idx + 1}</span>
                  <span className="font-medium">{row.username}</span>
                  <span className="text-xs text-slate-500">Lvl {row.level}</span>
                </div>
                <div className="text-xs font-bold text-sky-300">
                  {row.wins} W • {row.eliminations} KO • {row.totalXp} XP
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
