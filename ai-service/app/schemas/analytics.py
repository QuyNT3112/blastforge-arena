"""Pydantic schemas for match analytics, anti-cheat, and heatmaps."""

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class PlayerTickSample(BaseModel):
    player_id: str
    timestamp: float = Field(..., ge=0.0, description="Match elapsed time in seconds.")
    x: float
    y: float
    speed_stat: float = Field(default=3.4, gt=0.0)
    is_slowed: bool = False
    alive: bool = True
    bombs_placed_delta: int = Field(default=0, ge=0)
    active_bombs: int = Field(default=0, ge=0)
    max_bombs: int = Field(default=1, ge=1)


class AntiCheatRequest(BaseModel):
    match_id: str
    grid_size: int = Field(default=15, ge=5, le=31)
    grid: Optional[List[List[int]]] = None
    samples: List[PlayerTickSample] = Field(default_factory=list)
    speed_tolerance_ratio: float = Field(default=1.25, ge=1.0, le=2.5)


class AntiCheatViolation(BaseModel):
    player_id: str
    violation_type: Literal["speed_hack", "teleport", "illegal_bomb_count", "wall_clip"]
    severity: Literal["low", "medium", "high"]
    timestamp: float
    detail: str
    observed_value: float
    expected_max: float


class AntiCheatResponse(BaseModel):
    match_id: str
    is_clean: bool
    risk_score: float = Field(..., ge=0.0, le=100.0)
    players_checked: int
    violations: List[AntiCheatViolation]
    summary: Dict[str, int]


class HeatmapEvent(BaseModel):
    x: int = Field(..., ge=0)
    y: int = Field(..., ge=0)
    event_type: Literal["bomb", "explosion", "elimination", "powerup_pickup"]
    weight: float = Field(default=1.0, gt=0.0)


class HeatmapRequest(BaseModel):
    match_id: str
    grid_size: int = Field(default=15, ge=5, le=31)
    events: List[HeatmapEvent] = Field(default_factory=list)
    normalize: bool = True


class HotspotCell(BaseModel):
    x: int
    y: int
    intensity: float


class HeatmapResponse(BaseModel):
    match_id: str
    grid_size: int
    total_events: int
    max_intensity: float
    matrix: List[List[float]]
    top_hotspots: List[HotspotCell]
