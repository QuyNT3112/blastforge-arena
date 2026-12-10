import { Pool } from 'pg';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import {
  CatalogItem,
  SEED_ACHIEVEMENTS,
  SEED_ARENAS,
  SEED_ITEMS,
  SEED_MISSIONS,
  SEED_SHOP_PRODUCTS,
  ShopProduct,
} from './seedData.js';

export interface UserRecord {
  id: string;
  username: string;
  normalizedEmail: string;
  passwordHash: string;
  role: 'player' | 'moderator' | 'liveops' | 'admin' | 'superadmin';
  accountStatus: 'active' | 'suspended' | 'banned';
  createdAt: string;
  lastLoginAt: string | null;
}

export interface WalletTransactionRecord {
  id: string;
  walletId: string;
  userId: string;
  currencyCode: 'COINS' | 'GEMS';
  transactionType: 'earn' | 'spend' | 'purchase' | 'reward' | 'refund' | 'compensation' | 'adjustment';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  sourceType: string;
  sourceId: string;
  idempotencyKey: string;
  description: string;
  createdAt: string;
}

export interface InventoryItemRecord {
  id: string;
  userId: string;
  itemId: string;
  quantity: number;
  ownershipType: 'permanent' | 'timed' | 'event' | 'reward' | 'bundle' | 'starter';
  acquiredAt: string;
  expiresAt: string | null;
  sourceType: string;
  sourceId: string;
}

export interface PlayerStatsRecord {
  userId: string;
  totalMatches: number;
  totalWins: number;
  totalLosses: number;
  totalDraws: number;
  totalEliminations: number;
  totalBlocksDestroyed: number;
  totalPowerupsCollected: number;
  totalPlaytimeSeconds: number;
}

export interface PlayerProgressionRecord {
  userId: string;
  playerLevel: number;
  totalXp: number;
}

export interface AdminAuditLogRecord {
  id: string;
  actorUserId: string;
  actionType: string;
  targetResource: string;
  targetId: string | null;
  beforeState: unknown;
  afterState: unknown;
  createdAt: string;
}

export class InMemoryStore {
  users = new Map<string, UserRecord>();
  sessions = new Map<string, { id: string; userId: string; refreshTokenHash: string; deviceIdentifier: string; expiresAt: string; revokedAt: string | null }>();
  profiles = new Map<string, { userId: string; displayName: string; bio: string; profileVisibility: 'public' | 'friends' | 'private'; avatarItemId: string | null }>();
  wallets = new Map<string, { COINS: number; GEMS: number }>();
  walletTransactions: WalletTransactionRecord[] = [];
  idempotencyKeys = new Set<string>();
  inventory = new Map<string, InventoryItemRecord[]>();
  equipment = new Map<string, Record<string, string>>(); // userId -> slot -> inventoryItemId
  stats = new Map<string, PlayerStatsRecord>();
  progression = new Map<string, PlayerProgressionRecord>();
  items: CatalogItem[] = structuredClone(SEED_ITEMS);
  products: ShopProduct[] = structuredClone(SEED_SHOP_PRODUCTS);
  missions = structuredClone(SEED_MISSIONS);
  playerMissions = new Map<string, Array<{ missionId: string; progress: number; status: 'in_progress' | 'completed' | 'claimed'; resetPeriod: string }>>();
  achievements = structuredClone(SEED_ACHIEVEMENTS);
  playerAchievements = new Map<string, Record<string, string>>(); // userId -> achievementId -> unlockedAt
  dailyLogins = new Map<string, { lastClaimDateUtc: string; streak: number }>();
  battlePass = {
    seasonCode: 'S1_IGNITION',
    seasonName: 'Season 1: Ignition',
    theme: 'Molten Forge & Neon',
    startsAt: '2026-01-01T00:00:00Z',
    endsAt: '2026-12-31T23:59:59Z',
    premiumPriceGems: 350,
    tiers: Array.from({ length: 10 }, (_, i) => ({
      tierNumber: i + 1,
      requiredXp: (i + 1) * 150,
      freeReward: { type: 'COINS', amount: 100 + i * 25 },
      premiumReward:
        i === 4
          ? { type: 'ITEM', itemId: 'item-trail-spark', label: 'Ember Trail' }
          : i === 9
            ? { type: 'ITEM', itemId: 'item-char-void', label: 'Void-Knight' }
            : { type: 'GEMS', amount: 25 + i * 5 },
    })),
  };
  playerBattlePass = new Map<string, { isPremium: boolean; xp: number; claimedFree: number[]; claimedPremium: number[] }>();
  events = [
    {
      id: 'evt-winter-2026',
      eventCode: 'WINTER_FESTIVAL',
      eventName: 'Winter Frost Festival',
      description: 'Play Frozen Castle matches for bonus Coins and XP!',
      startsAt: '2026-12-01T00:00:00Z',
      endsAt: '2027-01-15T23:59:59Z',
      status: 'active',
      bonusMultiplier: 1.5,
    },
  ];
  arenas = structuredClone(SEED_ARENAS);
  matches: Array<{
    id: string;
    matchCode: string;
    modeCode: string;
    arenaCode: string;
    startedAt: string;
    endedAt: string;
    durationSeconds: number;
    winnerId: string | null;
    participants: Array<{
      participantId: string;
      userId: string | null;
      name: string;
      isAi: boolean;
      rank: number;
      eliminations: number;
      blocksDestroyed: number;
      powerupsCollected: number;
    }>;
  }> = [];
  friendships: Array<{ id: string; requesterId: string; addresseeId: string; status: 'pending' | 'accepted' | 'declined'; createdAt: string }> = [];
  blocks: Array<{ blockerId: string; blockedId: string }> = [];
  reports: Array<{ id: string; reporterId: string; reportedUserId: string; reasonCategory: string; description: string; status: string; createdAt: string }> = [];
  systemConfig: Record<string, unknown> = {
    xpCurve: { baseXp: 100, multiplier: 1.25 },
    matchRewards: { winCoins: 120, lossCoins: 40, drawCoins: 60, winXp: 150, lossXp: 60, eliminationCoins: 15 },
    powerupDropChance: 0.35,
  };
  adminAuditLogs: AdminAuditLogRecord[] = [];
}

export const memStore = new InMemoryStore();

let pgPool: Pool | null = null;
let redisClient: Redis | null = null;

export function getPgPool(): Pool | null {
  if (env.useInMemoryDb) return null;
  if (!pgPool) {
    pgPool = new Pool({ connectionString: env.databaseUrl });
  }
  return pgPool;
}

export function getRedis(): Redis | null {
  if (env.useInMemoryDb) return null;
  if (!redisClient) {
    redisClient = new Redis(env.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
    redisClient.on('error', (err: Error) => {
      console.warn('[Redis] Connection warning:', err.message);
    });
  }
  return redisClient;
}
