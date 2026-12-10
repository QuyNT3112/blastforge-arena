import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { memStore } from '../db/database.js';
import { AuthenticatedRequest, requireAuth } from '../middleware/auth.js';
import { equipInventoryItem, purchaseShopProduct } from '../services/economyService.js';

export const shopRouter = Router();

shopRouter.get('/catalog', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.userId;
  const inv = memStore.inventory.get(userId) ?? [];
  const ownedIds = new Set(inv.map((i) => i.itemId));

  const search = typeof req.query.search === 'string' ? req.query.search.toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const rarity = typeof req.query.rarity === 'string' ? req.query.rarity : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'featured';

  let list = memStore.products
    .filter((p) => p.isActive)
    .map((p) => {
      const item = p.itemId ? memStore.items.find((it) => it.id === p.itemId) : null;
      const owned =
        p.productType === 'bundle' && p.bundleItems
          ? p.bundleItems.every((bi) => ownedIds.has(bi.itemId))
          : p.itemId
            ? ownedIds.has(p.itemId)
            : false;
      return { ...p, item, owned };
    });

  if (search) {
    list = list.filter(
      (p) =>
        p.productName.toLowerCase().includes(search) ||
        p.productDescription.toLowerCase().includes(search),
    );
  }
  if (category && category !== 'all') {
    list = list.filter((p) => p.categoryCodes.includes(category));
  }
  if (rarity && rarity !== 'all') {
    list = list.filter((p) => p.item?.rarity === rarity);
  }
  if (sort === 'price_asc') {
    list.sort((a, b) => a.priceAmount - b.priceAmount);
  } else if (sort === 'price_desc') {
    list.sort((a, b) => b.priceAmount - a.priceAmount);
  } else {
    list.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
  }

  res.json({
    products: list,
    items: memStore.items,
    wallets: memStore.wallets.get(userId),
  });
});

shopRouter.post('/purchase', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        productId: z.string().min(1),
        idempotencyKey: z.string().min(4).optional(),
      })
      .parse(req.body);

    const result = purchaseShopProduct(
      req.auth!.userId,
      body.productId,
      body.idempotencyKey ?? uuidv4(),
    );
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Purchase failed' });
  }
});

shopRouter.get('/inventory', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.auth!.userId;
  const inv = (memStore.inventory.get(userId) ?? []).map((entry) => ({
    ...entry,
    item: memStore.items.find((it) => it.id === entry.itemId) ?? null,
  }));
  const equipment = memStore.equipment.get(userId) ?? {};
  res.json({ inventory: inv, equipment, wallets: memStore.wallets.get(userId) });
});

shopRouter.post('/equip', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const body = z
      .object({
        slot: z.string().min(1),
        inventoryItemId: z.string().min(1),
      })
      .parse(req.body);
    const equipment = equipInventoryItem(req.auth!.userId, body.slot, body.inventoryItemId);
    res.json({ equipment });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Equip failed' });
  }
});

shopRouter.get('/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
  const txs = memStore.walletTransactions.filter((t) => t.userId === req.auth!.userId).slice(0, 50);
  res.json({ transactions: txs });
});
