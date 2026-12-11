import { Router } from 'express';
import { z } from 'zod';
import { memStore } from '../db/database.js';
import { roomManager } from '../game/roomManager.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';

export const roomRouter = Router();

roomRouter.get('/arenas', (_req, res) => {
  res.json({ arenas: memStore.arenas });
});

roomRouter.get('/', requireAuth, (_req, res) => {
  res.json({ rooms: roomManager.listPublicRooms() });
});

roomRouter.post('/create', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        mode: z.enum(['solo', 'online']),
        customColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
        settings: z
          .object({
            arenaCode: z.enum(['GREEN_FOREST', 'DESERT_TEMPLE', 'FROZEN_CASTLE']).optional(),
            matchDurationSec: z.number().int().min(60).max(600).optional(),
            aiFill: z.boolean().optional(),
            aiDifficulty: z.enum(['easy', 'normal', 'hard']).optional(),
            maxPlayers: z.number().int().min(4).max(8).optional(),
            isPrivate: z.boolean().optional(),
            extraLifeEnabled: z.boolean().optional(),
          })
          .optional(),
      })
      .parse(req.body);

    const room = roomManager.createRoom(req.auth!.userId, body.mode, body.settings, body.customColor);
    if (body.mode === 'solo') {
      roomManager.startMatch(room.id, req.auth!.userId);
    }
    res.status(201).json({ room: roomManager.serializeRoom(room) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to create room' });
  }
});

roomRouter.post('/join', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const { roomCodeOrId, customColor } = z
      .object({
        roomCodeOrId: z.string().min(1),
        customColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
      })
      .parse(req.body);
    const room = roomManager.joinRoom(roomCodeOrId, req.auth!.userId, customColor);
    res.json({ room: roomManager.serializeRoom(room) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to join room' });
  }
});

roomRouter.post('/:roomId/ready', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const { ready } = z.object({ ready: z.boolean() }).parse(req.body);
    const room = roomManager.setReady(String(req.params.roomId), req.auth!.userId, ready);
    res.json({ room: roomManager.serializeRoom(room) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update ready state' });
  }
});

roomRouter.patch('/:roomId/settings', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const room = roomManager.updateSettings(String(req.params.roomId), req.auth!.userId, req.body);
    res.json({ room: roomManager.serializeRoom(room) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update settings' });
  }
});

roomRouter.post('/:roomId/start', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const room = roomManager.startMatch(String(req.params.roomId), req.auth!.userId);
    res.json({ room: roomManager.serializeRoom(room) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to start match' });
  }
});

roomRouter.post('/:roomId/leave', requireAuth, (req: AuthenticatedRequest, res) => {
  roomManager.leaveRoom(String(req.params.roomId), req.auth!.userId);
  res.json({ success: true });
});
