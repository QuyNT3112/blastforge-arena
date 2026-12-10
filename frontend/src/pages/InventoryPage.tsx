import React, { useEffect, useState } from 'react';
import { Backpack, Check } from 'lucide-react';
import { apiFetch } from '../api/client';
import { ProceduralPreview3D } from '../three/ProceduralPreview3D';

interface InvItem {
  id: string;
  itemId: string;
  ownershipType: string;
  item: {
    id: string;
    itemName: string;
    description: string;
    itemType: string;
    rarity: string;
    proceduralAssetKey: string;
  } | null;
}

interface Props {
  token: string;
}

export const InventoryPage: React.FC<Props> = ({ token }) => {
  const [inventory, setInventory] = useState<InvItem[]>([]);
  const [equipment, setEquipment] = useState<Record<string, string>>({});
  const [filterType, setFilterType] = useState('all');

  const load = async () => {
    const data = await apiFetch<{ inventory: InvItem[]; equipment: Record<string, string> }>('/shop/inventory', {}, token);
    setInventory(data.inventory);
    setEquipment(data.equipment);
  };

  useEffect(() => {
    void load();
  }, []);

  const equip = async (slot: string, inventoryItemId: string) => {
    const res = await apiFetch<{ equipment: Record<string, string> }>(
      '/shop/equip',
      { method: 'POST', body: JSON.stringify({ slot, inventoryItemId }) },
      token,
    );
    setEquipment(res.equipment);
  };

  const filtered = inventory.filter((e) => filterType === 'all' || e.item?.itemType === filterType);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Backpack className="w-6 h-6 text-sky-400" /> Locker & Equipment
        </h1>
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-sm"
        >
          <option value="all">All Types</option>
          <option value="character">Characters</option>
          <option value="bomb_skin">Bomb Skins</option>
          <option value="explosion_effect">Explosions</option>
          <option value="movement_trail">Trails</option>
          <option value="victory_animation">Victory Animations</option>
          <option value="profile_frame">Profile Frames</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {filtered.map((entry) => {
          if (!entry.item) return null;
          const isEquipped = equipment[entry.item.itemType] === entry.id;
          return (
            <div
              key={entry.id}
              className={`bg-slate-900/80 border rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                isEquipped ? 'border-emerald-500/60' : 'border-slate-800'
              }`}
            >
              <div>
                <div className="bg-slate-950/70 rounded-xl overflow-hidden mb-3">
                  <ProceduralPreview3D
                    itemType={entry.item.itemType}
                    assetKey={entry.item.proceduralAssetKey}
                    height={135}
                  />
                </div>
                <div className="text-xs text-slate-400 uppercase">{entry.item.itemType.replace('_', ' ')}</div>
                <h3 className="font-bold">{entry.item.itemName}</h3>
              </div>

              <button
                disabled={isEquipped}
                onClick={() => equip(entry.item!.itemType, entry.id)}
                className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                  isEquipped
                    ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                {isEquipped ? (
                  <>
                    <Check className="w-4 h-4" /> Equipped
                  </>
                ) : (
                  'Equip'
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
