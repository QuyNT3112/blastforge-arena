import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env.js';
import { memStore } from '../db/database.js';
import { GRID_SIZE, SPAWN_POINTS } from './arenaGenerator.js';
import {
  HeatmapEventInput,
  takeValidatedGrid,
  TelemetrySample,
} from '../services/intelligenceClient.js';
import {
  AIDifficulty,
  BombState,
  ExplosionEvent,
  GameSnapshot,
  LobbySlot,
  MatchParticipantState,
  MoveDir,
  PowerUpDrop,
  PowerUpType,
  RoomSettings,
} from './types.js';

export const TICK_RATE = 25;
export const TICK_DT = 1 / TICK_RATE;
const DEFAULT_FUSE_SEC = 1.5;
const EXPLOSION_VISUAL_SEC = 0.55;

const DIRS: Record<Exclude<MoveDir, 'none'>, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

const DEFAULT_WEIGHTS: Record<PowerUpType, number> = {
  bomb_up: 20,
  fire_up: 20,
  speed_up: 18,
  shield: 10,
  remote_bomb: 8,
  bomb_kick: 10,
  bomb_pass: 6,
  fire_suit: 4,
  slow: 2,
  extra_life: 2,
};

export class AuthoritativeGameEngine {
  public readonly roomId: string;
  public readonly roomCode: string;
  public readonly settings: RoomSettings;
  public grid: number[][];
  public players: MatchParticipantState[] = [];
  public bombs: BombState[] = [];
  public powerups: PowerUpDrop[] = [];
  public explosions: ExplosionEvent[] = [];
  public timeRemaining: number;
  public elapsedSeconds = 0;
  public tick = 0;
  public status: 'in_progress' | 'finished' = 'in_progress';
  public winnerId: string | null = null;
  public isDraw = false;
  private aiTickCounter = 0;
  private aiPending = false;
  private nextElimRank: number;
  public readonly telemetrySamples: TelemetrySample[] = [];
  public readonly heatmapEvents: HeatmapEventInput[] = [];

  constructor(roomId: string, roomCode: string, settings: RoomSettings, slots: LobbySlot[]) {
    this.roomId = roomId;
    this.roomCode = roomCode;
    this.settings = settings;
    this.grid = takeValidatedGrid();
    this.timeRemaining = settings.matchDurationSec;
    this.nextElimRank = slots.length;

    this.players = slots.map((slot, idx) => {
      const sp = SPAWN_POINTS[idx % SPAWN_POINTS.length];
      return {
        id: `p_${idx}_${slot.userId ?? 'ai'}`,
        userId: slot.userId,
        name: slot.name,
        isAi: slot.isAi,
        aiDifficulty: slot.aiDifficulty ?? settings.aiDifficulty,
        spawnSlot: idx,
        x: sp.x,
        y: sp.y,
        gridX: sp.x,
        gridY: sp.y,
        facing: 'down',
        alive: true,
        lives: 1,
        speed: 4.2,
        maxBombs: 1,
        activeBombs: 0,
        bombRange: 2,
        hasRemote: false,
        hasKick: false,
        hasBombPass: false,
        shieldUntil: 0,
        fireSuitUntil: 0,
        slowUntil: 0,
        invulnerableUntil: 0,
        eliminations: 0,
        deaths: 0,
        blocksDestroyed: 0,
        powerupsCollected: 0,
        survivalTimeSeconds: 0,
        finalRank: null,
        cosmetics: slot.cosmetics,
        input: { move: 'none', placeBomb: false, detonateRemote: false },
        standingOnBombIds: new Set<string>(),
      };
    });
  }

  public setPlayerInput(playerId: string, move: MoveDir, placeBomb: boolean, detonateRemote: boolean): void {
    const p = this.players.find((pl) => pl.id === playerId || pl.userId === playerId);
    if (!p || !p.alive || p.isAi) return;
    p.input = {
      move,
      placeBomb: p.input.placeBomb || placeBomb,
      detonateRemote: p.input.detonateRemote || detonateRemote,
    };
  }

  public step(): void {
    if (this.status !== 'in_progress') return;
    this.tick += 1;
    this.elapsedSeconds += TICK_DT;
    this.timeRemaining = Math.max(0, this.timeRemaining - TICK_DT);

    // Poll AI service every 3 ticks (~120ms)
    this.aiTickCounter += 1;
    if (this.aiTickCounter >= 3 && !this.aiPending) {
      this.aiTickCounter = 0;
      void this.updateAiDecisions();
    }

    // 1. Update kicking bombs
    this.updateKickedBombs();

    // 2. Process player movement & bomb actions
    for (const p of this.players) {
      if (!p.alive) continue;
      p.survivalTimeSeconds = Math.floor(this.elapsedSeconds);
      this.movePlayer(p);

      if (p.input.placeBomb) {
        this.tryPlaceBomb(p);
        p.input.placeBomb = false;
      }
      if (p.input.detonateRemote && p.hasRemote) {
        this.detonatePlayerRemoteBombs(p);
        p.input.detonateRemote = false;
      }
      this.checkPowerUpPickup(p);
    }

    if (this.tick % 10 === 0 && this.telemetrySamples.length < 2000) {
      for (const p of this.players) {
        this.telemetrySamples.push({
          player_id: p.id,
          timestamp: Number(this.elapsedSeconds.toFixed(2)),
          x: p.x,
          y: p.y,
          speed_stat: p.speed,
          is_slowed: p.slowUntil > this.elapsedSeconds,
          alive: p.alive,
          active_bombs: p.activeBombs,
          max_bombs: p.maxBombs,
        });
      }
    }

    // 3. Countdown bombs & trigger explosions
    const toExplode: BombState[] = [];
    for (const b of this.bombs) {
      if (!b.isRemote) {
        b.fuseRemaining -= TICK_DT;
        if (b.fuseRemaining <= 0) {
          toExplode.push(b);
        }
      }
    }
    for (const b of toExplode) {
      this.explodeBomb(b);
    }

    // 4. Update active explosion visuals & damage
    for (const exp of this.explosions) {
      exp.remaining -= TICK_DT;
      this.applyExplosionDamage(exp);
    }
    this.explosions = this.explosions.filter((e) => e.remaining > 0);

    // 5. Check match end conditions
    this.checkMatchEnd();
  }

  private movePlayer(p: MatchParticipantState): void {
    const dir = p.input.move;
    if (dir === 'none') return;
    p.facing = dir;

    const { dx, dy } = DIRS[dir];
    const now = this.elapsedSeconds;
    const effectiveSpeed = p.slowUntil > now ? p.speed * 0.6 : p.speed;
    const dist = effectiveSpeed * TICK_DT;

    let nx = p.x + dx * dist;
    let ny = p.y + dy * dist;

    // Corner-assist alignment toward track center
    const alignRate = Math.min(1, dist * 3.8);
    if (dx !== 0) {
      const targetY = Math.round(p.y);
      if (Math.abs(targetY - p.y) <= 0.49) {
        ny = p.y + (targetY - p.y) * alignRate;
      }
    } else if (dy !== 0) {
      const targetX = Math.round(p.x);
      if (Math.abs(targetX - p.x) <= 0.49) {
        nx = p.x + (targetX - p.x) * alignRate;
      }
    }

    // Update bombs the player is no longer standing on
    for (const bombId of Array.from(p.standingOnBombIds)) {
      const b = this.bombs.find((bm) => bm.id === bombId);
      if (!b || Math.hypot(p.x - b.x, p.y - b.y) > 0.72) {
        p.standingOnBombIds.delete(bombId);
      }
    }

    if (this.canOccupy(p, nx, ny, dx, dy)) {
      p.x = nx;
      p.y = ny;
      p.gridX = Math.round(p.x);
      p.gridY = Math.round(p.y);
    } else if (dx !== 0) {
      // Slide toward lane center if blocked by a corner while turning horizontally
      const targetY = Math.round(p.y);
      const diffY = targetY - p.y;
      if (Math.abs(diffY) > 0.001 && Math.abs(diffY) <= 0.49) {
        const stepY = Math.sign(diffY) * Math.min(Math.abs(diffY), dist);
        const slidY = p.y + stepY;
        const laneX = Math.round(p.x) + dx;
        if (
          laneX >= 0 &&
          laneX < GRID_SIZE &&
          this.grid[targetY]?.[laneX] === 0 &&
          this.canOccupy(p, p.x, slidY, 0, Math.sign(diffY))
        ) {
          p.y = slidY;
          p.gridY = Math.round(p.y);
        }
      }
    } else if (dy !== 0) {
      // Slide toward lane center if blocked by a corner while turning vertically
      const targetX = Math.round(p.x);
      const diffX = targetX - p.x;
      if (Math.abs(diffX) > 0.001 && Math.abs(diffX) <= 0.49) {
        const stepX = Math.sign(diffX) * Math.min(Math.abs(diffX), dist);
        const slidX = p.x + stepX;
        const laneY = Math.round(p.y) + dy;
        if (
          laneY >= 0 &&
          laneY < GRID_SIZE &&
          this.grid[laneY]?.[targetX] === 0 &&
          this.canOccupy(p, slidX, p.y, Math.sign(diffX), 0)
        ) {
          p.x = slidX;
          p.gridX = Math.round(p.x);
        }
      }
    }
  }

  private canOccupy(p: MatchParticipantState, nx: number, ny: number, dx: number, dy: number): boolean {
    const half = 0.34;
    const corners = [
      { cx: Math.round(nx - half), cy: Math.round(ny - half) },
      { cx: Math.round(nx + half), cy: Math.round(ny - half) },
      { cx: Math.round(nx - half), cy: Math.round(ny + half) },
      { cx: Math.round(nx + half), cy: Math.round(ny + half) },
    ];

    for (const { cx, cy } of corners) {
      if (cx < 0 || cy < 0 || cx >= GRID_SIZE || cy >= GRID_SIZE) return false;
      if (this.grid[cy][cx] !== 0) return false;

      const bomb = this.bombs.find((b) => b.x === cx && b.y === cy);
      if (bomb && !p.standingOnBombIds.has(bomb.id) && !p.hasBombPass) {
        if (p.hasKick && bomb.kickDx === 0 && bomb.kickDy === 0) {
          // Kick bomb in movement direction
          bomb.kickDx = dx;
          bomb.kickDy = dy;
        }
        return false;
      }
    }
    return true;
  }

  private updateKickedBombs(): void {
    const kickSpeed = 8.5 * TICK_DT;
    for (const b of this.bombs) {
      if (b.kickDx === 0 && b.kickDy === 0) continue;
      const nextFx = b.fx + b.kickDx * kickSpeed;
      const nextFy = b.fy + b.kickDy * kickSpeed;
      const aheadX = Math.round(nextFx + b.kickDx * 0.45);
      const aheadY = Math.round(nextFy + b.kickDy * 0.45);

      const blockedByWall =
        aheadX < 0 || aheadY < 0 || aheadX >= GRID_SIZE || aheadY >= GRID_SIZE || this.grid[aheadY][aheadX] !== 0;
      const blockedByBomb = this.bombs.some((other) => other.id !== b.id && other.x === aheadX && other.y === aheadY);
      const blockedByPlayer = this.players.some(
        (pl) => pl.alive && pl.gridX === aheadX && pl.gridY === aheadY && !pl.standingOnBombIds.has(b.id),
      );

      if (blockedByWall || blockedByBomb || blockedByPlayer) {
        b.fx = Math.round(b.fx);
        b.fy = Math.round(b.fy);
        b.x = b.fx;
        b.y = b.fy;
        b.kickDx = 0;
        b.kickDy = 0;
      } else {
        b.fx = nextFx;
        b.fy = nextFy;
        b.x = Math.round(b.fx);
        b.y = Math.round(b.fy);
      }
    }
  }

  private tryPlaceBomb(p: MatchParticipantState): void {
    if (p.activeBombs >= p.maxBombs) return;
    const gx = p.gridX;
    const gy = p.gridY;
    if (this.grid[gy]?.[gx] !== 0) return;
    if (this.bombs.some((b) => b.x === gx && b.y === gy)) return;

    const bomb: BombState = {
      id: uuidv4(),
      x: gx,
      y: gy,
      fx: gx,
      fy: gy,
      range: p.bombRange,
      fuseRemaining: DEFAULT_FUSE_SEC,
      ownerId: p.id,
      isRemote: p.hasRemote,
      kickDx: 0,
      kickDy: 0,
      bombSkinKey: p.cosmetics.bombSkinKey,
      explosionKey: p.cosmetics.explosionKey,
    };
    this.bombs.push(bomb);
    p.activeBombs += 1;
    p.standingOnBombIds.add(bomb.id);
    if (this.heatmapEvents.length < 1500) {
      this.heatmapEvents.push({ x: gx, y: gy, event_type: 'bomb', weight: 1.0 });
    }
  }

  private detonatePlayerRemoteBombs(p: MatchParticipantState): void {
    const owned = this.bombs.filter((b) => b.ownerId === p.id && b.isRemote);
    for (const b of owned) {
      this.explodeBomb(b);
    }
  }

  private explodeBomb(bomb: BombState): void {
    const idx = this.bombs.findIndex((b) => b.id === bomb.id);
    if (idx === -1) return;
    this.bombs.splice(idx, 1);

    const owner = this.players.find((p) => p.id === bomb.ownerId);
    if (owner) {
      owner.activeBombs = Math.max(0, owner.activeBombs - 1);
    }

    const cells: Array<{ x: number; y: number }> = [{ x: bomb.x, y: bomb.y }];
    const chainBombs: BombState[] = [];

    for (const { dx, dy } of Object.values(DIRS)) {
      for (let step = 1; step <= bomb.range; step++) {
        const nx = bomb.x + dx * step;
        const ny = bomb.y + dy * step;
        if (nx < 0 || ny < 0 || nx >= GRID_SIZE || ny >= GRID_SIZE) break;

        const cell = this.grid[ny][nx];
        if (cell === 1) break; // Indestructible wall blocks blast

        cells.push({ x: nx, y: ny });

        const hitBomb = this.bombs.find((b) => b.x === nx && b.y === ny);
        if (hitBomb) {
          chainBombs.push(hitBomb);
        }

        if (cell === 2) {
          // Destroy crate and maybe spawn powerup
          this.grid[ny][nx] = 0;
          if (owner) owner.blocksDestroyed += 1;
          this.maybeSpawnPowerUp(nx, ny);
          break;
        }
      }
    }

    const exp: ExplosionEvent = {
      id: uuidv4(),
      cells,
      remaining: EXPLOSION_VISUAL_SEC,
      explosionKey: bomb.explosionKey,
    };
    this.explosions.push(exp);
    this.applyExplosionDamage(exp, bomb.ownerId);

    for (const cb of chainBombs) {
      this.explodeBomb(cb);
    }
  }

  private applyExplosionDamage(exp: ExplosionEvent, attackerId?: string): void {
    const now = this.elapsedSeconds;
    const cellSet = new Set(exp.cells.map((c) => `${c.x},${c.y}`));
    const eliminatedThisTick: MatchParticipantState[] = [];

    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.invulnerableUntil > now || p.fireSuitUntil > now) continue;
      if (!cellSet.has(`${p.gridX},${p.gridY}`)) continue;

      if (p.shieldUntil > now) {
        p.shieldUntil = 0;
        p.invulnerableUntil = now + 1.2;
        continue;
      }

      if (p.lives > 1) {
        p.lives -= 1;
        p.invulnerableUntil = now + 2.0;
        continue;
      }

      p.alive = false;
      p.deaths += 1;
      eliminatedThisTick.push(p);

      if (attackerId && attackerId !== p.id) {
        const attacker = this.players.find((a) => a.id === attackerId);
        if (attacker) attacker.eliminations += 1;
      }
    }

    if (eliminatedThisTick.length > 0) {
      const rank = this.nextElimRank;
      for (const ep of eliminatedThisTick) {
        ep.finalRank = rank;
      }
      this.nextElimRank -= eliminatedThisTick.length;
    }
  }

  private maybeSpawnPowerUp(x: number, y: number): void {
    const dropChance = Number(memStore.systemConfig.powerupDropChance ?? 0.35);
    if (Math.random() > dropChance) return;

    const entries = Object.entries(DEFAULT_WEIGHTS) as Array<[PowerUpType, number]>;
    const filtered = this.settings.extraLifeEnabled
      ? entries
      : entries.filter(([type]) => type !== 'extra_life');
    const total = filtered.reduce((acc, [, w]) => acc + w, 0);
    let roll = Math.random() * total;
    let chosen: PowerUpType = 'bomb_up';
    for (const [type, weight] of filtered) {
      roll -= weight;
      if (roll <= 0) {
        chosen = type;
        break;
      }
    }
    this.powerups.push({ id: uuidv4(), x, y, type: chosen });
  }

  private checkPowerUpPickup(p: MatchParticipantState): void {
    const idx = this.powerups.findIndex((pu) => pu.x === p.gridX && pu.y === p.gridY);
    if (idx === -1) return;
    const [pu] = this.powerups.splice(idx, 1);
    p.powerupsCollected += 1;
    if (this.heatmapEvents.length < 1500) {
      this.heatmapEvents.push({ x: pu.x, y: pu.y, event_type: 'powerup_pickup', weight: 1.5 });
    }
    const now = this.elapsedSeconds;

    switch (pu.type) {
      case 'bomb_up':
        p.maxBombs = Math.min(6, p.maxBombs + 1);
        break;
      case 'fire_up':
        p.bombRange = Math.min(8, p.bombRange + 1);
        break;
      case 'speed_up':
        p.speed = Math.min(7.2, p.speed + 0.6);
        break;
      case 'shield':
        p.shieldUntil = now + 10;
        break;
      case 'remote_bomb':
        p.hasRemote = true;
        break;
      case 'bomb_kick':
        p.hasKick = true;
        break;
      case 'bomb_pass':
        p.hasBombPass = true;
        break;
      case 'fire_suit':
        p.fireSuitUntil = now + 8;
        break;
      case 'slow':
        for (const other of this.players) {
          if (other.id !== p.id && other.alive) {
            other.slowUntil = now + 6;
          }
        }
        break;
      case 'extra_life':
        p.lives = Math.min(3, p.lives + 1);
        break;
    }
  }

  private checkMatchEnd(): void {
    const alivePlayers = this.players.filter((p) => p.alive);
    if (alivePlayers.length === 1) {
      alivePlayers[0].finalRank = 1;
      this.winnerId = alivePlayers[0].id;
      this.status = 'finished';
      return;
    }
    if (alivePlayers.length === 0) {
      this.isDraw = true;
      this.status = 'finished';
      return;
    }
    if (this.timeRemaining <= 0) {
      // Time expired: sort survivors by eliminations then blocksDestroyed
      const sorted = [...alivePlayers].sort(
        (a, b) => b.eliminations - a.eliminations || b.blocksDestroyed - a.blocksDestroyed,
      );
      if (sorted.length >= 2 && sorted[0].eliminations === sorted[1].eliminations && sorted[0].blocksDestroyed === sorted[1].blocksDestroyed) {
        this.isDraw = true;
        for (const s of sorted) s.finalRank = 1;
      } else {
        sorted.forEach((s, i) => {
          s.finalRank = i + 1;
        });
        this.winnerId = sorted[0].id;
      }
      this.status = 'finished';
    }
  }

  private async updateAiDecisions(): Promise<void> {
    const aiTargets: Array<[string, AIDifficulty]> = this.players
      .filter((p) => p.isAi && p.alive)
      .map((p) => [p.id, p.aiDifficulty ?? 'normal']);

    if (aiTargets.length === 0) return;
    this.aiPending = true;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 400);
      const res = await fetch(`${env.aiServiceUrl}/decide-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          grid_size: GRID_SIZE,
          grid: this.grid,
          bombs: this.bombs.map((b) => ({
            x: b.x,
            y: b.y,
            range: b.range,
            fuse_remaining: Math.max(0, b.fuseRemaining),
            owner_id: b.ownerId,
            is_remote: b.isRemote,
          })),
          active_explosions: this.explosions.flatMap((e) => e.cells.map((c) => [c.x, c.y])),
          powerups: this.powerups.map((pu) => ({ x: pu.x, y: pu.y, type: pu.type })),
          players: this.players.map((p) => ({
            id: p.id,
            x: p.x,
            y: p.y,
            grid_x: p.gridX,
            grid_y: p.gridY,
            alive: p.alive,
            active_bombs: p.activeBombs,
            max_bombs: p.maxBombs,
            bomb_range: p.bombRange,
            has_shield: p.shieldUntil > this.elapsedSeconds,
            has_bomb_pass: p.hasBombPass,
            has_remote: p.hasRemote,
          })),
          ai_targets: aiTargets,
        }),
      });
      clearTimeout(timer);

      if (res.ok) {
        const decisions = (await res.json()) as Array<{
          ai_player_id: string;
          move: MoveDir;
          place_bomb: boolean;
          detonate_remote: boolean;
        }>;
        for (const dec of decisions) {
          const ai = this.players.find((p) => p.id === dec.ai_player_id);
          if (ai && ai.alive) {
            ai.input = {
              move: dec.move,
              placeBomb: this.elapsedSeconds >= 1.5 ? dec.place_bomb : false,
              detonateRemote: dec.detonate_remote,
            };
          }
        }
      }
    } catch {
      // Local fallback safe-step if Python AI service is temporarily offline
      const dirs: MoveDir[] = ['up', 'down', 'left', 'right'];
      for (const [aiId] of aiTargets) {
        const ai = this.players.find((p) => p.id === aiId);
        if (ai && ai.alive && Math.random() < 0.35) {
          ai.input = {
            move: dirs[Math.floor(Math.random() * dirs.length)],
            placeBomb: false,
            detonateRemote: false,
          };
        }
      }
    } finally {
      this.aiPending = false;
    }
  }

  public getSnapshot(): GameSnapshot {
    const now = this.elapsedSeconds;
    return {
      roomId: this.roomId,
      roomCode: this.roomCode,
      status: this.status,
      arenaCode: this.settings.arenaCode,
      gridSize: GRID_SIZE,
      grid: this.grid,
      timeRemaining: Math.ceil(this.timeRemaining),
      tick: this.tick,
      players: this.players.map((p) => ({
        id: p.id,
        userId: p.userId,
        name: p.name,
        isAi: p.isAi,
        x: Number(p.x.toFixed(3)),
        y: Number(p.y.toFixed(3)),
        gridX: p.gridX,
        gridY: p.gridY,
        facing: p.facing,
        alive: p.alive,
        lives: p.lives,
        maxBombs: p.maxBombs,
        activeBombs: p.activeBombs,
        bombRange: p.bombRange,
        speed: Number(p.speed.toFixed(2)),
        hasRemote: p.hasRemote,
        hasKick: p.hasKick,
        hasBombPass: p.hasBombPass,
        hasShield: p.shieldUntil > now,
        hasFireSuit: p.fireSuitUntil > now,
        isSlowed: p.slowUntil > now,
        eliminations: p.eliminations,
        finalRank: p.finalRank,
        cosmetics: p.cosmetics,
      })),
      bombs: this.bombs.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        fx: Number(b.fx.toFixed(3)),
        fy: Number(b.fy.toFixed(3)),
        fuseRemaining: Number(b.fuseRemaining.toFixed(2)),
        isRemote: b.isRemote,
        bombSkinKey: b.bombSkinKey,
      })),
      powerups: this.powerups,
      explosions: this.explosions,
      winnerId: this.winnerId,
      isDraw: this.isDraw,
    };
  }
}
