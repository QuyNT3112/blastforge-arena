import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { memStore, UserRecord } from '../db/database.js';
import { AuthPayload } from '../middleware/auth.js';

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function initializeAccountData(userId: string, username: string): void {
  memStore.profiles.set(userId, {
    userId,
    displayName: username,
    bio: 'Ready to blast!',
    profileVisibility: 'public',
    avatarItemId: 'item-char-pyro',
  });
  memStore.wallets.set(userId, { COINS: 500, GEMS: 50 });
  memStore.stats.set(userId, {
    userId,
    totalMatches: 0,
    totalWins: 0,
    totalLosses: 0,
    totalDraws: 0,
    totalEliminations: 0,
    totalBlocksDestroyed: 0,
    totalPowerupsCollected: 0,
    totalPlaytimeSeconds: 0,
  });
  memStore.progression.set(userId, { userId, playerLevel: 1, totalXp: 0 });
  memStore.playerBattlePass.set(userId, {
    isPremium: false,
    xp: 0,
    claimedFree: [],
    claimedPremium: [],
  });

  // Grant starter items
  const starterItems = [
    { itemId: 'item-char-pyro', slot: 'character' },
    { itemId: 'item-char-moss', slot: null },
    { itemId: 'item-bomb-classic', slot: 'bomb_skin' },
    { itemId: 'item-expl-classic', slot: 'explosion_effect' },
    { itemId: 'item-trail-none', slot: 'movement_trail' },
    { itemId: 'item-vict-jump', slot: 'victory_animation' },
    { itemId: 'item-frame-bronze', slot: 'profile_frame' },
    { itemId: 'item-emote-gg', slot: 'emote' },
  ];

  const invList = [];
  const equipMap: Record<string, string> = {};
  const now = new Date().toISOString();

  for (const s of starterItems) {
    const invId = uuidv4();
    invList.push({
      id: invId,
      userId,
      itemId: s.itemId,
      quantity: 1,
      ownershipType: 'starter' as const,
      acquiredAt: now,
      expiresAt: null,
      sourceType: 'registration',
      sourceId: userId,
    });
    if (s.slot) {
      equipMap[s.slot] = invId;
    }
  }
  memStore.inventory.set(userId, invList);
  memStore.equipment.set(userId, equipMap);

  // Assign daily & weekly missions
  memStore.playerMissions.set(
    userId,
    memStore.missions.map((m) => ({
      missionId: m.id,
      progress: 0,
      status: 'in_progress',
      resetPeriod: m.resetPeriod,
    })),
  );
  memStore.playerAchievements.set(userId, {});
}

export async function registerUser(
  username: string,
  email: string,
  password: string,
  role: UserRecord['role'] = 'player',
): Promise<{ user: UserRecord; accessToken: string; refreshToken: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanUsername = username.trim();

  for (const u of memStore.users.values()) {
    if (u.username.toLowerCase() === cleanUsername.toLowerCase()) {
      throw new Error('Username is already taken');
    }
    if (u.normalizedEmail === normalizedEmail) {
      throw new Error('Email is already registered');
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: uuidv4(),
    username: cleanUsername,
    normalizedEmail,
    passwordHash,
    role,
    accountStatus: 'active',
    createdAt: now,
    lastLoginAt: now,
  };
  memStore.users.set(user.id, user);
  initializeAccountData(user.id, user.username);

  const tokens = issueTokens(user, 'web-browser');
  return { user, ...tokens };
}

export async function loginUser(
  identifier: string,
  password: string,
  deviceIdentifier = 'web-browser',
): Promise<{ user: UserRecord; accessToken: string; refreshToken: string }> {
  const clean = identifier.trim().toLowerCase();
  const user = Array.from(memStore.users.values()).find(
    (u) => u.normalizedEmail === clean || u.username.toLowerCase() === clean,
  );
  if (!user) {
    throw new Error('Invalid credentials');
  }
  if (user.accountStatus !== 'active') {
    throw new Error(`Account is ${user.accountStatus}`);
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    throw new Error('Invalid credentials');
  }
  user.lastLoginAt = new Date().toISOString();
  const tokens = issueTokens(user, deviceIdentifier);
  return { user, ...tokens };
}

export function issueTokens(
  user: UserRecord,
  deviceIdentifier: string,
): { accessToken: string; refreshToken: string } {
  const payload: AuthPayload = {
    userId: user.id,
    username: user.username,
    role: user.role,
  };
  const accessToken = jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.accessTokenTtl as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = uuidv4() + '.' + crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + env.refreshTokenTtlDays * 86400_000).toISOString();
  const sessionId = uuidv4();
  memStore.sessions.set(sessionId, {
    id: sessionId,
    userId: user.id,
    refreshTokenHash: hashToken(refreshToken),
    deviceIdentifier,
    expiresAt,
    revokedAt: null,
  });
  return { accessToken, refreshToken };
}

export function rotateRefreshToken(
  rawRefreshToken: string,
  deviceIdentifier = 'web-browser',
): { accessToken: string; refreshToken: string } {
  const hashed = hashToken(rawRefreshToken);
  const session = Array.from(memStore.sessions.values()).find((s) => s.refreshTokenHash === hashed);
  if (!session || session.revokedAt || new Date(session.expiresAt).getTime() < Date.now()) {
    throw new Error('Invalid or expired refresh token');
  }
  session.revokedAt = new Date().toISOString();
  const user = memStore.users.get(session.userId);
  if (!user || user.accountStatus !== 'active') {
    throw new Error('Account is inactive');
  }
  return issueTokens(user, deviceIdentifier);
}

export function revokeRefreshToken(rawRefreshToken: string): void {
  const hashed = hashToken(rawRefreshToken);
  const session = Array.from(memStore.sessions.values()).find((s) => s.refreshTokenHash === hashed);
  if (session) {
    session.revokedAt = new Date().toISOString();
  }
}

export async function seedDefaultUsers(): Promise<void> {
  if (memStore.users.size > 0) return;
  await registerUser('BlastAdmin', 'admin@blastforge.local', 'Admin123!', 'superadmin');
  await registerUser('BlasterOne', 'player@blastforge.local', 'Player123!', 'player');
}
