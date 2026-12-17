import os
from typing import List
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .models import AIBatchDecisionRequest, AIDecisionRequest, AIDecisionResponse
from .engine import decide_ai_action
from .routers import (
    analytics_router,
    mapgen_router,
    matchmaking_router,
    ml_ai_router,
    platform_admin_router,
    platform_auth_router,
    platform_progression_router,
    platform_shop_router,
    platform_social_router,
    simulation_router,
)

app = FastAPI(
    title="BlastForge Arena Core & Intelligence Service",
    description="FastAPI microservice for Core Platform APIs (Auth, Shop, Progression, Social, Admin) and Intelligence (ML/RL AI bots, anti-cheat analytics, headless simulation, MMR matchmaking, symmetric map validation).",
    version="2.1.0",
)

cors_origins = os.environ.get("CORS_ORIGIN", "http://localhost:5173").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(platform_auth_router)
app.include_router(platform_shop_router)
app.include_router(platform_progression_router)
app.include_router(platform_social_router)
app.include_router(platform_admin_router)
app.include_router(ml_ai_router)
app.include_router(analytics_router)
app.include_router(simulation_router)
app.include_router(matchmaking_router)
app.include_router(mapgen_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "blastforge-ai", "version": "2.0.0"}


@app.post("/decide", response_model=AIDecisionResponse)
def decide(req: AIDecisionRequest) -> AIDecisionResponse:
    return decide_ai_action(req)


@app.post("/decide-batch", response_model=List[AIDecisionResponse])
def decide_batch(req: AIBatchDecisionRequest) -> List[AIDecisionResponse]:
    results: List[AIDecisionResponse] = []
    for ai_id, difficulty in req.ai_targets:
        single_req = AIDecisionRequest(
            grid_size=req.grid_size,
            grid=req.grid,
            bombs=req.bombs,
            active_explosions=req.active_explosions,
            powerups=req.powerups,
            players=req.players,
            ai_player_id=ai_id,
            difficulty=difficulty,
        )
        results.append(decide_ai_action(single_req))
    return results
