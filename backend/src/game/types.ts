export type AIDifficulty = 'easy' | 'normal' | 'hard';
export type MoveDir = 'none' | 'up' | 'down' | 'left' | 'right';
export type PowerUpType =
  | 'bomb_up'
  | 'fire_up'
  | 'speed_up'
  | 'shield'
  | 'remote_bomb'
  | 'bomb_kick'
  | 'bomb_pass'
  | 'fire_suit'
  | 'slow'
  | 'extra_life';

export interface PlayerInput {
  move: MoveDir;
  placeBomb: boolean;
  detonateRemote: boolean;
  seq?: number;
}

export interface EquippedCosmetics {
  characterKey: string;
  skinKey?: string;
  customColor?: string;
  bombSkinKey: string;
  explosionKey: string;
  trailKey: string;
  victoryKey: string;
}

export interface MatchParticipantState {
  id: string;
  userId: string | null;
  name: string;
  isAi: boolean;
  aiDifficulty?: AIDifficulty;
  spawnSlot: number;
  x: number;
  y: number;
  gridX: number;
  gridY: number;
  facing: MoveDir;
  alive: boolean;
  lives: number;
  speed: number;
  maxBombs: number;
  activeBombs: number;
  bombRange: number;
  hasRemote: boolean;
  hasKick: boolean;
  hasBombPass: boolean;
  shieldUntil: number;
  fireSuitUntil: number;
  slowUntil: number;
  invulnerableUntil: number;
  eliminations: number;
  deaths: number;
  blocksDestroyed: number;
  powerupsCollected: number;
  survivalTimeSeconds: number;
  finalRank: number | null;
  cosmetics: EquippedCosmetics;
  input: PlayerInput;
  standingOnBombIds: Set<string>;
}

export interface BombState {
  id: string;
  x: number;
  y: number;
  fx: number;
  fy: number;
  range: number;
  fuseRemaining: number;
  ownerId: string;
  isRemote: boolean;
  kickDx: number;
  kickDy: number;
  bombSkinKey: string;
  explosionKey: string;
}

export interface PowerUpDrop {
  id: string;
  x: number;
  y: number;
  type: PowerUpType;
}

export interface ExplosionEvent {
  id: string;
  cells: Array<{ x: number; y: number }>;
  remaining: number;
  explosionKey: string;
}

export interface RoomSettings {
  arenaCode: 'GREEN_FOREST' | 'DESERT_TEMPLE' | 'FROZEN_CASTLE';
  matchDurationSec: number;
  aiFill: boolean;
  aiDifficulty: AIDifficulty;
  maxPlayers: number;
  isPrivate: boolean;
  extraLifeEnabled: boolean;
}

export interface LobbySlot {
  slot: number;
  userId: string | null;
  name: string;
  isAi: boolean;
  aiDifficulty?: AIDifficulty;
  ready: boolean;
  connected: boolean;
  cosmetics: EquippedCosmetics;
}

export interface GameSnapshot {
  roomId: string;
  roomCode: string;
  status: 'lobby' | 'countdown' | 'in_progress' | 'finished';
  arenaCode: string;
  gridSize: number;
  grid: number[][];
  timeRemaining: number;
  tick: number;
  players: Array<{
    id: string;
    userId: string | null;
    name: string;
    isAi: boolean;
    x: number;
    y: number;
    gridX: number;
    gridY: number;
    facing: MoveDir;
    alive: boolean;
    lives: number;
    maxBombs: number;
    activeBombs: number;
    bombRange: number;
    speed: number;
    hasRemote: boolean;
    hasKick: boolean;
    hasBombPass: boolean;
    hasShield: boolean;
    hasFireSuit: boolean;
    isSlowed: boolean;
    eliminations: number;
    finalRank: number | null;
    cosmetics: EquippedCosmetics;
  }>;
  bombs: Array<{
    id: string;
    x: number;
    y: number;
    fx: number;
    fy: number;
    fuseRemaining: number;
    isRemote: boolean;
    bombSkinKey: string;
  }>;
  powerups: PowerUpDrop[];
  explosions: ExplosionEvent[];
  winnerId: string | null;
  isDraw: boolean;
}
