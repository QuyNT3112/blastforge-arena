import { v4 as uuidv4 } from 'uuid';
import { WebSocket } from 'ws';
import { memStore } from '../db/database.js';
import { resolveEquippedCosmetics } from '../services/economyService.js';
import { recordMatchCompletion } from '../services/progressionService.js';
import { submitMatchIntelligence, warmValidatedMapPool } from '../services/intelligenceClient.js';
import { AuthoritativeGameEngine, TICK_RATE } from './gameEngine.js';
import { AIDifficulty, LobbySlot, MoveDir, RoomSettings } from './types.js';

const AI_CHARACTERS = [
  'char_moss_hop',
  'char_frost_cub',
  'char_sand_fox',
  'char_volt_imp',
  'char_coral_fin',
  'char_astro_pug',
  'char_void_knight',
];

const AI_NAMES = ['Bombo', 'Sparky', 'Frosty', 'Dune', 'Volt', 'Nori', 'Nova'];

export interface GameRoom {
  id: string;
  code: string;
  hostUserId: string;
  mode: 'solo' | 'online';
  status: 'lobby' | 'countdown' | 'in_progress' | 'finished';
  settings: RoomSettings;
  slots: LobbySlot[];
  engine: AuthoritativeGameEngine | null;
  clients: Map<string, WebSocket>; // userId -> ws
  tickInterval?: NodeJS.Timeout;
  broadcastInterval?: NodeJS.Timeout;
  countdownTimer?: NodeJS.Timeout;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

class RoomManager {
  private rooms = new Map<string, GameRoom>();

  public listPublicRooms() {
    return Array.from(this.rooms.values())
      .filter((r) => !r.settings.isPrivate && r.mode === 'online' && r.status === 'lobby')
      .map((r) => ({
        id: r.id,
        code: r.code,
        hostUserId: r.hostUserId,
        arenaCode: r.settings.arenaCode,
        playerCount: r.slots.filter((s) => !s.isAi).length,
        maxPlayers: r.settings.maxPlayers,
        aiFill: r.settings.aiFill,
        status: r.status,
      }));
  }

  public getRoom(roomIdOrCode: string): GameRoom | undefined {
    const byId = this.rooms.get(roomIdOrCode);
    if (byId) return byId;
    const upper = roomIdOrCode.toUpperCase();
    return Array.from(this.rooms.values()).find((r) => r.code === upper);
  }

  public createRoom(
    hostUserId: string,
    mode: 'solo' | 'online',
    partialSettings?: Partial<RoomSettings>,
    customColor?: string,
  ): GameRoom {
    const user = memStore.users.get(hostUserId);
    const hostName = user?.username ?? 'Player';
    warmValidatedMapPool();

    const maxPlayers = Math.min(8, Math.max(4, partialSettings?.maxPlayers ?? 4));
    const settings: RoomSettings = {
      arenaCode: partialSettings?.arenaCode ?? 'GREEN_FOREST',
      matchDurationSec: partialSettings?.matchDurationSec ?? 180,
      aiFill: mode === 'solo' ? true : (partialSettings?.aiFill ?? true),
      aiDifficulty: partialSettings?.aiDifficulty ?? 'normal',
      maxPlayers,
      isPrivate: mode === 'solo' ? true : (partialSettings?.isPrivate ?? false),
      extraLifeEnabled: partialSettings?.extraLifeEnabled ?? true,
    };

    const cosmetics = resolveEquippedCosmetics(hostUserId);
    if (customColor) cosmetics.customColor = customColor;

    const room: GameRoom = {
      id: uuidv4(),
      code: generateRoomCode(),
      hostUserId,
      mode,
      status: 'lobby',
      settings,
      slots: [
        {
          slot: 0,
          userId: hostUserId,
          name: hostName,
          isAi: false,
          ready: true,
          connected: true,
          cosmetics,
        },
      ],
      engine: null,
      clients: new Map(),
    };

    this.rooms.set(room.id, room);
    return room;
  }

  public joinRoom(roomIdOrCode: string, userId: string, customColor?: string): GameRoom {
    const room = this.getRoom(roomIdOrCode);
    if (!room) throw new Error('Room not found');

    const existing = room.slots.find((s) => s.userId === userId);
    if (existing) {
      existing.connected = true;
      if (customColor) existing.cosmetics.customColor = customColor;
      return room;
    }

    if (room.status !== 'lobby') {
      throw new Error('Match already in progress');
    }

    const humanCount = room.slots.filter((s) => !s.isAi).length;
    if (humanCount >= room.settings.maxPlayers) {
      throw new Error('Room is full');
    }

    const user = memStore.users.get(userId);
    const joinCosmetics = resolveEquippedCosmetics(userId);
    if (customColor) joinCosmetics.customColor = customColor;
    room.slots.push({
      slot: room.slots.length,
      userId,
      name: user?.username ?? 'Player',
      isAi: false,
      ready: false,
      connected: true,
      cosmetics: joinCosmetics,
    });
    this.broadcastRoomState(room);
    return room;
  }

  public leaveRoom(roomId: string, userId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.clients.delete(userId);

    if (room.status === 'lobby') {
      room.slots = room.slots.filter((s) => s.userId !== userId);
      if (room.slots.filter((s) => !s.isAi).length === 0) {
        this.cleanupRoom(room.id);
        return;
      }
      if (room.hostUserId === userId) {
        const nextHost = room.slots.find((s) => !s.isAi && s.userId);
        if (nextHost?.userId) room.hostUserId = nextHost.userId;
      }
      this.broadcastRoomState(room);
    } else {
      const slot = room.slots.find((s) => s.userId === userId);
      if (slot) slot.connected = false;
    }
  }

  public setReady(roomId: string, userId: string, ready: boolean): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error('Room not found');
    const slot = room.slots.find((s) => s.userId === userId);
    if (!slot) throw new Error('Not in room');
    slot.ready = ready;
    this.broadcastRoomState(room);
    return room;
  }

  public updateSettings(roomId: string, userId: string, partial: Partial<RoomSettings>): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error('Room not found');
    if (room.hostUserId !== userId) throw new Error('Only host can change settings');
    if (room.status !== 'lobby') throw new Error('Cannot change settings mid-match');

    room.settings = {
      ...room.settings,
      ...partial,
      maxPlayers: Math.min(8, Math.max(4, partial.maxPlayers ?? room.settings.maxPlayers)),
    };
    this.broadcastRoomState(room);
    return room;
  }

  public startMatch(roomId: string, requesterUserId: string): GameRoom {
    const room = this.rooms.get(roomId);
    if (!room) throw new Error('Room not found');
    if (room.hostUserId !== requesterUserId) throw new Error('Only host can start match');
    if (room.status !== 'lobby') throw new Error('Match already started');

    const humanSlots = room.slots.filter((s) => !s.isAi);
    if (!room.settings.aiFill && humanSlots.length < 4) {
      throw new Error('At least 4 human players are required when AI filling is disabled');
    }
    if (!room.settings.aiFill && humanSlots.some((s) => !s.ready)) {
      throw new Error('All human players must be ready');
    }

    // Fill remaining slots up to maxPlayers (at least 4 total participants)
    const targetCount = Math.max(4, Math.min(8, room.settings.maxPlayers));
    const finalSlots: LobbySlot[] = [...humanSlots];
    if (room.settings.aiFill) {
      let aiIdx = 0;
      while (finalSlots.length < targetCount) {
        const charKey = AI_CHARACTERS[aiIdx % AI_CHARACTERS.length];
        const aiName = `${AI_NAMES[aiIdx % AI_NAMES.length]} (AI)`;
        finalSlots.push({
          slot: finalSlots.length,
          userId: null,
          name: aiName,
          isAi: true,
          aiDifficulty: room.settings.aiDifficulty as AIDifficulty,
          ready: true,
          connected: true,
          cosmetics: {
            characterKey: charKey,
            bombSkinKey: 'bomb_classic',
            explosionKey: 'expl_classic',
            trailKey: 'trail_none',
            victoryKey: 'victory_jump',
          },
        });
        aiIdx += 1;
      }
    }

    if (finalSlots.length < 4) {
      throw new Error('Match must have at least 4 total participants');
    }

    room.slots = finalSlots;
    room.status = 'in_progress';
    room.engine = new AuthoritativeGameEngine(room.id, room.code, room.settings, room.slots);

    room.tickInterval = setInterval(() => {
      if (!room.engine) return;
      room.engine.step();
      if (room.engine.status === 'finished') {
        this.finishMatch(room);
      }
    }, Math.floor(1000 / TICK_RATE));

    // Broadcast authoritative snapshot at ~15 Hz
    room.broadcastInterval = setInterval(() => {
      if (!room.engine) return;
      this.broadcast(room, { type: 'game_snapshot', snapshot: room.engine.getSnapshot() });
    }, 66);

    this.broadcastRoomState(room);
    if (room.engine) {
      this.broadcast(room, { type: 'game_snapshot', snapshot: room.engine.getSnapshot() });
    }
    return room;
  }

  private finishMatch(room: GameRoom): void {
    if (!room.engine || room.status === 'finished') return;
    room.status = 'finished';
    if (room.tickInterval) clearInterval(room.tickInterval);
    if (room.broadcastInterval) clearInterval(room.broadcastInterval);

    const snapshot = room.engine.getSnapshot();
    this.broadcast(room, { type: 'game_snapshot', snapshot });

    recordMatchCompletion({
      matchId: room.id,
      matchCode: room.code,
      modeCode: room.mode === 'solo' ? 'SOLO_AI' : 'ONLINE_CLASSIC',
      arenaCode: room.settings.arenaCode,
      durationSeconds: Math.floor(room.engine.elapsedSeconds),
      winnerId: room.engine.winnerId,
      isDraw: room.engine.isDraw,
      participants: room.engine.players.map((p) => ({
        participantId: p.id,
        userId: p.userId,
        name: p.name,
        isAi: p.isAi,
        rank: p.finalRank ?? 1,
        eliminations: p.eliminations,
        blocksDestroyed: p.blocksDestroyed,
        powerupsCollected: p.powerupsCollected,
        survivalTimeSeconds: p.survivalTimeSeconds,
      })),
    });

    this.broadcast(room, { type: 'match_ended', winnerId: room.engine.winnerId, isDraw: room.engine.isDraw });

    submitMatchIntelligence({
      matchId: room.id,
      gridSize: room.engine.grid.length,
      grid: room.engine.grid,
      samples: room.engine.telemetrySamples,
      events: room.engine.heatmapEvents,
    });
  }

  public attachClient(roomId: string, userId: string, ws: WebSocket): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.clients.set(userId, ws);
    const slot = room.slots.find((s) => s.userId === userId);
    if (slot) slot.connected = true;

    this.sendTo(ws, {
      type: 'room_state',
      room: this.serializeRoom(room),
    });
    if (room.engine) {
      this.sendTo(ws, { type: 'game_snapshot', snapshot: room.engine.getSnapshot() });
    }
  }

  public handlePlayerInput(roomId: string, userId: string, move: MoveDir, placeBomb: boolean, detonateRemote: boolean): void {
    const room = this.rooms.get(roomId);
    if (!room?.engine) return;
    room.engine.setPlayerInput(userId, move, placeBomb, detonateRemote);
  }

  public serializeRoom(room: GameRoom) {
    return {
      id: room.id,
      code: room.code,
      hostUserId: room.hostUserId,
      mode: room.mode,
      status: room.status,
      settings: room.settings,
      slots: room.slots,
    };
  }

  private broadcastRoomState(room: GameRoom): void {
    this.broadcast(room, { type: 'room_state', room: this.serializeRoom(room) });
  }

  private broadcast(room: GameRoom, payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const ws of room.clients.values()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }

  private sendTo(ws: WebSocket, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  private cleanupRoom(roomId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    if (room.tickInterval) clearInterval(room.tickInterval);
    if (room.broadcastInterval) clearInterval(room.broadcastInterval);
    if (room.countdownTimer) clearInterval(room.countdownTimer);
    this.rooms.delete(roomId);
  }
}

export const roomManager = new RoomManager();
