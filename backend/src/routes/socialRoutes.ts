import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { memStore } from '../db/database.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const socialRouter = Router();

socialRouter.get('/profile/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
  const targetId = String(req.params.userId);
  const user = memStore.users.get(targetId);
  if (!user) {
    res.status(404).json({ error: 'Player not found' });
    return;
  }
  const profile = memStore.profiles.get(targetId);
  const stats = memStore.stats.get(targetId);
  const progression = memStore.progression.get(targetId);
  const recentMatches = memStore.matches
    .filter((m) => m.participants.some((p) => p.userId === targetId))
    .slice(0, 15);

  res.json({
    user: { id: user.id, username: user.username },
    profile,
    stats,
    progression,
    recentMatches,
  });
});

socialRouter.patch('/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const body = z
    .object({
      displayName: z.string().min(2).max(40).optional(),
      bio: z.string().max(280).optional(),
      profileVisibility: z.enum(['public', 'friends', 'private']).optional(),
    })
    .parse(req.body);

  const profile = memStore.profiles.get(req.auth!.userId);
  if (!profile) {
    res.status(404).json({ error: 'Profile not found' });
    return;
  }
  if (body.displayName !== undefined) profile.displayName = body.displayName;
  if (body.bio !== undefined) profile.bio = body.bio;
  if (body.profileVisibility !== undefined) profile.profileVisibility = body.profileVisibility;
  res.json({ profile });
});

socialRouter.get('/search', requireAuth, (req: AuthenticatedRequest, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const results = Array.from(memStore.users.values())
    .filter((u) => u.id !== req.auth!.userId && (!q || u.username.toLowerCase().includes(q)))
    .slice(0, 20)
    .map((u) => ({
      id: u.id,
      username: u.username,
      level: memStore.progression.get(u.id)?.playerLevel ?? 1,
    }));
  res.json({ players: results });
});

socialRouter.get('/friends', requireAuth, (req: AuthenticatedRequest, res) => {
  const uid = req.auth!.userId;
  const related = memStore.friendships.filter((f) => f.requesterId === uid || f.addresseeId === uid);
  const friends = related.map((f) => {
    const otherId = f.requesterId === uid ? f.addresseeId : f.requesterId;
    const other = memStore.users.get(otherId);
    return {
      friendshipId: f.id,
      status: f.status,
      direction: f.requesterId === uid ? 'outgoing' : 'incoming',
      user: other ? { id: other.id, username: other.username } : null,
      level: memStore.progression.get(otherId)?.playerLevel ?? 1,
    };
  });
  res.json({ friends });
});

socialRouter.post('/friends/request', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const { targetUserId } = z.object({ targetUserId: z.string().min(1) }).parse(req.body);
    const uid = req.auth!.userId;
    if (uid === targetUserId) throw new Error('Cannot add yourself');
    if (!memStore.users.has(targetUserId)) throw new Error('Target user not found');

    const exists = memStore.friendships.find(
      (f) =>
        (f.requesterId === uid && f.addresseeId === targetUserId) ||
        (f.requesterId === targetUserId && f.addresseeId === uid),
    );
    if (exists) throw new Error('Friend request or friendship already exists');

    const fr = {
      id: uuidv4(),
      requesterId: uid,
      addresseeId: targetUserId,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    memStore.friendships.push(fr);
    res.status(201).json({ friendship: fr });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Request failed' });
  }
});

socialRouter.post('/friends/:friendshipId/respond', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const { accept } = z.object({ accept: z.boolean() }).parse(req.body);
    const fr = memStore.friendships.find((f) => f.id === req.params.friendshipId);
    if (!fr || fr.addresseeId !== req.auth!.userId) {
      throw new Error('Friend request not found');
    }
    fr.status = accept ? 'accepted' : 'declined';
    res.json({ friendship: fr });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Response failed' });
  }
});

socialRouter.post('/report', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        reportedUserId: z.string().min(1),
        reasonCategory: z.string().min(2),
        description: z.string().max(500).default(''),
      })
      .parse(req.body);

    const report = {
      id: uuidv4(),
      reporterId: req.auth!.userId,
      reportedUserId: body.reportedUserId,
      reasonCategory: body.reasonCategory,
      description: body.description,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    memStore.reports.unshift(report);
    res.status(201).json({ report });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Report failed' });
  }
});

socialRouter.get('/leaderboards', requireAuth, (req, res) => {
  const type = typeof req.query.type === 'string' ? req.query.type : 'wins';
  const rows = Array.from(memStore.users.values()).map((u) => {
    const stats = memStore.stats.get(u.id);
    const prog = memStore.progression.get(u.id);
    return {
      userId: u.id,
      username: u.username,
      level: prog?.playerLevel ?? 1,
      totalXp: prog?.totalXp ?? 0,
      wins: stats?.totalWins ?? 0,
      eliminations: stats?.totalEliminations ?? 0,
      matches: stats?.totalMatches ?? 0,
    };
  });

  if (type === 'eliminations') {
    rows.sort((a, b) => b.eliminations - a.eliminations);
  } else if (type === 'xp') {
    rows.sort((a, b) => b.totalXp - a.totalXp);
  } else {
    rows.sort((a, b) => b.wins - a.wins || b.eliminations - a.eliminations);
  }

  res.json({ type, leaderboard: rows.slice(0, 50) });
});
