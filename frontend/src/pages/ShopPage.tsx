import React, { useEffect, useState } from 'react';
import { Search, ShoppingBag, Sparkles } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ProceduralPreview3D } from '../three/ProceduralPreview3D';

interface ShopProduct {
  id: string;
  productName: string;
  productDescription: string;
  productType: string;
  currencyCode: 'COINS' | 'GEMS';
  priceAmount: number;
  originalPriceAmount: number | null;
  isFeatured: boolean;
  isNew: boolean;
  isLimited: boolean;
  owned: boolean;
  item?: { itemType: string; rarity: string; proceduralAssetKey: string } | null;
}

interface Props {
  token: string;
  onBalanceUpdate: () => void;
}

const RARITY_BADGE: Record<string, string> = {
  common: 'bg-slate-700 text-slate-200',
  uncommon: 'bg-emerald-500/20 text-emerald-300',
  rare: 'bg-sky-500/20 text-sky-300',
  epic: 'bg-purple-500/20 text-purple-300',
  legendary: 'bg-amber-500/20 text-amber-300',
  mythic: 'bg-rose-500/20 text-rose-300',
};

export const ShopPage: React.FC<Props> = ({ token, onBalanceUpdate }) => {
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [rarity, setRarity] = useState('all');
  const [sort, setSort] = useState('featured');
  const [selected, setSelected] = useState<ShopProduct | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadCatalog = async () => {
    const params = new URLSearchParams({ search, category, rarity, sort });
    const data = await apiFetch<{ products: ShopProduct[] }>(`/shop/catalog?${params.toString()}`, {}, token);
    setProducts(data.products);
  };

  useEffect(() => {
    void loadCatalog();
  }, [search, category, rarity, sort]);

  const handlePurchase = async (prod: ShopProduct) => {
    try {
      setFeedback(null);
      await apiFetch(
        '/shop/purchase',
        {
          method: 'POST',
          body: JSON.stringify({ productId: prod.id, idempotencyKey: crypto.randomUUID() }),
        },
        token,
      );
      setFeedback(`Successfully purchased ${prod.productName}!`);
      setSelected(null);
      onBalanceUpdate();
      await loadCatalog();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Purchase failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-amber-400" /> Item Shop
          </h1>
          <p className="text-sm text-slate-400">Cosmetics only — zero pay-to-win advantages.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search cosmetics..."
              className="pl-9 pr-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-sm"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-sm"
          >
            <option value="all">All Categories</option>
            <option value="featured">Featured</option>
            <option value="characters">Characters</option>
            <option value="bomb_skins">Bomb Skins</option>
            <option value="explosion_effects">Explosions</option>
            <option value="movement_trails">Trails</option>
            <option value="victory_animations">Victory</option>
            <option value="profile_frames">Frames</option>
            <option value="bundles">Bundles</option>
            <option value="premium">Premium / Pro</option>
          </select>
          <select
            value={rarity}
            onChange={(e) => setRarity(e.target.value)}
            className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-sm"
          >
            <option value="all">All Rarities</option>
            <option value="common">Common</option>
            <option value="uncommon">Uncommon</option>
            <option value="rare">Rare</option>
            <option value="epic">Epic</option>
            <option value="legendary">Legendary</option>
            <option value="mythic">Mythic</option>
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-sm"
          >
            <option value="featured">Featured First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-sm">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {products.map((p) => (
          <div
            key={p.id}
            className="bg-slate-900/80 border border-slate-800 hover:border-amber-500/40 rounded-2xl p-4 flex flex-col justify-between gap-3 transition"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className={`px-2 py-0.5 rounded text-xs font-semibold uppercase ${RARITY_BADGE[p.item?.rarity ?? 'epic']}`}>
                  {p.item?.rarity ?? 'Bundle'}
                </span>
                <div className="flex gap-1">
                  {p.isNew && <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-xs">NEW</span>}
                  {p.isLimited && <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 text-xs">LIMITED</span>}
                </div>
              </div>

              <div className="bg-slate-950/70 rounded-xl overflow-hidden mb-3">
                <ProceduralPreview3D
                  itemType={p.item?.itemType ?? 'character'}
                  assetKey={p.item?.proceduralAssetKey ?? 'char_void_knight'}
                  height={145}
                />
              </div>

              <h3 className="font-bold text-base">{p.productName}</h3>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{p.productDescription}</p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-800">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <span className={p.currencyCode === 'GEMS' ? 'text-purple-400' : 'text-amber-400'}>
                  {p.priceAmount} {p.currencyCode}
                </span>
                {p.originalPriceAmount && (
                  <span className="text-xs text-slate-500 line-through">{p.originalPriceAmount}</span>
                )}
              </div>
              {p.owned ? (
                <span className="px-3 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-semibold">
                  Owned
                </span>
              ) : (
                <button
                  onClick={() => setSelected(p)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
                >
                  Buy
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 max-w-sm w-full space-y-4">
            <div className="flex items-center gap-2 text-amber-400 font-bold">
              <Sparkles className="w-5 h-5" /> Confirm Purchase
            </div>
            <p className="text-sm text-slate-300">
              Purchase <strong>{selected.productName}</strong> for{' '}
              <strong>{selected.priceAmount} {selected.currencyCode}</strong>?
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setSelected(null)} className="px-4 py-2 rounded-lg bg-slate-800 text-sm">
                Cancel
              </button>
              <button
                onClick={() => handlePurchase(selected)}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
