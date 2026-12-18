import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { memStore, UserRecord } from '../db/database.js';
import { initializeAccountData } from '../services/authService.js';

export interface AuthPayload {
  userId: string;
  username: string;
  role: UserRecord['role'];
}

export interface AuthenticatedRequest extends Request {
  auth?: AuthPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid authorization header' });
    return;
  }
  const token = header.slice(7);
  try {
    const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthPayload;
    let user = memStore.users.get(decoded.userId);
    if (!user) {
      // User authenticated via FastAPI Core Platform; sync lightweight session record for Game Server
      user = {
        id: decoded.userId,
        username: decoded.username,
        normalizedEmail: `${decoded.username.toLowerCase()}@synced.local`,
        passwordHash: '',
        role: decoded.role ?? 'player',
        accountStatus: 'active',
        createdAt: new Date().toISOString(),
      };
      memStore.users.set(decoded.userId, user);
      initializeAccountData(decoded.userId, decoded.username);
    }
    if (user.accountStatus !== 'active') {
      res.status(403).json({ error: 'Account is suspended or inactive' });
      return;
    }
    req.auth = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}

export function requireRole(...roles: Array<UserRecord['role']>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (!roles.includes(req.auth.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(maxRequests = 120, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip ?? 'local'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests, please slow down.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}
