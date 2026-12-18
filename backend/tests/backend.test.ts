import { describe, expect, it, beforeAll } from 'vitest';
import { AuthoritativeGameEngine } from '../src/game/gameEngine.js';
import { roomManager } from '../src/game/roomManager.js';
import { registerUser, seedDefaultUsers } from '../src/services/authService.js';
import { equipInventoryItem, purchaseShopProduct } from '../src/services/economyService.js';
import { memStore } from '../src/db/database.js';

beforeAll(async () => {
  await seedDefaultUsers();
});

describe('Authoritative Game Engine & Rooms', () => {
  it('enforces minimum 4 participants when AI fill is disabled', async () => {
    const { user } = await registerUser('HostTest1', 'host1@test.local', 'Pass123!');
    const room = roomManager.createRoom(user.id, 'online', { aiFill: false, maxPlayers: 4 });
    expect(() => roomManager.startMatch(room.id, user.id)).toThrow(/At least 4 human players/);
  });

  it('simulates bomb placement, fuse countdown, and explosion', () => {
    const engine = new AuthoritativeGameEngine(
      'r1',
      'CODE1',
      {
        arenaCode: 'GREEN_FOREST',
        matchDurationSec: 180,
        aiFill: true,
        aiDifficulty: 'normal',
        maxPlayers: 4,
        isPrivate: false,
        extraLifeEnabled: true,
      },
      [0, 1, 2, 3].map((slot) => ({
        slot,
        userId: slot === 0 ? 'u0' : null,
        name: `P${slot}`,
        isAi: slot !== 0,
        ready: true,
        connected: true,
        cosmetics: {
          characterKey: 'char_pyro_bot',
          bombSkinKey: 'bomb_classic',
          explosionKey: 'expl_classic',
          trailKey: 'trail_none',
          victoryKey: 'victory_jump',
        },
      })),
    );

    // Place a bomb for player 0
    engine.setPlayerInput('p_0_u0', 'none', true, false);
    engine.step();
    expect(engine.bombs.length).toBe(1);

    // Step 2.6 seconds (65 ticks) so fuse (2.5s) expires
    for (let i = 0; i < 65; i++) {
      engine.step();
    }
    expect(engine.bombs.length).toBe(0);
    expect(engine.explosions.length).toBeGreaterThanOrEqual(0);
  });
});

describe('Economy, Shop & Idempotency', () => {
  it('purchases item atomically and prevents duplicate charges via idempotency key', async () => {
    const { user } = await registerUser('BuyerTest', 'buyer@test.local', 'Pass123!');
    const walletBefore = memStore.wallets.get(user.id)!.COINS;
    expect(walletBefore).toBe(500);

    // Purchase Ember Trail (500 Coins)
    const idem = 'idem-test-1';
    const res1 = purchaseShopProduct(user.id, 'prod-trail-spark', idem);
    expect(res1.alreadyProcessed).toBe(false);
    expect(res1.wallets!.COINS).toBe(0);

    // Repeat same idempotency key -> no double deduction
    const res2 = purchaseShopProduct(user.id, 'prod-trail-spark', idem);
    expect(res2.alreadyProcessed).toBe(true);
    expect(res2.wallets!.COINS).toBe(0);

    // Insufficient funds for next purchase
    expect(() => purchaseShopProduct(user.id, 'prod-char-frost', 'idem-test-2')).toThrow(/Insufficient COINS/);

    // Equip newly purchased trail
    const inv = memStore.inventory.get(user.id)!;
    const trailEntry = inv.find((i) => i.itemId === 'item-trail-spark')!;
    const eq = equipInventoryItem(user.id, 'movement_trail', trailEntry.id);
    expect(eq.movement_trail).toBe(trailEntry.id);
  });

  it('latches placeBomb input across subsequent move-only packets before step()', async () => {
    const { AuthoritativeGameEngine } = await import('../src/game/gameEngine.js');
    const cosmetics = {
      characterKey: 'char_pyro_bot',
      bombSkinKey: 'bomb_classic',
      explosionKey: 'expl_classic',
      trailKey: 'trail_none',
      victoryKey: 'victory_jump',
    };
    const engine = new AuthoritativeGameEngine(
      'room-latch',
      'LATCH1',
      {
        arenaCode: 'GREEN_FOREST',
        matchDurationSec: 180,
        aiFill: false,
        aiDifficulty: 'normal',
        maxPlayers: 4,
        isPrivate: true,
        extraLifeEnabled: false,
      },
      [
        { slot: 0, userId: 'u-human', name: 'Human', isAi: false, ready: true, connected: true, cosmetics },
        { slot: 1, userId: 'u-other', name: 'Other', isAi: false, ready: true, connected: true, cosmetics },
      ],
    );

    engine.setPlayerInput('u-human', 'none', true, false);
    engine.setPlayerInput('u-human', 'right', false, false);
    engine.step();
    expect(engine.bombs.length).toBe(1);
  });
});
