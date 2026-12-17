"""
Match Analytics & Anti-Cheat Service.

Detects movement speed hacks, teleportation, wall clipping, and illegal bomb counts,
and builds normalized combat/explosion/death heatmaps for match post-mortems.
"""

import math
from collections import defaultdict
from typing import Dict, List

from app.schemas.analytics import (
    AntiCheatRequest,
    AntiCheatResponse,
    AntiCheatViolation,
    HeatmapRequest,
    HeatmapResponse,
    HotspotCell,
    PlayerTickSample,
)


def analyze_anti_cheat(req: AntiCheatRequest) -> AntiCheatResponse:
    """Inspect per-player tick telemetry for physics or rule violations."""
    by_player: Dict[str, List[PlayerTickSample]] = defaultdict(list)
    for sample in req.samples:
        by_player[sample.player_id].append(sample)

    violations: List[AntiCheatViolation] = []
    summary: Dict[str, int] = {
        "speed_hack": 0,
        "teleport": 0,
        "illegal_bomb_count": 0,
        "wall_clip": 0,
    }

    for player_id, samples in by_player.items():
        samples.sort(key=lambda s: s.timestamp)
        for i, cur in enumerate(samples):
            if cur.active_bombs > cur.max_bombs:
                violations.append(
                    AntiCheatViolation(
                        player_id=player_id,
                        violation_type="illegal_bomb_count",
                        severity="high",
                        timestamp=cur.timestamp,
                        detail=f"Active bombs ({cur.active_bombs}) exceeds max_bombs ({cur.max_bombs}).",
                        observed_value=float(cur.active_bombs),
                        expected_max=float(cur.max_bombs),
                    )
                )
                summary["illegal_bomb_count"] += 1

            if req.grid is not None:
                gx, gy = round(cur.x), round(cur.y)
                if 0 <= gx < req.grid_size and 0 <= gy < req.grid_size:
                    if req.grid[gy][gx] == 1:
                        violations.append(
                            AntiCheatViolation(
                                player_id=player_id,
                                violation_type="wall_clip",
                                severity="high",
                                timestamp=cur.timestamp,
                                detail=f"Player position ({cur.x:.2f}, {cur.y:.2f}) overlaps indestructible wall at ({gx}, {gy}).",
                                observed_value=1.0,
                                expected_max=0.0,
                            )
                        )
                        summary["wall_clip"] += 1

            if i == 0:
                continue
            prev = samples[i - 1]
            dt = cur.timestamp - prev.timestamp
            if dt <= 0.001 or not (cur.alive and prev.alive):
                continue

            dist = math.hypot(cur.x - prev.x, cur.y - prev.y)
            effective_speed = cur.speed_stat * (0.6 if cur.is_slowed else 1.0)
            allowed_dist = effective_speed * dt * req.speed_tolerance_ratio + 0.15

            if dist > max(2.5, allowed_dist * 2.2):
                violations.append(
                    AntiCheatViolation(
                        player_id=player_id,
                        violation_type="teleport",
                        severity="high",
                        timestamp=cur.timestamp,
                        detail=f"Displaced {dist:.2f} cells in {dt:.3f}s (max expected {allowed_dist:.2f}).",
                        observed_value=round(dist / dt, 3),
                        expected_max=round(effective_speed * req.speed_tolerance_ratio, 3),
                    )
                )
                summary["teleport"] += 1
            elif dist > allowed_dist:
                violations.append(
                    AntiCheatViolation(
                        player_id=player_id,
                        violation_type="speed_hack",
                        severity="medium",
                        timestamp=cur.timestamp,
                        detail=f"Observed speed {dist / dt:.2f} cells/s exceeds allowed {effective_speed * req.speed_tolerance_ratio:.2f}.",
                        observed_value=round(dist / dt, 3),
                        expected_max=round(effective_speed * req.speed_tolerance_ratio, 3),
                    )
                )
                summary["speed_hack"] += 1

    severity_weights: Dict[str, float] = {"low": 5.0, "medium": 18.0, "high": 35.0}
    risk_total = 0.0
    for v in violations:
        risk_total += severity_weights.get(v.severity, 0.0)
    risk_score = min(100.0, risk_total)

    return AntiCheatResponse(
        match_id=req.match_id,
        is_clean=len(violations) == 0,
        risk_score=round(risk_score, 2),
        players_checked=len(by_player),
        violations=violations,
        summary=summary,
    )


def generate_heatmap(req: HeatmapRequest) -> HeatmapResponse:
    """Aggregate match combat/explosion/pickup events into a 2D intensity matrix."""
    n = req.grid_size
    matrix = [[0.0 for _ in range(n)] for _ in range(n)]

    for ev in req.events:
        if 0 <= ev.x < n and 0 <= ev.y < n:
            matrix[ev.y][ev.x] += ev.weight

    flat_vals = [cell for row in matrix for cell in row]
    max_val = max(flat_vals) if flat_vals else 0.0
    if req.normalize and max_val > 0.0:
        matrix = [[round(cell / max_val, 4) for cell in row] for row in matrix]
    else:
        matrix = [[round(cell, 4) for cell in row] for row in matrix]

    cells: List[HotspotCell] = [
        HotspotCell(x=x, y=y, intensity=matrix[y][x])
        for y in range(n)
        for x in range(n)
        if matrix[y][x] > 0.0
    ]
    cells.sort(key=lambda c: c.intensity, reverse=True)

    return HeatmapResponse(
        match_id=req.match_id,
        grid_size=n,
        total_events=len(req.events),
        max_intensity=round(max_val, 4),
        matrix=matrix,
        top_hotspots=cells[:10],
    )
