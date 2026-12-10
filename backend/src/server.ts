import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import http from 'http';
import jwt from 'jsonwebtoken';
import { WebSocketServer } from 'ws';
import { env } from './config/env.js';
import { roomManager } from './game/roomManager.js';
import { MoveDir } from './game/types.js';
import { AuthPayload, rateLimit } from './middleware/auth.js';
import { adminRouter } from './routes/adminRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { progressionRouter } from './routes/progressionRoutes.js';
import { roomRouter } from './routes/roomRoutes.js';
import { shopRouter } from './routes/shopRoutes.js';
import { socialRouter } from './routes/socialRoutes.js';
import { seedDefaultUsers } from './services/authService.js';

export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigin, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(rateLimit(180, 60_000));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'blastforge-backend', inMemory: env.useInMemoryDb });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/rooms', roomRouter);
  app.use('/api/shop', shopRouter);
  app.use('/api/progression', progressionRouter);
  app.use('/api/social', socialRouter);
  app.use('/api/admin', adminRouter);

  return app;
}

export async function startServer() {
  await seedDefaultUsers();
  const app = createApp();
  const server = http.createServer(app);

  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws, req) => {
    try {
      const url = new URL(req.url ?? '', `http://${req.headers.host}`);
      const token = url.searchParams.get('token');
      const roomId = url.searchParams.get('roomId');
      if (!token || !roomId) {
        ws.close(4001, 'Missing token or roomId');
        return;
      }

      const decoded = jwt.verify(token, env.jwtAccessSecret) as AuthPayload;
      roomManager.attachClient(roomId, decoded.userId, ws);

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString()) as {
            type: string;
            move?: MoveDir;
            placeBomb?: boolean;
            detonateRemote?: boolean;
          };
          if (msg.type === 'player_input') {
            roomManager.handlePlayerInput(
              roomId,
              decoded.userId,
              msg.move ?? 'none',
              Boolean(msg.placeBomb),
              Boolean(msg.detonateRemote),
            );
          }
        } catch {
          // Ignore malformed client input
        }
      });
    } catch {
      ws.close(4002, 'Authentication failed');
    }
  });

  server.listen(env.port, () => {
    console.log(`[BlastForge Backend] Listening on http://localhost:${env.port}`);
  });
  return server;
}

if (process.env.NODE_ENV !== 'test') {
  void startServer();
}
