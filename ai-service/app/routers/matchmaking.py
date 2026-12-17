"""FastAPI router for MMR/Elo matchmaking and player loadout recommendations."""

from typing import List
from fastapi import APIRouter

from app.schemas.matchmaking import (
    LoadoutRecommendationResponse,
    MatchmakingBalanceRequest,
    MatchmakingBalanceResponse,
    PlayerPlaystyleStats,
    RatingUpdateRequest,
    RatingUpdateResult,
)
from app.services.matchmaking_service import (
    balance_lobbies,
    compute_multiplayer_elo,
    recommend_loadout,
)

router = APIRouter(prefix="/matchmaking", tags=["Matchmaking & Recommendations"])


@router.post("/rate", response_model=List[RatingUpdateResult])
def update_ratings(req: RatingUpdateRequest) -> List[RatingUpdateResult]:
    return compute_multiplayer_elo(req)


@router.post("/balance", response_model=MatchmakingBalanceResponse)
def balance_match(req: MatchmakingBalanceRequest) -> MatchmakingBalanceResponse:
    return balance_lobbies(req)


@router.post("/recommend", response_model=LoadoutRecommendationResponse)
def recommend_player_loadout(stats: PlayerPlaystyleStats) -> LoadoutRecommendationResponse:
    return recommend_loadout(stats)
