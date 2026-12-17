"""FastAPI routers for BlastForge Arena AI & Intelligence Service."""

from .analytics import router as analytics_router
from .mapgen import router as mapgen_router
from .matchmaking import router as matchmaking_router
from .ml_ai import router as ml_ai_router
from .platform_admin import router as platform_admin_router
from .platform_auth import router as platform_auth_router
from .platform_progression import router as platform_progression_router
from .platform_shop import router as platform_shop_router
from .platform_social import router as platform_social_router
from .simulation import router as simulation_router

__all__ = [
    "analytics_router",
    "mapgen_router",
    "matchmaking_router",
    "ml_ai_router",
    "platform_admin_router",
    "platform_auth_router",
    "platform_progression_router",
    "platform_shop_router",
    "platform_social_router",
    "simulation_router",
]
