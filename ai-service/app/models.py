from enum import Enum
from typing import List, Optional, Tuple
from pydantic import BaseModel, Field


class AIDifficulty(str, Enum):
    EASY = "easy"
    NORMAL = "normal"
    HARD = "hard"


class MoveDirection(str, Enum):
    NONE = "none"
    UP = "up"
    DOWN = "down"
    LEFT = "left"
    RIGHT = "right"


class BombInfo(BaseModel):
    x: int
    y: int
    range: int
    fuse_remaining: float = Field(ge=0.0)
    owner_id: str
    is_remote: bool = False


class PowerUpInfo(BaseModel):
    x: int
    y: int
    type: str


class PlayerInfo(BaseModel):
    id: str
    x: float
    y: float
    grid_x: int
    grid_y: int
    alive: bool = True
    active_bombs: int = 0
    max_bombs: int = 1
    bomb_range: int = 2
    has_shield: bool = False
    has_bomb_pass: bool = False
    has_remote: bool = False


class AIDecisionRequest(BaseModel):
    grid_size: int = 15
    # 0 = empty, 1 = indestructible wall, 2 = destructible crate
    grid: List[List[int]]
    bombs: List[BombInfo] = []
    active_explosions: List[Tuple[int, int]] = []
    powerups: List[PowerUpInfo] = []
    players: List[PlayerInfo]
    ai_player_id: str
    difficulty: AIDifficulty = AIDifficulty.NORMAL


class AIBatchDecisionRequest(BaseModel):
    grid_size: int = 15
    grid: List[List[int]]
    bombs: List[BombInfo] = []
    active_explosions: List[Tuple[int, int]] = []
    powerups: List[PowerUpInfo] = []
    players: List[PlayerInfo]
    ai_targets: List[Tuple[str, AIDifficulty]]


class AIDecisionResponse(BaseModel):
    ai_player_id: str
    move: MoveDirection
    place_bomb: bool = False
    detonate_remote: bool = False
    reason: str = ""
