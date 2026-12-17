"""Pydantic schemas for ML/RL AI policy inference."""

from typing import Dict, List, Optional
from pydantic import BaseModel, Field

from app.models import AIDecisionRequest, MoveDirection


class MLPolicyInfoResponse(BaseModel):
    backend: str = Field(..., description="Active inference backend: 'onnxruntime', 'torch', or 'builtin_mlp'.")
    model_path: Optional[str] = None
    feature_dim: int
    action_space: List[str]
    supports_difficulty_conditioning: bool = True


class MLActionScore(BaseModel):
    move: MoveDirection
    place_bomb: bool
    score: float
    is_safe: bool


class MLDecisionResponse(BaseModel):
    ai_player_id: str
    move: MoveDirection
    place_bomb: bool
    detonate_remote: bool
    backend: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    reason: str
    action_scores: List[MLActionScore] = Field(default_factory=list)
    features: Dict[str, float] = Field(default_factory=dict)


class MLDecisionRequest(AIDecisionRequest):
    include_debug: bool = False
