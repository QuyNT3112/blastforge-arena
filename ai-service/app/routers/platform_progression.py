"""FastAPI router for Progression, Missions, Daily Login, Battle Pass & Leaderboard (/api/progression/*)."""

from fastapi import APIRouter, Depends, HTTPException

from app.core.security import AuthUser, get_current_user
from app.core.store import _today_utc, platform_store, xp_required_for_level

router = APIRouter(prefix="/api/progression", tags=["Platform Progression"])


@router.get("/overview")
def get_overview(current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    prog = platform_store.progression.get(uid, {"userId": uid, "playerLevel": 1, "totalXp": 0})
    missions_by_id = {m["id"]: m for m in platform_store.missions}
    player_missions = [
        {**pm, "definition": missions_by_id.get(pm["missionId"])}
        for pm in platform_store.player_missions.get(uid, [])
    ]
    unlocked = platform_store.player_achievements.get(uid, {})
    stats = platform_store.stats.get(uid, {})
    achievements = [
        {
            **a,
            "progress": int(stats.get(a["statKey"], 0)),
            "unlockedAt": unlocked.get(a["id"]),
        }
        for a in platform_store.achievements
    ]
    daily = platform_store.daily_logins.get(uid)
    today = _today_utc()

    return {
        "progression": {
            **prog,
            "nextLevelXp": xp_required_for_level(prog["playerLevel"]),
        },
        "missions": player_missions,
        "achievements": achievements,
        "dailyLogin": {
            "streak": daily["streak"] if daily else 0,
            "claimedToday": bool(daily and daily.get("lastClaimDateUtc") == today),
            "todayUtc": today,
        },
        "battlePass": {
            "season": platform_store.battle_pass,
            "playerState": platform_store.player_battle_pass.get(uid),
        },
        "events": platform_store.events,
    }


@router.post("/missions/{mission_id}/claim")
def claim_mission(mission_id: str, current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    pm = next((m for m in platform_store.player_missions.get(uid, []) if m["missionId"] == mission_id), None)
    defn = next((m for m in platform_store.missions if m["id"] == mission_id), None)
    if not pm or not defn:
        raise HTTPException(status_code=400, detail="Mission not found")
    if pm["claimed"]:
        raise HTTPException(status_code=400, detail="Mission already claimed")
    if pm["progress"] < defn["targetCount"]:
        raise HTTPException(status_code=400, detail="Mission not yet completed")

    pm["claimed"] = True
    tx = platform_store.apply_wallet_tx(
        uid,
        "COINS",
        "mission_reward",
        defn["rewardCoins"],
        "mission",
        mission_id,
        f"mission_claim:{uid}:{mission_id}",
        f"Claimed mission {defn['title']}",
    )
    prog = platform_store.progression[uid]
    prog["totalXp"] += defn["rewardXp"]
    return {"mission": pm, "wallets": tx["wallets"], "progression": prog}


@router.post("/daily-login/claim")
def claim_daily_login(current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    today = _today_utc()
    daily = platform_store.daily_logins.get(uid)
    if daily and daily.get("lastClaimDateUtc") == today:
        raise HTTPException(status_code=400, detail="Daily login reward already claimed today")

    streak = (daily["streak"] + 1) if daily else 1
    platform_store.daily_logins[uid] = {"streak": streak, "lastClaimDateUtc": today}
    reward_coins = 100 + min(6, streak - 1) * 25
    tx = platform_store.apply_wallet_tx(
        uid,
        "COINS",
        "daily_login",
        reward_coins,
        "daily_login",
        today,
        f"daily_login:{uid}:{today}",
        f"Day {streak} login bonus",
    )
    return {"streak": streak, "rewardCoins": reward_coins, "wallets": tx["wallets"]}


@router.post("/battle-pass/unlock-premium")
def unlock_premium_bp(current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    bp = platform_store.player_battle_pass.get(uid)
    if not bp:
        raise HTTPException(status_code=400, detail="Battle Pass not found")
    if bp["isPremium"]:
        raise HTTPException(status_code=400, detail="Premium Battle Pass already unlocked")

    try:
        tx = platform_store.apply_wallet_tx(
            uid,
            "GEMS",
            "purchase",
            -platform_store.battle_pass["premiumPriceGems"],
            "battle_pass_upgrade",
            platform_store.battle_pass["seasonCode"],
            f"bp_unlock:{uid}:{platform_store.battle_pass['seasonCode']}",
            f"Unlocked {platform_store.battle_pass['seasonName']} Premium Pass",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    bp["isPremium"] = True
    return {"playerState": bp, "wallets": tx["wallets"]}


@router.get("/leaderboard")
def get_leaderboard() -> dict:
    entries = []
    for uid, user in platform_store.users.items():
        prog = platform_store.progression.get(uid, {"playerLevel": 1, "totalXp": 0})
        st = platform_store.stats.get(uid, {"matchesWon": 0, "eliminations": 0})
        entries.append(
            {
                "userId": uid,
                "username": user["username"],
                "level": prog["playerLevel"],
                "totalXp": prog["totalXp"],
                "matchesWon": st.get("matchesWon", 0),
                "eliminations": st.get("eliminations", 0),
            }
        )
    entries.sort(key=lambda e: (e["matchesWon"], e["totalXp"]), reverse=True)
    return {"leaderboard": entries[:50]}
