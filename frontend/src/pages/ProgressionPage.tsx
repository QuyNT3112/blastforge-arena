import React, { useEffect, useState } from 'react';
import { Award, Calendar, Crown, Flame } from 'lucide-react';
import { apiFetch } from '../api/client';

interface OverviewData {
  progression: { playerLevel: number; totalXp: number; nextLevelXp: number };
  missions: Array<{
    missionId: string;
    progress: number;
    status: string;
    definition: { missionName: string; description: string; targetValue: number; resetPeriod: string; rewardCoins: number; rewardXp: number };
  }>;
  achievements: Array<{
    id: string;
    achievementName: string;
    description: string;
    targetValue: number;
    progress: number;
    unlockedAt: string | null;
    rewardCoins: number;
    rewardGems: number;
  }>;
  dailyLogin: { streak: number; claimedToday: boolean };
  battlePass: {
    season: {
      seasonName: string;
      theme: string;
      premiumPriceGems: number;
      tiers: Array<{
        tierNumber: number;
        requiredXp: number;
        freeReward: { type: string; amount?: number; label?: string };
        premiumReward: { type: string; amount?: number; label?: string };
      }>;
    };
    playerState: { isPremium: boolean; xp: number; claimedFree: number[]; claimedPremium: number[] };
  };
  events: Array<{ id: string; eventName: string; description: string; status: string }>;
}

interface Props {
  token: string;
  onBalanceUpdate: () => void;
}

export const ProgressionPage: React.FC<Props> = ({ token, onBalanceUpdate }) => {
  const [data, setData] = useState<OverviewData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch<OverviewData>('/progression/overview', {}, token);
    setData(res);
  };

  useEffect(() => {
    void load();
  }, []);

  const claimDaily = async () => {
    try {
      const res = await apiFetch<{ streak: number }>('/progression/daily-login/claim', { method: 'POST' }, token);
      setMsg(`Claimed Daily Login Streak Day ${res.streak}!`);
      onBalanceUpdate();
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Claim failed');
    }
  };

  const claimMission = async (missionId: string) => {
    try {
      await apiFetch(`/progression/missions/${missionId}/claim`, { method: 'POST' }, token);
      setMsg('Mission reward claimed!');
      onBalanceUpdate();
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Claim failed');
    }
  };

  const unlockPremiumBp = async () => {
    try {
      await apiFetch('/progression/battle-pass/unlock-premium', { method: 'POST' }, token);
      setMsg('Premium Battle Pass unlocked!');
      onBalanceUpdate();
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Upgrade failed');
    }
  };

  const claimBpTier = async (tierNumber: number, track: 'free' | 'premium') => {
    try {
      await apiFetch(
        '/progression/battle-pass/claim',
        { method: 'POST', body: JSON.stringify({ tierNumber, track }) },
        token,
      );
      setMsg(`Claimed Tier ${tierNumber} (${track})!`);
      onBalanceUpdate();
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Claim failed');
    }
  };

  if (!data) return <div className="text-slate-400">Loading progression...</div>;

  return (
    <div className="space-y-6">
      {msg && <div className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-sm">{msg}</div>}

      {/* Top Level + Daily Login + Active Events */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-400 uppercase">Player Level</div>
          <div className="text-3xl font-black text-amber-400 mt-1">LVL {data.progression.playerLevel}</div>
          <div className="text-xs text-slate-400 mt-1">Total XP: {data.progression.totalXp}</div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400 uppercase flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Daily Login</div>
            <div className="text-xl font-bold mt-1">Streak: {data.dailyLogin.streak} Days</div>
          </div>
          <button
            disabled={data.dailyLogin.claimedToday}
            onClick={claimDaily}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              data.dailyLogin.claimedToday ? 'bg-slate-800 text-slate-500' : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            {data.dailyLogin.claimedToday ? 'Claimed' : 'Claim Daily'}
          </button>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-sky-400 uppercase flex items-center gap-1"><Flame className="w-3.5 h-3.5" /> Live Event</div>
          {data.events.map((ev) => (
            <div key={ev.id} className="mt-1">
              <div className="font-bold">{ev.eventName}</div>
              <div className="text-xs text-slate-400">{ev.description}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Battle Pass */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-400" /> {data.battlePass.season.seasonName}
            </h2>
            <p className="text-xs text-slate-400">
              Battle Pass XP: {data.battlePass.playerState.xp} • Theme: {data.battlePass.season.theme}
            </p>
          </div>
          {!data.battlePass.playerState.isPremium ? (
            <button
              onClick={unlockPremiumBp}
              className="px-4 py-2 rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-xs font-bold"
            >
              Unlock Premium ({data.battlePass.season.premiumPriceGems} GEMS)
            </button>
          ) : (
            <span className="px-3 py-1 rounded-full bg-purple-500/20 text-purple-300 text-xs font-bold">
              Premium Active
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {data.battlePass.season.tiers.map((tier) => {
            const unlocked = data.battlePass.playerState.xp >= tier.requiredXp;
            const freeClaimed = data.battlePass.playerState.claimedFree.includes(tier.tierNumber);
            const premClaimed = data.battlePass.playerState.claimedPremium.includes(tier.tierNumber);
            return (
              <div key={tier.tierNumber} className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 space-y-2 text-xs">
                <div className="flex justify-between font-bold">
                  <span>Tier {tier.tierNumber}</span>
                  <span className="text-slate-500">{tier.requiredXp} XP</span>
                </div>
                <button
                  disabled={!unlocked || freeClaimed}
                  onClick={() => claimBpTier(tier.tierNumber, 'free')}
                  className={`w-full py-1.5 rounded-lg font-medium ${
                    freeClaimed
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : unlocked
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  Free: {tier.freeReward.amount ?? tier.freeReward.label} {tier.freeReward.type === 'COINS' ? 'Coins' : ''}
                </button>
                <button
                  disabled={!unlocked || !data.battlePass.playerState.isPremium || premClaimed}
                  onClick={() => claimBpTier(tier.tierNumber, 'premium')}
                  className={`w-full py-1.5 rounded-lg font-medium ${
                    premClaimed
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : unlocked && data.battlePass.playerState.isPremium
                        ? 'bg-purple-500 text-white font-bold'
                        : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  Pro: {tier.premiumReward.label ?? `${tier.premiumReward.amount} Gems`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Missions & Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-lg font-bold">Missions</h2>
          {data.missions.map((m) => (
            <div key={m.missionId} className="flex items-center justify-between bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <div>
                <div className="text-sm font-semibold">
                  {m.definition.missionName} <span className="text-xs text-slate-500 uppercase">({m.definition.resetPeriod})</span>
                </div>
                <div className="text-xs text-slate-400">{m.definition.description}</div>
                <div className="text-xs text-amber-400 mt-1">
                  Progress: {m.progress}/{m.definition.targetValue} • Reward: {m.definition.rewardCoins} Coins, {m.definition.rewardXp} XP
                </div>
              </div>
              {m.status === 'completed' ? (
                <button onClick={() => claimMission(m.missionId)} className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold">
                  Claim
                </button>
              ) : (
                <span className="text-xs text-slate-400 uppercase">{m.status}</span>
              )}
            </div>
          ))}
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2"><Award className="w-5 h-5 text-amber-400" /> Achievements</h2>
          {data.achievements.map((a) => (
            <div key={a.id} className="flex items-center justify-between bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <div>
                <div className="text-sm font-semibold">{a.achievementName}</div>
                <div className="text-xs text-slate-400">{a.description}</div>
                <div className="text-xs text-sky-400 mt-1">
                  {Math.min(a.progress, a.targetValue)}/{a.targetValue} • +{a.rewardCoins} Coins, +{a.rewardGems} Gems
                </div>
              </div>
              <span className={`text-xs font-bold ${a.unlockedAt ? 'text-emerald-400' : 'text-slate-500'}`}>
                {a.unlockedAt ? 'UNLOCKED' : 'LOCKED'}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
