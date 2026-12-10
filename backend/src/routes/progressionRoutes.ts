import { Router } from 'express';
import { z } from 'zod';
import { memStore } from '../db/database.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { applyWalletTransaction } from '../services/economyService.js';
import {
  claimBattlePassTierReward,
  claimDailyLoginReward,
  claimMissionReward,
  xpRequiredForLevel,
} from '../services/progressionService.js';

export const progressionRouter = Router();

progressionRouter.get('/overview', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.userId;
  const prog = memStore.progression.get(userId) ?? { userId, playerLevel: 1, totalXp: 0 };
  const playerMissions = (memStore.playerMissions.get(userId) ?? []).map((pm) => ({
    ...pm,
    definition: memStore.missions.find((m) => m.id === pm.missionId),
  }));
  const unlocked = memStore.playerAchievements.get(userId) ?? {};
  const stats = memStore.stats.get(userId);
  const achievements = memStore.achievements.map((a) => ({
    ...a,
    progress: stats ? Number(stats[a.statKey as keyof typeof stats] ?? 0) : 0,
    unlockedAt: unlocked[a.id] ?? null,
  }));
  const dailyLogin = memStore.dailyLogins.get(userId) ?? null;
  const todayUtc = new Date().toISOString().slice(0, 10);

  res.json({
    progression: {
      ...prog,
      nextLevelXp: xpRequiredForLevel(prog.playerLevel),
    },
    missions: playerMissions,
    achievements,
    dailyLogin: {
      streak: dailyLogin?.streak ?? 0,
      claimedToday: dailyLogin?.lastClaimDateUtc === todayUtc,
      todayUtc,
    },
    battlePass: {
      season: memStore.battlePass,
      playerState: memStore.playerBattlePass.get(userId),
    },
    events: memStore.events,
  });
});

progressionRouter.post('/missions/:missionId/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = claimMissionReward(req.auth!.userId, String(req.params.missionId));
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Claim failed' });
  }
});

progressionRouter.post('/daily-login/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const result = claimDailyLoginReward(req.auth!.userId);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Daily claim failed' });
  }
});

progressionRouter.post('/battle-pass/unlock-premium', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const userId = req.auth!.userId;
    const bp = memStore.playerBattlePass.get(userId);
    if (!bp) throw new Error('Battle Pass not found');
    if (bp.isPremium) throw new Error('Premium Battle Pass already unlocked');

    applyWalletTransaction({
      userId,
      currencyCode: 'GEMS',
      transactionType: 'purchase',
      amount: -memStore.battlePass.premiumPriceGems,
      sourceType: 'battle_pass_upgrade',
      sourceId: memStore.battlePass.seasonCode,
      idempotencyKey: `bp_unlock:${userId}:${memStore.battlePass.seasonCode}`,
      description: `Unlocked ${memStore.battlePass.seasonName} Premium Pass`,
    });
    bp.isPremium = true;
    res.json({ playerState: bp, wallets: memStore.wallets.get(userId) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Upgrade failed' });
  }
});

progressionRouter.post('/battle-pass/claim', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        tierNumber: z.number().int().min(1),
        track: z.enum(['free', 'premium']),
      })
      .parse(req.body);
    const result = claimBattlePassTierReward(req.auth!.userId, body.tierNumber, body.track);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Battle Pass claim failed' });
  }
});
