"""FastAPI routers for BlastForge Arena AI & Intelligence Service."""

from .analytics import router as analytics_router
from .mapgen import router as mapgen_router
from .matchmaking import router as matchmaking_router
from .ml_ai import router as ml_ai_router
from .simulation import router as simulation_router

__all__ = [
    "analytics_router",
    "mapgen_router",
    "matchmaking_router",
    "ml_ai_router",
    "simulation_router",
]
