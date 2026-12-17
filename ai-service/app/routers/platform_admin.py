"""FastAPI router for Admin Dashboard & Direct Intelligence Controls (/api/admin/*)."""

import uuid
from typing import Any, Dict, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.security import AuthUser, require_roles
from app.core.store import _now_iso, platform_store
from app.schemas.matchmaking import (
    LoadoutRecommendationResponse,
    MatchmakingBalanceRequest,
    MatchmakingBalanceResponse,
    PlayerPlaystyleStats,
)
from app.schemas.simulation import SimulationConfig, SimulationResult
from app.services.matchmaking_service import balance_lobbies, recommend_loadout
from app.services.simulation_service import run_simulation_batch

router = APIRouter(
    prefix="/api/admin",
    tags=["Platform Admin"],
    dependencies=[Depends(require_roles("moderator", "liveops", "admin", "superadmin"))],
)


class UserStatusUpdate(BaseModel):
    status: Literal["active", "suspended", "banned"]


class CompensateRequest(BaseModel):
    currencyCode: Literal["COINS", "GEMS"]
    amount: int = Field(..., ge=1, le=100000)
    reason: str = Field(..., min_length=3)


def _log_admin(actor_id: str, action: str, resource: str, target_id: str | None, before: Any, after: Any) -> None:
    platform_store.admin_audit_logs.insert(
        0,
        {
            "id": str(uuid.uuid4()),
            "actorUserId": actor_id,
            "actionType": action,
            "targetResource": resource,
            "targetId": target_id,
            "beforeState": before,
            "afterState": after,
            "createdAt": _now_iso(),
        },
    )


@router.get("/overview")
def admin_overview() -> dict:
    return {
        "totalUsers": len(platform_store.users),
        "totalMatches": len(platform_store.matches),
        "openReports": sum(1 for r in platform_store.reports if r["status"] == "open"),
        "systemConfig": platform_store.system_config,
        "recentAuditLogs": platform_store.admin_audit_logs[:30],
    }


@router.get("/users")
def admin_users() -> dict:
    users = [
        {
            "id": u["id"],
            "username": u["username"],
            "email": u["normalizedEmail"],
            "role": u["role"],
            "accountStatus": u["accountStatus"],
            "wallets": platform_store.wallets.get(u["id"]),
            "level": platform_store.progression.get(u["id"], {}).get("playerLevel", 1),
        }
        for u in platform_store.users.values()
    ]
    return {"users": users}


@router.post("/users/{user_id}/status")
def update_user_status(
    user_id: str,
    body: UserStatusUpdate,
    actor: AuthUser = Depends(require_roles("moderator", "liveops", "admin", "superadmin")),
) -> dict:
    user = platform_store.users.get(user_id)
    if not user:
        raise HTTPException(status_code=400, detail="User not found")
    before = {"accountStatus": user["accountStatus"]}
    user["accountStatus"] = body.status
    _log_admin(actor.user_id, "USER_STATUS_CHANGE", "users", user_id, before, {"accountStatus": body.status})
    return {"user": {"id": user["id"], "username": user["username"], "accountStatus": user["accountStatus"]}}


@router.post("/users/{user_id}/compensate")
def compensate_user(
    user_id: str,
    body: CompensateRequest,
    actor: AuthUser = Depends(require_roles("moderator", "liveops", "admin", "superadmin")),
) -> dict:
    try:
        res = platform_store.apply_wallet_tx(
            user_id,
            body.currencyCode,
            "compensation",
            body.amount,
            "admin_compensation",
            actor.user_id,
            f"comp:{uuid.uuid4()}",
            body.reason,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    _log_admin(actor.user_id, "GRANT_COMPENSATION", "player_wallets", user_id, None, body.model_dump())
    return res


@router.patch("/config")
def update_system_config(
    body: Dict[str, Any],
    actor: AuthUser = Depends(require_roles("moderator", "liveops", "admin", "superadmin")),
) -> dict:
    before = dict(platform_store.system_config)
    platform_store.system_config.update(body)
    _log_admin(actor.user_id, "UPDATE_SYSTEM_CONFIG", "system_configurations", None, before, platform_store.system_config)
    return {"systemConfig": platform_store.system_config}


@router.get("/reports")
def list_reports() -> dict:
    return {"reports": platform_store.reports}


@router.post("/simulate", response_model=SimulationResult)
def admin_simulate(cfg: SimulationConfig) -> SimulationResult:
    return run_simulation_batch(cfg)


@router.post("/matchmaking/balance", response_model=MatchmakingBalanceResponse)
def admin_balance(req: MatchmakingBalanceRequest) -> MatchmakingBalanceResponse:
    return balance_lobbies(req)


@router.post("/matchmaking/recommend", response_model=LoadoutRecommendationResponse)
def admin_recommend(stats: PlayerPlaystyleStats) -> LoadoutRecommendationResponse:
    return recommend_loadout(stats)
