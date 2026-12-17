"""
In-memory Core Platform Store (Seeded).

Provides deterministic initial catalog, users (player1, player2, admin1),
wallets, progression, missions, achievements, battle pass, social state,
and system configuration matching the BlastForge Arena platform contract.
"""

from datetime import datetime, timezone
import hashlib
import uuid
from typing import Any, Dict, List, Optional

from app.core.security import hash_password


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _today_utc() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def xp_required_for_level(level: int) -> int:
    return 100 + (level - 1) * 75


class PlatformStore:
    def __init__(self) -> None:
        self.users: Dict[str, Dict[str, Any]] = {}
        self.profiles: Dict[str, Dict[str, Any]] = {}
        self.wallets: Dict[str, Dict[str, int]] = {}
        self.wallet_txs: List[Dict[str, Any]] = []
        self.idempotency_keys: set[str] = set()
        self.progression: Dict[str, Dict[str, Any]] = {}
        self.stats: Dict[str, Dict[str, Any]] = {}
        self.equipment: Dict[str, Dict[str, str]] = {}
        self.inventory: Dict[str, List[Dict[str, Any]]] = {}
        self.refresh_tokens: Dict[str, Dict[str, Any]] = {}
        self.friendships: List[Dict[str, Any]] = []
        self.reports: List[Dict[str, Any]] = []
        self.admin_audit_logs: List[Dict[str, Any]] = []
        self.matches: List[Dict[str, Any]] = []
        self.daily_logins: Dict[str, Dict[str, Any]] = {}
        self.player_missions: Dict[str, List[Dict[str, Any]]] = {}
        self.player_achievements: Dict[str, Dict[str, str]] = {}
        self.player_battle_pass: Dict[str, Dict[str, Any]] = {}

        self.items: List[Dict[str, Any]] = [
            {
                "id": "item-char-pyro",
                "itemCode": "CHAR_PYRO_BOT",
                "itemName": "Pyro-Bot",
                "description": "Cheerful round demolition droid with a glowing antenna.",
                "itemType": "character",
                "rarity": "common",
                "itemClass": "standard",
                "proceduralAssetKey": "char_pyro_bot",
                "metadata": {"primaryColor": "#ef4444", "secondaryColor": "#f59e0b"},
            },
            {
                "id": "item-char-moss",
                "itemCode": "CHAR_MOSS_HOP",
                "itemName": "Moss-Hop",
                "description": "Bouncy forest sprout spirit wearing a leaf crown.",
                "itemType": "character",
                "rarity": "common",
                "itemClass": "standard",
                "proceduralAssetKey": "char_moss_hop",
                "metadata": {"primaryColor": "#22c55e", "secondaryColor": "#84cc16"},
            },
            {
                "id": "item-char-frost",
                "itemCode": "CHAR_FROST_CUB",
                "itemName": "Frost-Cub",
                "description": "Cool arctic bear cub in a cozy parka hood.",
                "itemType": "character",
                "rarity": "uncommon",
                "itemClass": "standard",
                "proceduralAssetKey": "char_frost_cub",
                "metadata": {"primaryColor": "#38bdf8", "secondaryColor": "#e0f2fe"},
            },
            {
                "id": "item-bomb-classic",
                "itemCode": "BOMB_CLASSIC",
                "itemName": "Classic Fuse Bomb",
                "description": "Standard glossy iron demolition bomb.",
                "itemType": "bomb_skin",
                "rarity": "common",
                "itemClass": "standard",
                "proceduralAssetKey": "bomb_classic",
                "metadata": {},
            },
            {
                "id": "item-bomb-crystal",
                "itemCode": "BOMB_CRYSTAL",
                "itemName": "Cryo Crystal Bomb",
                "description": "Faceted cyan crystal bomb with violet sparks.",
                "itemType": "bomb_skin",
                "rarity": "epic",
                "itemClass": "premium",
                "proceduralAssetKey": "bomb_crystal",
                "metadata": {},
            },
            {
                "id": "item-expl-classic",
                "itemCode": "EXPL_CLASSIC",
                "itemName": "Solar Blast",
                "description": "Classic fiery orange-gold explosion.",
                "itemType": "explosion_effect",
                "rarity": "common",
                "itemClass": "standard",
                "proceduralAssetKey": "expl_classic",
                "metadata": {},
            },
            {
                "id": "item-expl-plasma",
                "itemCode": "EXPL_PLASMA",
                "itemName": "Plasma Nova",
                "description": "Violet-cyan plasma shockwave.",
                "itemType": "explosion_effect",
                "rarity": "legendary",
                "itemClass": "premium",
                "proceduralAssetKey": "expl_plasma",
                "metadata": {},
            },
        ]

        self.products: List[Dict[str, Any]] = [
            {
                "id": "prod-char-frost",
                "productCode": "PROD_CHAR_FROST",
                "productName": "Frost-Cub",
                "productDescription": "Unlock Frost-Cub playable character.",
                "productType": "single_item",
                "itemId": "item-char-frost",
                "categoryCodes": ["characters"],
                "currencyCode": "COINS",
                "priceAmount": 450,
                "originalPriceAmount": None,
                "isActive": True,
                "isFeatured": True,
                "isNew": True,
                "isLimited": False,
            },
            {
                "id": "prod-bomb-crystal",
                "productCode": "PROD_BOMB_CRYSTAL",
                "productName": "Cryo Crystal Bomb",
                "productDescription": "Epic faceted crystal bomb skin.",
                "productType": "single_item",
                "itemId": "item-bomb-crystal",
                "categoryCodes": ["bombs"],
                "currencyCode": "COINS",
                "priceAmount": 600,
                "originalPriceAmount": 750,
                "isActive": True,
                "isFeatured": True,
                "isNew": False,
                "isLimited": False,
            },
            {
                "id": "prod-expl-plasma",
                "productCode": "PROD_EXPL_PLASMA",
                "productName": "Plasma Nova",
                "productDescription": "Legendary plasma explosion effect.",
                "productType": "single_item",
                "itemId": "item-expl-plasma",
                "categoryCodes": ["effects"],
                "currencyCode": "GEMS",
                "priceAmount": 120,
                "originalPriceAmount": None,
                "isActive": True,
                "isFeatured": True,
                "isNew": True,
                "isLimited": False,
            },
        ]

        self.missions: List[Dict[str, Any]] = [
            {
                "id": "mission-1",
                "code": "DESTROY_CRATES_10",
                "title": "Crate Breaker",
                "description": "Destroy 10 crates in arena matches.",
                "targetCount": 10,
                "rewardCoins": 150,
                "rewardXp": 80,
            },
            {
                "id": "mission-2",
                "code": "PLAY_MATCHES_3",
                "title": "Arena Regular",
                "description": "Complete 3 matches in any mode.",
                "targetCount": 3,
                "rewardCoins": 200,
                "rewardXp": 120,
            },
        ]

        self.achievements: List[Dict[str, Any]] = [
            {
                "id": "ach-1",
                "code": "FIRST_WIN",
                "title": "First Victory",
                "description": "Win your first arena match.",
                "statKey": "matchesWon",
                "targetValue": 1,
            },
            {
                "id": "ach-2",
                "code": "BOMBER_10",
                "title": "Demolition Expert",
                "description": "Score 10 eliminations.",
                "statKey": "eliminations",
                "targetValue": 10,
            },
        ]

        self.battle_pass: Dict[str, Any] = {
            "seasonCode": "S1_BLASTFORGE",
            "seasonName": "Season 1: Ignition",
            "premiumPriceGems": 250,
            "tiers": [
                {"tier": 1, "xpRequired": 100, "freeCoins": 100, "premiumGems": 20},
                {"tier": 2, "xpRequired": 250, "freeCoins": 150, "premiumGems": 30},
                {"tier": 3, "xpRequired": 450, "freeCoins": 250, "premiumGems": 50},
            ],
        }

        self.events: List[Dict[str, Any]] = [
            {
                "id": "evt-1",
                "code": "LAUNCH_FEST",
                "title": "BlastForge Launch Festival",
                "description": "Double daily login bonus coins during launch week!",
                "isActive": True,
            }
        ]

        self.system_config: Dict[str, Any] = {
            "powerupDropChance": 0.35,
            "matchmakingEnabled": True,
            "maintenanceMode": False,
        }

        self._seed_default_users()

    def init_user_records(self, user_id: str, username: str) -> None:
        self.profiles[user_id] = {
            "userId": user_id,
            "displayName": username,
            "bio": "Ready to blast!",
            "profileVisibility": "public",
        }
        self.wallets[user_id] = {"COINS": 1200, "GEMS": 300}
        self.progression[user_id] = {"userId": user_id, "playerLevel": 1, "totalXp": 0}
        self.stats[user_id] = {
            "matchesPlayed": 0,
            "matchesWon": 0,
            "eliminations": 0,
            "blocksDestroyed": 0,
            "powerupsCollected": 0,
        }
        self.equipment[user_id] = {
            "characterKey": "char_pyro_bot",
            "bombSkinKey": "bomb_classic",
            "explosionKey": "expl_classic",
            "trailKey": "trail_none",
            "victoryKey": "victory_jump",
        }
        self.inventory[user_id] = [
            {"id": str(uuid.uuid4()), "itemId": "item-char-pyro", "acquiredAt": _now_iso()},
            {"id": str(uuid.uuid4()), "itemId": "item-bomb-classic", "acquiredAt": _now_iso()},
            {"id": str(uuid.uuid4()), "itemId": "item-expl-classic", "acquiredAt": _now_iso()},
        ]
        self.player_missions[user_id] = [
            {"missionId": m["id"], "progress": 0, "claimed": False} for m in self.missions
        ]
        self.player_achievements[user_id] = {}
        self.player_battle_pass[user_id] = {
            "isPremium": False,
            "xp": 0,
            "claimedFreeTiers": [],
            "claimedPremiumTiers": [],
        }

    def _seed_default_users(self) -> None:
        defaults = [
            ("user-player1", "player1", "player1@blastforge.local", "Player123!", "player"),
            ("user-player2", "player2", "player2@blastforge.local", "Player123!", "player"),
            ("user-admin1", "admin1", "admin@blastforge.local", "Admin123!", "superadmin"),
        ]
        for uid, uname, email, pwd, role in defaults:
            self.users[uid] = {
                "id": uid,
                "username": uname,
                "normalizedEmail": email.lower(),
                "passwordHash": hash_password(pwd),
                "role": role,
                "accountStatus": "active",
                "createdAt": _now_iso(),
            }
            self.init_user_records(uid, uname)

    def find_user_by_identifier(self, identifier: str) -> Optional[Dict[str, Any]]:
        ident = identifier.strip().lower()
        for u in self.users.values():
            if u["username"].lower() == ident or u["normalizedEmail"] == ident:
                return u
        return None

    def apply_wallet_tx(
        self,
        user_id: str,
        currency_code: str,
        tx_type: str,
        amount: int,
        source_type: str,
        source_id: Optional[str],
        idempotency_key: str,
        description: str,
    ) -> Dict[str, Any]:
        if idempotency_key in self.idempotency_keys:
            return {"wallets": self.wallets.get(user_id, {"COINS": 0, "GEMS": 0}), "duplicate": True}

        wallet = self.wallets.setdefault(user_id, {"COINS": 0, "GEMS": 0})
        new_balance = wallet.get(currency_code, 0) + amount
        if new_balance < 0:
            raise ValueError(f"Insufficient {currency_code}")

        wallet[currency_code] = new_balance
        self.idempotency_keys.add(idempotency_key)
        self.wallet_txs.append(
            {
                "id": str(uuid.uuid4()),
                "userId": user_id,
                "currencyCode": currency_code,
                "transactionType": tx_type,
                "amount": amount,
                "balanceAfter": new_balance,
                "sourceType": source_type,
                "sourceId": source_id,
                "description": description,
                "createdAt": _now_iso(),
            }
        )
        return {"wallets": wallet, "duplicate": False}

    def hash_refresh_token(self, token: str) -> str:
        return hashlib.sha256(token.encode("utf-8")).hexdigest()


platform_store = PlatformStore()
