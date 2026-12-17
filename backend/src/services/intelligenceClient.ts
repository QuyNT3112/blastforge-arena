import { env } from '../config/env.js';
import { generateArenaGrid, GRID_SIZE } from '../game/arenaGenerator.js';

export interface TelemetrySample {
  player_id: string;
  timestamp: number;
  x: number;
  y: number;
  speed_stat: number;
  is_slowed: boolean;
  alive: boolean;
  active_bombs: number;
  max_bombs: number;
}

export interface HeatmapEventInput {
  x: number;
  y: number;
  event_type: 'bomb' | 'explosion' | 'elimination' | 'powerup_pickup';
  weight?: number;
}

export interface MatchIntelligenceRecord {
  matchId: string;
  antiCheat: unknown | null;
  heatmap: unknown | null;
  analyzedAt: string;
}

const MAP_POOL_TARGET = 4;
const MAX_STORED_REPORTS = 100;

const validatedMapPool: number[][][] = [];
let mapRefillInFlight = false;
export const matchIntelligenceStore = new Map<string, MatchIntelligenceRecord>();

async function postJson<T>(path: string, payload: unknown, timeoutMs = 2500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${env.aiServiceUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Refills the background pool of BFS-validated symmetric maps from FastAPI.
 * Non-blocking so match startup stays O(1).
 */
export function warmValidatedMapPool(): void {
  if (mapRefillInFlight || validatedMapPool.length >= MAP_POOL_TARGET) return;
  mapRefillInFlight = true;

  void (async () => {
    try {
      while (validatedMapPool.length < MAP_POOL_TARGET) {
        const data = await postJson<{ grid: number[][]; validation?: { is_valid: boolean } }>(
          '/maps/generate',
          { grid_size: GRID_SIZE, crate_density: 0.55, symmetry: 'quad' },
          1500,
        );
        if (!data || !data.validation?.is_valid || !Array.isArray(data.grid)) {
          break;
        }
        validatedMapPool.push(data.grid);
      }
    } finally {
      mapRefillInFlight = false;
    }
  })();
}

/**
 * Returns a pre-validated symmetric map from FastAPI if available,
 * otherwise falls back synchronously to local arenaGenerator.
 */
export function takeValidatedGrid(): number[][] {
  const cached = validatedMapPool.shift();
  warmValidatedMapPool();
  if (cached) {
    return cached.map((row) => [...row]);
  }
  return generateArenaGrid();
}

/**
 * Offloads post-match anti-cheat verification and combat heatmap generation
 * to Python FastAPI without blocking the Node.js WebSocket event loop.
 */
export function submitMatchIntelligence(params: {
  matchId: string;
  gridSize: number;
  grid: number[][];
  samples: TelemetrySample[];
  events: HeatmapEventInput[];
}): void {
  void (async () => {
    const [antiCheat, heatmap] = await Promise.all([
      postJson('/analytics/anti-cheat', {
        match_id: params.matchId,
        grid_size: params.gridSize,
        grid: params.grid,
        samples: params.samples,
      }),
      postJson('/analytics/heatmap', {
        match_id: params.matchId,
        grid_size: params.gridSize,
        events: params.events,
        normalize: true,
      }),
    ]);

    if (matchIntelligenceStore.size >= MAX_STORED_REPORTS) {
      const oldestKey = matchIntelligenceStore.keys().next().value;
      if (oldestKey) matchIntelligenceStore.delete(oldestKey);
    }

    matchIntelligenceStore.set(params.matchId, {
      matchId: params.matchId,
      antiCheat,
      heatmap,
      analyzedAt: new Date().toISOString(),
    });
  })();
}

export async function proxyFastApiPost<T>(path: string, payload: unknown, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${env.aiServiceUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`FastAPI ${path} failed (${res.status}): ${text}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
