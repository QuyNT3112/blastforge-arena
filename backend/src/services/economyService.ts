import { v4 as uuidv4 } from 'uuid';
import { memStore, WalletTransactionRecord } from '../db/database.js';
import { EquippedCosmetics } from '../game/types.js';

export function applyWalletTransaction(params: {
  userId: string;
  currencyCode: 'COINS' | 'GEMS';
  transactionType: WalletTransactionRecord['transactionType'];
  amount: number; // positive for credit, negative for debit
  sourceType: string;
  sourceId: string;
  idempotencyKey: string;
  description: string;
}): { balance: number; transaction: WalletTransactionRecord } {
  if (memStore.idempotencyKeys.has(params.idempotencyKey)) {
    const existingTx = memStore.walletTransactions.find((t) => t.idempotencyKey === params.idempotencyKey);
    const wallet = memStore.wallets.get(params.userId) ?? { COINS: 0, GEMS: 0 };
    if (existingTx) {
      return { balance: wallet[params.currencyCode], transaction: existingTx };
    }
  }

  const wallet = memStore.wallets.get(params.userId);
  if (!wallet) {
    throw new Error('Wallet not found');
  }

  const balanceBefore = wallet[params.currencyCode];
  const balanceAfter = balanceBefore + params.amount;
  if (balanceAfter < 0) {
    throw new Error(`Insufficient ${params.currencyCode}`);
  }

  wallet[params.currencyCode] = balanceAfter;
  memStore.idempotencyKeys.add(params.idempotencyKey);

  const tx: WalletTransactionRecord = {
    id: uuidv4(),
    walletId: `${params.userId}:${params.currencyCode}`,
    userId: params.userId,
    currencyCode: params.currencyCode,
    transactionType: params.transactionType,
    amount: params.amount,
    balanceBefore,
    balanceAfter,
    sourceType: params.sourceType,
    sourceId: params.sourceId,
    idempotencyKey: params.idempotencyKey,
    description: params.description,
    createdAt: new Date().toISOString(),
  };
  memStore.walletTransactions.unshift(tx);
  return { balance: balanceAfter, transaction: tx };
}

export function grantItemToUser(
  userId: string,
  itemId: string,
  ownershipType: 'permanent' | 'timed' | 'event' | 'reward' | 'bundle' | 'starter',
  sourceType: string,
  sourceId: string,
): { granted: boolean; inventoryItemId: string } {
  const inv = memStore.inventory.get(userId) ?? [];
  const existing = inv.find((i) => i.itemId === itemId && (!i.expiresAt || new Date(i.expiresAt).getTime() > Date.now()));
  if (existing) {
    return { granted: false, inventoryItemId: existing.id };
  }
  const newInv = {
    id: uuidv4(),
    userId,
    itemId,
    quantity: 1,
    ownershipType,
    acquiredAt: new Date().toISOString(),
    expiresAt: null,
    sourceType,
    sourceId,
  };
  inv.push(newInv);
  memStore.inventory.set(userId, inv);
  return { granted: true, inventoryItemId: newInv.id };
}

export function purchaseShopProduct(userId: string, productId: string, idempotencyKey: string) {
  if (memStore.idempotencyKeys.has(`purchase:${idempotencyKey}`)) {
    const wallets = memStore.wallets.get(userId);
    const inventory = memStore.inventory.get(userId) ?? [];
    return { alreadyProcessed: true, wallets, inventory };
  }

  const product = memStore.products.find((p) => p.id === productId);
  if (!product || !product.isActive) {
    throw new Error('Product is not available');
  }

  const now = Date.now();
  if (product.availableFrom && new Date(product.availableFrom).getTime() > now) {
    throw new Error('Product is not yet available');
  }
  if (product.availableUntil && new Date(product.availableUntil).getTime() < now) {
    throw new Error('Offer has expired');
  }

  const inv = memStore.inventory.get(userId) ?? [];
  const itemsToGrant: Array<{ itemId: string; quantity: number }> =
    product.productType === 'bundle' && product.bundleItems
      ? product.bundleItems
      : product.itemId
        ? [{ itemId: product.itemId, quantity: 1 }]
        : [];

  if (itemsToGrant.length === 0) {
    throw new Error('Product has no grantable items');
  }

  // Check if all items are already owned
  const unowned = itemsToGrant.filter((gi) => !inv.some((own) => own.itemId === gi.itemId));
  if (unowned.length === 0) {
    throw new Error('You already own all items in this product');
  }

  const purchaseId = uuidv4();
  applyWalletTransaction({
    userId,
    currencyCode: product.currencyCode,
    transactionType: 'purchase',
    amount: -product.priceAmount,
    sourceType: 'shop_purchase',
    sourceId: purchaseId,
    idempotencyKey: `wallet:${idempotencyKey}`,
    description: `Purchased ${product.productName}`,
  });

  for (const gi of unowned) {
    grantItemToUser(
      userId,
      gi.itemId,
      product.productType === 'bundle' ? 'bundle' : 'permanent',
      'shop_purchase',
      purchaseId,
    );
  }
  memStore.idempotencyKeys.add(`purchase:${idempotencyKey}`);

  return {
    alreadyProcessed: false,
    purchaseId,
    wallets: memStore.wallets.get(userId),
    inventory: memStore.inventory.get(userId) ?? [],
  };
}

export function equipInventoryItem(userId: string, slot: string, inventoryItemId: string) {
  const validSlots = [
    'character',
    'character_skin',
    'bomb_skin',
    'explosion_effect',
    'movement_trail',
    'victory_animation',
    'emote',
    'profile_frame',
  ];
  if (!validSlots.includes(slot)) {
    throw new Error('Invalid equipment slot');
  }
  const inv = memStore.inventory.get(userId) ?? [];
  const invItem = inv.find((i) => i.id === inventoryItemId);
  if (!invItem) {
    throw new Error('Item not owned');
  }
  if (invItem.expiresAt && new Date(invItem.expiresAt).getTime() < Date.now()) {
    throw new Error('Item has expired');
  }
  const catalogItem = memStore.items.find((it) => it.id === invItem.itemId);
  if (!catalogItem || catalogItem.itemType !== slot) {
    throw new Error('Item type does not match equipment slot');
  }

  const eq = memStore.equipment.get(userId) ?? {};
  eq[slot] = inventoryItemId;
  memStore.equipment.set(userId, eq);
  return eq;
}

export function resolveEquippedCosmetics(userId: string | null, fallbackCharKey = 'char_pyro_bot'): EquippedCosmetics {
  const defaults: EquippedCosmetics = {
    characterKey: fallbackCharKey,
    bombSkinKey: 'bomb_classic',
    explosionKey: 'expl_classic',
    trailKey: 'trail_none',
    victoryKey: 'victory_jump',
  };
  if (!userId) return defaults;

  const eq = memStore.equipment.get(userId) ?? {};
  const inv = memStore.inventory.get(userId) ?? [];
  const findKey = (slot: string): string | undefined => {
    const invId = eq[slot];
    if (!invId) return undefined;
    const invItem = inv.find((i) => i.id === invId);
    if (!invItem) return undefined;
    return memStore.items.find((it) => it.id === invItem.itemId)?.proceduralAssetKey;
  };

  return {
    characterKey: findKey('character') ?? fallbackCharKey,
    skinKey: findKey('character_skin'),
    bombSkinKey: findKey('bomb_skin') ?? 'bomb_classic',
    explosionKey: findKey('explosion_effect') ?? 'expl_classic',
    trailKey: findKey('movement_trail') ?? 'trail_none',
    victoryKey: findKey('victory_animation') ?? 'victory_jump',
  };
}
