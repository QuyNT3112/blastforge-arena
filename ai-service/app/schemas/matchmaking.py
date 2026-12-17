"""Pydantic schemas for MMR/Elo matchmaking and player loadout recommendations."""

from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class PlayerRatingInput(BaseModel):
    player_id: str
    mmr: float = Field(default=1000.0, ge=0.0)
    matches_played: int = Field(default=0, ge=0)


class MatchOutcomeEntry(BaseModel):
    player_id: str
    mmr: float = Field(..., ge=0.0)
    matches_played: int = Field(default=10, ge=0)
    rank: int = Field(..., ge=1, description="1 = winner, 2 = second place, etc.")
    eliminations: int = Field(default=0, ge=0)


class RatingUpdateRequest(BaseModel):
    outcomes: List[MatchOutcomeEntry] = Field(..., min_length=2, max_length=8)


class RatingUpdateResult(BaseModel):
    player_id: str
    old_mmr: float
    new_mmr: float
    delta: float
    tier: str


class MatchmakingBalanceRequest(BaseModel):
    players: List[PlayerRatingInput] = Field(..., min_length=2)
    lobby_size: int = Field(default=4, ge=2, le=8)


class BalancedLobby(BaseModel):
    lobby_index: int
    player_ids: List[str]
    avg_mmr: float
    mmr_spread: float


class MatchmakingBalanceResponse(BaseModel):
    lobbies: List[BalancedLobby]
    unassigned_player_ids: List[str]


class PlayerPlaystyleStats(BaseModel):
    player_id: str
    mmr: float = Field(default=1000.0, ge=0.0)
    avg_eliminations: float = Field(default=1.0, ge=0.0)
    avg_survival_seconds: float = Field(default=60.0, ge=0.0)
    avg_crates_destroyed: float = Field(default=8.0, ge=0.0)
    favorite_powerups: List[str] = Field(default_factory=list)


class LoadoutRecommendationResponse(BaseModel):
    player_id: str
    playstyle_archetype: str
    recommended_powerup_priority: List[str]
    recommended_bomb_skin: str
    recommended_character: str
    coaching_tips: List[str]
