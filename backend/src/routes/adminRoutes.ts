import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { memStore } from '../db/database.js';
import { AuthenticatedRequest, requireAuth, requireRole } from '../middleware/auth.js';
import { applyWalletTransaction } from '../services/economyService.js';
import { matchIntelligenceStore, proxyFastApiPost } from '../services/intelligenceClient.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('moderator', 'liveops', 'admin', 'superadmin'));

function logAdminAction(
  actorUserId: string,
  actionType: string,
  targetResource: string,
  targetId: string | null,
  beforeState: unknown,
  afterState: unknown,
): void {
  memStore.adminAuditLogs.unshift({
    id: uuidv4(),
    actorUserId,
    actionType,
    targetResource,
    targetId,
    beforeState,
    afterState,
    createdAt: new Date().toISOString(),
  });
}

adminRouter.get('/overview', (_req, res) => {
  res.json({
    totalUsers: memStore.users.size,
    totalMatches: memStore.matches.length,
    openReports: memStore.reports.filter((r) => r.status === 'open').length,
    systemConfig: memStore.systemConfig,
    recentAuditLogs: memStore.adminAuditLogs.slice(0, 30),
  });
});

adminRouter.get('/users', (_req, res) => {
  const users = Array.from(memStore.users.values()).map((u) => ({
    id: u.id,
    username: u.username,
    email: u.normalizedEmail,
    role: u.role,
    accountStatus: u.accountStatus,
    wallets: memStore.wallets.get(u.id),
    level: memStore.progression.get(u.id)?.playerLevel ?? 1,
  }));
  res.json({ users });
});

adminRouter.post('/users/:userId/status', (req: AuthenticatedRequest, res) => {
  try {
    const { status } = z.object({ status: z.enum(['active', 'suspended', 'banned']) }).parse(req.body);
    const user = memStore.users.get(String(req.params.userId));
    if (!user) throw new Error('User not found');
    const before = { accountStatus: user.accountStatus };
    user.accountStatus = status;
    logAdminAction(req.auth!.userId, 'USER_STATUS_CHANGE', 'users', user.id, before, { accountStatus: status });
    res.json({ user: { id: user.id, username: user.username, accountStatus: user.accountStatus } });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Status update failed' });
  }
});

adminRouter.post('/users/:userId/compensate', (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        currencyCode: z.enum(['COINS', 'GEMS']),
        amount: z.number().int().min(1).max(100000),
        reason: z.string().min(3),
      })
      .parse(req.body);
    const targetId = String(req.params.userId);
    const result = applyWalletTransaction({
      userId: targetId,
      currencyCode: body.currencyCode,
      transactionType: 'compensation',
      amount: body.amount,
      sourceType: 'admin_compensation',
      sourceId: req.auth!.userId,
      idempotencyKey: `comp:${uuidv4()}`,
      description: body.reason,
    });
    logAdminAction(req.auth!.userId, 'GRANT_COMPENSATION', 'player_wallets', targetId, null, body);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Compensation failed' });
  }
});

adminRouter.patch('/shop/:productId', (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        priceAmount: z.number().int().min(0).optional(),
        isActive: z.boolean().optional(),
        isFeatured: z.boolean().optional(),
      })
      .parse(req.body);
    const prod = memStore.products.find((p) => p.id === req.params.productId);
    if (!prod) throw new Error('Product not found');
    const before = { ...prod };
    if (body.priceAmount !== undefined) prod.priceAmount = body.priceAmount;
    if (body.isActive !== undefined) prod.isActive = body.isActive;
    if (body.isFeatured !== undefined) prod.isFeatured = body.isFeatured;
    logAdminAction(req.auth!.userId, 'UPDATE_SHOP_PRODUCT', 'shop_products', prod.id, before, prod);
    res.json({ product: prod });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Product update failed' });
  }
});

adminRouter.patch('/config', (req: AuthenticatedRequest, res) => {
  const before = structuredClone(memStore.systemConfig);
  memStore.systemConfig = { ...memStore.systemConfig, ...req.body };
  logAdminAction(req.auth!.userId, 'UPDATE_SYSTEM_CONFIG', 'system_configurations', null, before, memStore.systemConfig);
  res.json({ systemConfig: memStore.systemConfig });
});

adminRouter.get('/reports', (_req, res) => {
  res.json({ reports: memStore.reports });
});

adminRouter.get('/intelligence/:matchId', (req, res) => {
  const record = matchIntelligenceStore.get(String(req.params.matchId));
  if (!record) {
    res.status(404).json({ error: 'Intelligence report not found for match' });
    return;
  }
  res.json(record);
});

adminRouter.post('/simulate', async (req, res) => {
  try {
    const result = await proxyFastApiPost('/simulation/run', req.body, 30000);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Simulation service unavailable' });
  }
});

adminRouter.post('/matchmaking/balance', async (req, res) => {
  try {
    const result = await proxyFastApiPost('/matchmaking/balance', req.body, 10000);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Matchmaking service unavailable' });
  }
});

adminRouter.post('/matchmaking/recommend', async (req, res) => {
  try {
    const result = await proxyFastApiPost('/matchmaking/recommend', req.body, 10000);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Recommendation service unavailable' });
  }
});
