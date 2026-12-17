"""FastAPI router for Shop, Inventory, and Equipment endpoints (/api/shop/*)."""

import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.core.security import AuthUser, get_current_user
from app.core.store import _now_iso, platform_store

router = APIRouter(prefix="/api/shop", tags=["Platform Shop & Inventory"])


class PurchaseRequest(BaseModel):
    productId: str = Field(..., min_length=1)
    idempotencyKey: Optional[str] = Field(default=None, min_length=4)


class EquipRequest(BaseModel):
    itemId: str = Field(..., min_length=1)


@router.get("/catalog")
def get_catalog(
    search: str = Query(default=""),
    category: str = Query(default=""),
    rarity: str = Query(default=""),
    sort: str = Query(default="featured"),
    current_user: AuthUser = Depends(get_current_user),
) -> dict:
    uid = current_user.user_id
    inv = platform_store.inventory.get(uid, [])
    owned_ids = {entry["itemId"] for entry in inv}
    items_by_id = {it["id"]: it for it in platform_store.items}

    products: List[Dict[str, Any]] = []
    for p in platform_store.products:
        if not p["isActive"]:
            continue
        item = items_by_id.get(str(p["itemId"])) if p.get("itemId") else None
        owned = bool(p.get("itemId") and p["itemId"] in owned_ids)
        entry: Dict[str, Any] = {**p, "item": item, "owned": owned}
        products.append(entry)

    q = search.strip().lower()
    if q:
        products = [
            p for p in products
            if q in str(p["productName"]).lower() or q in str(p["productDescription"]).lower()
        ]
    if category and category != "all":
        products = [p for p in products if category in list(p["categoryCodes"])]
    if rarity and rarity != "all":
        products = [
            p for p in products
            if isinstance(p.get("item"), dict) and p["item"].get("rarity") == rarity
        ]

    if sort == "price_asc":
        products.sort(key=lambda p: int(p["priceAmount"]))
    elif sort == "price_desc":
        products.sort(key=lambda p: int(p["priceAmount"]), reverse=True)
    else:
        products.sort(key=lambda p: bool(p["isFeatured"]), reverse=True)

    return {
        "products": products,
        "items": platform_store.items,
        "wallets": platform_store.wallets.get(uid),
    }


@router.post("/purchase")
def purchase_product(
    body: PurchaseRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> dict:
    uid = current_user.user_id
    prod = next((p for p in platform_store.products if p["id"] == body.productId and p["isActive"]), None)
    if not prod:
        raise HTTPException(status_code=400, detail="Product not found")

    inv = platform_store.inventory.setdefault(uid, [])
    if prod.get("itemId") and any(entry["itemId"] == prod["itemId"] for entry in inv):
        raise HTTPException(status_code=400, detail="Item already owned")

    idem = body.idempotencyKey or str(uuid.uuid4())
    try:
        tx_res = platform_store.apply_wallet_tx(
            user_id=uid,
            currency_code=prod["currencyCode"],
            tx_type="purchase",
            amount=-prod["priceAmount"],
            source_type="shop_purchase",
            source_id=prod["id"],
            idempotency_key=idem,
            description=f"Purchased {prod['productName']}",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    if prod.get("itemId") and not tx_res["duplicate"]:
        inv.append({"id": str(uuid.uuid4()), "itemId": prod["itemId"], "acquiredAt": _now_iso()})

    return {"wallets": tx_res["wallets"], "inventory": inv}


@router.get("/inventory")
def get_inventory(current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    items_by_id = {it["id"]: it for it in platform_store.items}
    inv = [
        {**entry, "item": items_by_id.get(entry["itemId"])}
        for entry in platform_store.inventory.get(uid, [])
    ]
    return {
        "inventory": inv,
        "equipment": platform_store.equipment.get(uid, {}),
        "wallets": platform_store.wallets.get(uid),
    }


@router.post("/equip")
def equip_item(
    body: EquipRequest,
    current_user: AuthUser = Depends(get_current_user),
) -> dict:
    uid = current_user.user_id
    inv = platform_store.inventory.get(uid, [])
    if not any(entry["itemId"] == body.itemId for entry in inv):
        raise HTTPException(status_code=400, detail="Item not owned")

    item = next((it for it in platform_store.items if it["id"] == body.itemId), None)
    if not item:
        raise HTTPException(status_code=400, detail="Item definition not found")

    slot_map = {
        "character": "characterKey",
        "bomb_skin": "bombSkinKey",
        "explosion_effect": "explosionKey",
        "movement_trail": "trailKey",
        "victory_animation": "victoryKey",
    }
    slot_key = slot_map.get(item["itemType"])
    if not slot_key:
        raise HTTPException(status_code=400, detail="Item type cannot be equipped")

    equipment = platform_store.equipment.setdefault(uid, {})
    equipment[slot_key] = item["proceduralAssetKey"]
    return {"equipment": equipment}
