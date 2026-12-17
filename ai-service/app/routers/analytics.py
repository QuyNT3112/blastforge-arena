"""FastAPI router for match analytics, anti-cheat, and combat heatmaps."""

from fastapi import APIRouter

from app.schemas.analytics import (
    AntiCheatRequest,
    AntiCheatResponse,
    HeatmapRequest,
    HeatmapResponse,
)
from app.services.analytics_service import analyze_anti_cheat, generate_heatmap

router = APIRouter(prefix="/analytics", tags=["Analytics & Anti-Cheat"])


@router.post("/anti-cheat", response_model=AntiCheatResponse)
def check_anti_cheat(req: AntiCheatRequest) -> AntiCheatResponse:
    return analyze_anti_cheat(req)


@router.post("/heatmap", response_model=HeatmapResponse)
def build_heatmap(req: HeatmapRequest) -> HeatmapResponse:
    return generate_heatmap(req)
