import { Router } from 'express';
import { z } from 'zod';
import { memStore } from '../db/database.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { loginUser, registerUser, revokeRefreshToken, rotateRefreshToken } from '../services/authService.js';

export const authRouter = Router();

const registerSchema = z.object({
  username: z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  password: z.string().min(6).max(100),
});

const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
  deviceIdentifier: z.string().optional(),
});

authRouter.post('/register', async (req, res) => {
  try {
    const body = registerSchema.parse(req.body);
    const result = await registerUser(body.username, body.email, body.password);
    res.status(201).json({
      user: { id: result.user.id, username: result.user.username, role: result.user.role },
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed' });
  }
});

authRouter.post('/login', async (req, res) => {
  try {
    const body = loginSchema.parse(req.body);
    const result = await loginUser(body.identifier, body.password, body.deviceIdentifier);
    res.json({
      user: { id: result.user.id, username: result.user.username, role: result.user.role },
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    });
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Login failed' });
  }
});

authRouter.post('/refresh', (req, res) => {
  try {
    const { refreshToken, deviceIdentifier } = z
      .object({ refreshToken: z.string().min(10), deviceIdentifier: z.string().optional() })
      .parse(req.body);
    const tokens = rotateRefreshToken(refreshToken, deviceIdentifier);
    res.json(tokens);
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Refresh failed' });
  }
});

authRouter.post('/logout', (req, res) => {
  const { refreshToken } = req.body ?? {};
  if (typeof refreshToken === 'string') {
    revokeRefreshToken(refreshToken);
  }
  res.json({ success: true });
});

authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.userId;
  const user = memStore.users.get(userId);
  const profile = memStore.profiles.get(userId);
  const wallets = memStore.wallets.get(userId);
  const progression = memStore.progression.get(userId);
  const stats = memStore.stats.get(userId);
  const equipment = memStore.equipment.get(userId);
  res.json({
    user: user ? { id: user.id, username: user.username, role: user.role, status: user.accountStatus } : null,
    profile,
    wallets,
    progression,
    stats,
    equipment,
  });
});
