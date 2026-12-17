"""FastAPI router for Social, Friends, Profiles & Player Reports (/api/social/*)."""

import uuid
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.core.security import AuthUser, get_current_user
from app.core.store import _now_iso, platform_store

router = APIRouter(prefix="/api/social", tags=["Platform Social"])


class ProfileUpdateRequest(BaseModel):
    displayName: Optional[str] = Field(default=None, min_length=2, max_length=40)
    bio: Optional[str] = Field(default=None, max_length=280)
    profileVisibility: Optional[Literal["public", "friends", "private"]] = None


class FriendRequestBody(BaseModel):
    targetUserId: str = Field(..., min_length=1)


class FriendRespondBody(BaseModel):
    friendshipId: str = Field(..., min_length=1)
    action: Literal["accept", "reject"]


class ReportBody(BaseModel):
    reportedUserId: str = Field(..., min_length=1)
    reason: str = Field(..., min_length=3, max_length=300)


@router.get("/profile/{user_id}")
def get_profile(user_id: str, _: AuthUser = Depends(get_current_user)) -> dict:
    user = platform_store.users.get(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="Player not found")
    recent_matches = [
        m for m in platform_store.matches
        if any(p.get("userId") == user_id for p in m.get("participants", []))
    ][:15]
    return {
        "user": {"id": user["id"], "username": user["username"]},
        "profile": platform_store.profiles.get(user_id),
        "stats": platform_store.stats.get(user_id),
        "progression": platform_store.progression.get(user_id),
        "recentMatches": recent_matches,
    }


@router.patch("/profile")
def update_profile(body: ProfileUpdateRequest, current_user: AuthUser = Depends(get_current_user)) -> dict:
    profile = platform_store.profiles.get(current_user.user_id)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    if body.displayName is not None:
        profile["displayName"] = body.displayName
    if body.bio is not None:
        profile["bio"] = body.bio
    if body.profileVisibility is not None:
        profile["profileVisibility"] = body.profileVisibility
    return {"profile": profile}


@router.get("/search")
def search_players(
    q: str = Query(default=""),
    current_user: AuthUser = Depends(get_current_user),
) -> dict:
    query = q.strip().lower()
    results = [
        {
            "id": u["id"],
            "username": u["username"],
            "level": platform_store.progression.get(u["id"], {}).get("playerLevel", 1),
        }
        for u in platform_store.users.values()
        if u["id"] != current_user.user_id and (not query or query in u["username"].lower())
    ][:20]
    return {"players": results}


@router.get("/friends")
def list_friends(current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    friends = []
    for f in platform_store.friendships:
        if f["requesterId"] != uid and f["addresseeId"] != uid:
            continue
        other_id = f["addresseeId"] if f["requesterId"] == uid else f["requesterId"]
        other = platform_store.users.get(other_id)
        friends.append(
            {
                "friendshipId": f["id"],
                "status": f["status"],
                "direction": "outgoing" if f["requesterId"] == uid else "incoming",
                "user": {"id": other["id"], "username": other["username"]} if other else None,
                "level": platform_store.progression.get(other_id, {}).get("playerLevel", 1),
            }
        )
    return {"friends": friends}


@router.post("/friends/request")
def send_friend_request(body: FriendRequestBody, current_user: AuthUser = Depends(get_current_user)) -> dict:
    uid = current_user.user_id
    if uid == body.targetUserId:
        raise HTTPException(status_code=400, detail="Cannot add yourself")
    if body.targetUserId not in platform_store.users:
        raise HTTPException(status_code=400, detail="Target user not found")

    exists = any(
        (f["requesterId"] == uid and f["addresseeId"] == body.targetUserId)
        or (f["requesterId"] == body.targetUserId and f["addresseeId"] == uid)
        for f in platform_store.friendships
    )
    if exists:
        raise HTTPException(status_code=400, detail="Friendship already exists or pending")

    friendship = {
        "id": str(uuid.uuid4()),
        "requesterId": uid,
        "addresseeId": body.targetUserId,
        "status": "pending",
        "createdAt": _now_iso(),
    }
    platform_store.friendships.append(friendship)
    return {"friendship": friendship}


@router.post("/friends/respond")
def respond_friend_request(body: FriendRespondBody, current_user: AuthUser = Depends(get_current_user)) -> dict:
    friendship = next(
        (
            f for f in platform_store.friendships
            if f["id"] == body.friendshipId and f["addresseeId"] == current_user.user_id
        ),
        None,
    )
    if not friendship:
        raise HTTPException(status_code=404, detail="Friend request not found")
    friendship["status"] = "accepted" if body.action == "accept" else "rejected"
    return {"friendship": friendship}


@router.post("/reports")
def report_player(body: ReportBody, current_user: AuthUser = Depends(get_current_user)) -> dict:
    report = {
        "id": str(uuid.uuid4()),
        "reporterUserId": current_user.user_id,
        "reportedUserId": body.reportedUserId,
        "reason": body.reason,
        "status": "open",
        "createdAt": _now_iso(),
    }
    platform_store.reports.insert(0, report)
    return {"report": report}
