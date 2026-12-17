"""FastAPI router for procedural symmetric map generation and graph validation."""

import random
from fastapi import APIRouter

from app.schemas.mapgen import (
    MapGenerateRequest,
    MapGenerateResponse,
    MapValidateRequest,
    MapValidationReport,
)
from app.services.mapgen_service import generate_symmetric_map, validate_map_graph

router = APIRouter(prefix="/maps", tags=["Procedural Map Validation"])


@router.post("/generate", response_model=MapGenerateResponse)
def generate_map(req: MapGenerateRequest) -> MapGenerateResponse:
    rng = random.Random(req.seed) if req.seed is not None else random.Random()
    grid, spawns = generate_symmetric_map(
        grid_size=req.grid_size,
        crate_density=req.crate_density,
        symmetry=req.symmetry,
        rng=rng,
    )
    report = validate_map_graph(grid, req.grid_size, spawns)
    return MapGenerateResponse(
        grid_size=req.grid_size,
        symmetry=req.symmetry,
        spawn_points=spawns,
        grid=grid,
        validation=report,
    )


@router.post("/validate", response_model=MapValidationReport)
def validate_map(req: MapValidateRequest) -> MapValidationReport:
    return validate_map_graph(req.grid, req.grid_size, req.spawn_points)
