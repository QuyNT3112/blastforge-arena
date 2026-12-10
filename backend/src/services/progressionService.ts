import { v4 as uuidv4 } from 'uuid';
import { memStore } from '../db/database.js';
import { applyWalletTransaction, grantItemToUser } from './economyService.js';

export function xpRequiredForLevel(level: number): number {
  const cfg = memStore.systemConfig.xpCurve as { baseXp: number; multiplier: number };
  return Math.floor(cfg.baseXp * Math.pow(cfg.multiplier, level - 1));
}

export function grantXpToUser(userId: string, amount: number): { level: number; totalXp: number; leveledUp: boolean } {
  const prog = memStore.progression.get(userId) ?? { userId, playerLevel: 1, totalXp: 0 };
  const oldLevel = prog.playerLevel;
  prog.totalXp += amount;

  // Compute level from cumulative XP
  let level = 1;
  let remaining = prog.totalXp;
  while (remaining >= xpRequiredForLevel(level)) {
    remaining -= xpRequiredForLevel(level);
    level += 1;
  }
  prog.playerLevel = level;
  memStore.progression.set(userId, prog);

  // Also add Battle Pass XP
  const bp = memStore.playerBattlePass.get(userId);
  if (bp) {
    bp.xp += amount;
  }

  return { level, totalXp: prog.totalXp, leveledUp: level > oldLevel };
}

export function recordMatchCompletion(params: {
  matchId: string;
  matchCode: string;
  modeCode: string;
  arenaCode: string;
  durationSeconds: number;
  winnerId: string | null;
  isDraw: boolean;
  participants: Array<{
    participantId: string;
    userId: string | null;
    name: string;
    isAi: boolean;
    rank: number;
    eliminations: number;
    blocksDestroyed: number;
    powerupsCollected: number;
    survivalTimeSeconds: number;
  }>;
}): void {
  const now = new Date().toISOString();
  memStore.matches.unshift({
    id: params.matchId,
    matchCode: params.matchCode,
    modeCode: params.modeCode,
    arenaCode: params.arenaCode,
    startedAt: new Date(Date.now() - params.durationSeconds * 1000).toISOString(),
    endedAt: now,
    durationSeconds: params.durationSeconds,
    winnerId: params.winnerId,
    participants: params.participants,
  });

  const rewardCfg = memStore.systemConfig.matchRewards as {
    winCoins: number;
    lossCoins: number;
    drawCoins: number;
    winXp: number;
    lossXp: number;
    eliminationCoins: number;
  };

  for (const part of params.participants) {
    if (!part.userId || part.isAi) continue;
    const uid = part.userId;
    const isWinner = !params.isDraw && part.participantId === params.winnerId;

    // 1. Update stats
    const stats = memStore.stats.get(uid);
    if (stats) {
      stats.totalMatches += 1;
      if (params.isDraw) stats.totalDraws += 1;
      else if (isWinner) stats.totalWins += 1;
      else stats.totalLosses += 1;
      stats.totalEliminations += part.eliminations;
      stats.totalBlocksDestroyed += part.blocksDestroyed;
      stats.totalPowerupsCollected += part.powerupsCollected;
      stats.totalPlaytimeSeconds += part.survivalTimeSeconds;
    }

    // 2. Grant Coins & XP
    const baseCoins = params.isDraw ? rewardCfg.drawCoins : isWinner ? rewardCfg.winCoins : rewardCfg.lossCoins;
    const bonusCoins = part.eliminations * rewardCfg.eliminationCoins;
    const totalCoins = baseCoins + bonusCoins;
    const xpGain = isWinner ? rewardCfg.winXp : rewardCfg.lossXp;

    applyWalletTransaction({
      userId: uid,
      currencyCode: 'COINS',
      transactionType: 'reward',
      amount: totalCoins,
      sourceType: 'match',
      sourceId: params.matchId,
      idempotencyKey: `match_reward:${params.matchId}:${uid}`,
      description: isWinner ? 'Match Victory Reward' : 'Match Participation Reward',
    });
    grantXpToUser(uid, xpGain);

    // 3. Update Missions
    const userMissions = memStore.playerMissions.get(uid) ?? [];
    for (const pm of userMissions) {
      if (pm.status !== 'in_progress') continue;
      const def = memStore.missions.find((m) => m.id === pm.missionId);
      if (!def) continue;

      if (def.missionType === 'matches_played') pm.progress += 1;
      else if (def.missionType === 'matches_won' && isWinner) pm.progress += 1;
      else if (def.missionType === 'blocks_destroyed') pm.progress += part.blocksDestroyed;
      else if (def.missionType === 'eliminations') pm.progress += part.eliminations;

      if (pm.progress >= def.targetValue) {
        pm.progress = def.targetValue;
        pm.status = 'completed';
      }
    }

    // 4. Check Achievements
    if (stats) {
      const unlocked = memStore.playerAchievements.get(uid) ?? {};
      for (const ach of memStore.achievements) {
        if (unlocked[ach.id]) continue;
        const val = Number(stats[ach.statKey as keyof typeof stats] ?? 0);
        if (val >= ach.targetValue) {
          unlocked[ach.id] = now;
          applyWalletTransaction({
            userId: uid,
            currencyCode: 'COINS',
            transactionType: 'reward',
            amount: ach.rewardCoins,
            sourceType: 'achievement',
            sourceId: ach.id,
            idempotencyKey: `ach_coins:${uid}:${ach.id}`,
            description: `Achievement: ${ach.achievementName}`,
          });
          applyWalletTransaction({
            userId: uid,
            currencyCode: 'GEMS',
            transactionType: 'reward',
            amount: ach.rewardGems,
            sourceType: 'achievement',
            sourceId: ach.id,
            idempotencyKey: `ach_gems:${uid}:${ach.id}`,
            description: `Achievement: ${ach.achievementName}`,
          });
          grantXpToUser(uid, ach.rewardXp);
        }
      }
      memStore.playerAchievements.set(uid, unlocked);
    }
  }
}

export function claimMissionReward(userId: string, missionId: string) {
  const list = memStore.playerMissions.get(userId) ?? [];
  const pm = list.find((m) => m.missionId === missionId);
  if (!pm || pm.status !== 'completed') {
    throw new Error('Mission is not completed or already claimed');
  }
  const def = memStore.missions.find((m) => m.id === missionId);
  if (!def) throw new Error('Mission definition not found');

  pm.status = 'claimed';
  applyWalletTransaction({
    userId,
    currencyCode: 'COINS',
    transactionType: 'reward',
    amount: def.rewardCoins,
    sourceType: 'mission',
    sourceId: missionId,
    idempotencyKey: `mission:${userId}:${missionId}:${uuidv4()}`,
    description: `Mission Reward: ${def.missionName}`,
  });
  const prog = grantXpToUser(userId, def.rewardXp);
  return { mission: pm, wallets: memStore.wallets.get(userId), progression: prog };
}

export function claimDailyLoginReward(userId: string) {
  const todayUtc = new Date().toISOString().slice(0, 10);
  const existing = memStore.dailyLogins.get(userId);
  if (existing && existing.lastClaimDateUtc === todayUtc) {
    throw new Error('Daily reward already claimed today (UTC)');
  }

  const yesterdayUtc = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
  const streak = existing && existing.lastClaimDateUtc === yesterdayUtc ? existing.streak + 1 : 1;
  memStore.dailyLogins.set(userId, { lastClaimDateUtc: todayUtc, streak });

  const coins = 80 + Math.min(streak, 7) * 25;
  const gems = streak % 7 === 0 ? 25 : 0;
  const xp = 50 + Math.min(streak, 7) * 15;

  applyWalletTransaction({
    userId,
    currencyCode: 'COINS',
    transactionType: 'reward',
    amount: coins,
    sourceType: 'daily_login',
    sourceId: todayUtc,
    idempotencyKey: `daily_coins:${userId}:${todayUtc}`,
    description: `Daily Login Streak Day ${streak}`,
  });
  if (gems > 0) {
    applyWalletTransaction({
      userId,
      currencyCode: 'GEMS',
      transactionType: 'reward',
      amount: gems,
      sourceType: 'daily_login',
      sourceId: todayUtc,
      idempotencyKey: `daily_gems:${userId}:${todayUtc}`,
      description: `7-Day Streak Bonus`,
    });
  }
  const prog = grantXpToUser(userId, xp);
  return {
    claimDateUtc: todayUtc,
    streak,
    reward: { coins, gems, xp },
    wallets: memStore.wallets.get(userId),
    progression: prog,
  };
}

export function claimBattlePassTierReward(userId: string, tierNumber: number, track: 'free' | 'premium') {
  const bp = memStore.playerBattlePass.get(userId);
  if (!bp) throw new Error('Battle Pass record not found');
  if (track === 'premium' && !bp.isPremium) {
    throw new Error('Premium Battle Pass required');
  }
  const tier = memStore.battlePass.tiers.find((t) => t.tierNumber === tierNumber);
  if (!tier) throw new Error('Invalid tier');
  if (bp.xp < tier.requiredXp) {
    throw new Error('Not enough Battle Pass XP for this tier');
  }
  const claimedList = track === 'free' ? bp.claimedFree : bp.claimedPremium;
  if (claimedList.includes(tierNumber)) {
    throw new Error('Tier reward already claimed');
  }
  claimedList.push(tierNumber);

  const reward = track === 'free' ? tier.freeReward : tier.premiumReward;
  if (reward.type === 'COINS' && 'amount' in reward && typeof reward.amount === 'number') {
    applyWalletTransaction({
      userId,
      currencyCode: 'COINS',
      transactionType: 'reward',
      amount: reward.amount,
      sourceType: 'battle_pass',
      sourceId: `tier_${tierNumber}_${track}`,
      idempotencyKey: `bp:${userId}:${tierNumber}:${track}`,
      description: `Battle Pass Tier ${tierNumber} (${track})`,
    });
  } else if (reward.type === 'GEMS' && 'amount' in reward && typeof reward.amount === 'number') {
    applyWalletTransaction({
      userId,
      currencyCode: 'GEMS',
      transactionType: 'reward',
      amount: reward.amount,
      sourceType: 'battle_pass',
      sourceId: `tier_${tierNumber}_${track}`,
      idempotencyKey: `bp:${userId}:${tierNumber}:${track}`,
      description: `Battle Pass Tier ${tierNumber} (${track})`,
    });
  } else if (reward.type === 'ITEM' && 'itemId' in reward && reward.itemId) {
    grantItemToUser(userId, reward.itemId, 'reward', 'battle_pass', `tier_${tierNumber}`);
  }

  return { bp, wallets: memStore.wallets.get(userId) };
}
