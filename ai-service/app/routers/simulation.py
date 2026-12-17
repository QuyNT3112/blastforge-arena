"""FastAPI router for headless AI-vs-AI simulation and game balancing."""

from fastapi import APIRouter

from app.schemas.simulation import SimulationConfig, SimulationResult
from app.services.simulation_service import run_simulation_batch

router = APIRouter(prefix="/simulation", tags=["Simulation & Balancing"])


@router.post("/run", response_model=SimulationResult)
def run_simulation(cfg: SimulationConfig) -> SimulationResult:
    return run_simulation_batch(cfg)
