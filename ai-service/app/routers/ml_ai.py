"""FastAPI router for ML / RL policy inference."""

from fastapi import APIRouter

from app.schemas.ml_ai import MLDecisionRequest, MLDecisionResponse, MLPolicyInfoResponse
from app.services.ml_policy import decide_ml_action, get_ml_policy_info

router = APIRouter(prefix="/ai/ml", tags=["ML / RL Bot"])


@router.get("/model-info", response_model=MLPolicyInfoResponse)
def model_info() -> MLPolicyInfoResponse:
    return get_ml_policy_info()


@router.post("/decide", response_model=MLDecisionResponse)
def ml_decide(req: MLDecisionRequest) -> MLDecisionResponse:
    return decide_ml_action(req)
