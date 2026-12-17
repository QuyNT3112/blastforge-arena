"""Pydantic schemas for procedural symmetric map generation & graph validation."""

from typing import List, Optional, Tuple
from pydantic import BaseModel, Field


class MapGenerateRequest(BaseModel):
    grid_size: int = Field(default=15, ge=9, le=25)
    crate_density: float = Field(default=0.48, ge=0.1, le=0.85)
    symmetry: str = Field(default="quad", pattern="^(quad|horizontal|vertical)$")
    seed: Optional[int] = None


class MapValidateRequest(BaseModel):
    grid_size: int = Field(..., ge=5, le=31)
    grid: List[List[int]]
    spawn_points: Optional[List[Tuple[int, int]]] = None


class MapValidationReport(BaseModel):
    is_valid: bool
    all_spawns_connected: bool
    unreachable_walkable_cells: int
    symmetry_score: float = Field(..., ge=0.0, le=1.0)
    crate_count: int
    wall_count: int
    walkable_count: int
    issues: List[str] = Field(default_factory=list)


class MapGenerateResponse(BaseModel):
    grid_size: int
    symmetry: str
    spawn_points: List[Tuple[int, int]]
    grid: List[List[int]]
    validation: MapValidationReport
