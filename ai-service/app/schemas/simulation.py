"""Pydantic schemas for headless AI-vs-AI simulation and game balancing."""

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.models import AIDifficulty


class SimulationConfig(BaseModel):
    num_matches: int = Field(default=50, ge=1, le=2000)
    grid_size: int = Field(default=13, ge=9, le=21)
    max_ticks_per_match: int = Field(default=300, ge=50, le=1500)
    crate_density: float = Field(default=0.45, ge=0.1, le=0.85)
    powerup_drop_chance: float = Field(default=0.35, ge=0.0, le=1.0)
    difficulties: List[AIDifficulty] = Field(
        default_factory=lambda: [AIDifficulty.HARD, AIDifficulty.NORMAL, AIDifficulty.NORMAL, AIDifficulty.EASY]
    )
    seed: Optional[int] = 42


class BalanceRecommendation(BaseModel):
    parameter: str
    current_value: float
    suggested_value: float
    reason: str


class SimulationResult(BaseModel):
    matches_simulated: int
    avg_duration_ticks: float
    draw_rate: float
    win_rates_by_slot: Dict[str, float]
    win_rates_by_difficulty: Dict[str, float]
    powerup_pickup_counts: Dict[str, int]
    avg_crates_destroyed: float
    recommendations: List[BalanceRecommendation]
