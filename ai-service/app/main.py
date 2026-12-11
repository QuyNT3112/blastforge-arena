from typing import List
from fastapi import FastAPI
from .models import AIBatchDecisionRequest, AIDecisionRequest, AIDecisionResponse
from .engine import decide_ai_action

app = FastAPI(title="BlastForge Arena AI Service", version="1.0.0")


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "blastforge-ai"}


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
