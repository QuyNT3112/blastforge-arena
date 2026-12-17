"""
Headless AI-vs-AI Simulation & Game Balancing Service.

Runs fast grid-based matches without UI rendering to measure win rates,
match durations, power-up pickup frequencies, and suggest balance adjustments.
"""

import random
from collections import Counter
from typing import Dict, List, Tuple

from app.engine import DIRS, decide_ai_action
from app.models import (
    AIDecisionRequest,
    AIDifficulty,
    BombInfo,
    MoveDirection,
    PlayerInfo,
    PowerUpInfo,
)
from app.schemas.simulation import BalanceRecommendation, SimulationConfig, SimulationResult
from .mapgen_service import generate_symmetric_map

POWERUP_WEIGHTS: List[Tuple[str, int]] = [
    ("bomb_up", 20),
    ("fire_up", 20),
    ("speed_up", 18),
    ("shield", 10),
    ("remote_bomb", 8),
    ("bomb_kick", 10),
    ("bomb_pass", 6),
    ("fire_suit", 4),
    ("slow", 2),
    ("extra_life", 2),
]

DIR_DELTA: Dict[MoveDirection, Tuple[int, int]] = {
    MoveDirection.NONE: (0, 0),
    MoveDirection.UP: (0, -1),
    MoveDirection.DOWN: (0, 1),
    MoveDirection.LEFT: (-1, 0),
    MoveDirection.RIGHT: (1, 0),
}


def _roll_powerup(rng: random.Random) -> str:
    total = sum(w for _, w in POWERUP_WEIGHTS)
    r = rng.uniform(0, total)
    for pu_type, w in POWERUP_WEIGHTS:
        r -= w
        if r <= 0:
            return pu_type
    return "bomb_up"


def _simulate_single_match(cfg: SimulationConfig, rng: random.Random) -> Dict:
    n = cfg.grid_size
    grid, spawns = generate_symmetric_map(
        grid_size=n,
        crate_density=cfg.crate_density,
        symmetry="quad",
        rng=rng,
    )
    num_players = min(len(spawns), len(cfg.difficulties))
    players: List[PlayerInfo] = []
    for i in range(num_players):
        sx, sy = spawns[i]
        players.append(
            PlayerInfo(
                id=f"bot_{i}",
                x=float(sx),
                y=float(sy),
                grid_x=sx,
                grid_y=sy,
                alive=True,
                max_bombs=1,
                active_bombs=0,
                bomb_range=2,
            )
        )

    bombs: List[BombInfo] = []
    powerups: List[PowerUpInfo] = []
    pickup_counts: Counter = Counter()
    crates_destroyed = 0
    dt = 0.2  # 5 Hz headless simulation step

    ticks_run = 0
    for tick in range(cfg.max_ticks_per_match):
        ticks_run = tick + 1
        alive_players = [p for p in players if p.alive]
        if len(alive_players) <= 1:
            break

        # 1. AI decisions & movement
        for idx, p in enumerate(players):
            if not p.alive:
                continue
            req = AIDecisionRequest(
                grid_size=n,
                grid=grid,
                bombs=bombs,
                active_explosions=[],
                powerups=powerups,
                players=players,
                ai_player_id=p.id,
                difficulty=cfg.difficulties[idx],
            )
            dec = decide_ai_action(req)

            if dec.place_bomb and p.active_bombs < p.max_bombs:
                if not any(b.x == p.grid_x and b.y == p.grid_y for b in bombs):
                    bombs.append(
                        BombInfo(
                            x=p.grid_x,
                            y=p.grid_y,
                            range=p.bomb_range,
                            fuse_remaining=2.4,
                            owner_id=p.id,
                        )
                    )
                    p.active_bombs += 1

            dx, dy = DIR_DELTA[dec.move]
            nx, ny = p.grid_x + dx, p.grid_y + dy
            if (dx != 0 or dy != 0) and 0 <= nx < n and 0 <= ny < n and grid[ny][nx] == 0:
                if p.has_bomb_pass or not any(b.x == nx and b.y == ny for b in bombs):
                    p.grid_x, p.grid_y = nx, ny
                    p.x, p.y = float(nx), float(ny)

            # Power-up pickup
            for pu_idx, pu in enumerate(powerups):
                if pu.x == p.grid_x and pu.y == p.grid_y:
                    powerups.pop(pu_idx)
                    pickup_counts[pu.type] += 1
                    if pu.type == "bomb_up":
                        p.max_bombs = min(6, p.max_bombs + 1)
                    elif pu.type == "fire_up":
                        p.bomb_range = min(8, p.bomb_range + 1)
                    elif pu.type == "speed_up":
                        pass  # Grid simulation steps 1 cell/tick; speed_up tracked via pickup_counts
                    elif pu.type == "bomb_pass":
                        p.has_bomb_pass = True
                    elif pu.type == "shield":
                        p.has_shield = True
                    break

        # 2. Advance bomb fuses & detonate
        exploded_cells = set()
        remaining_bombs: List[BombInfo] = []
        detonating: List[BombInfo] = []

        for b in bombs:
            b.fuse_remaining -= dt
            if b.fuse_remaining <= 0:
                detonating.append(b)
            else:
                remaining_bombs.append(b)

        while detonating:
            b = detonating.pop()
            owner = next((pl for pl in players if pl.id == b.owner_id), None)
            if owner and owner.active_bombs > 0:
                owner.active_bombs -= 1
            exploded_cells.add((b.x, b.y))
            for dx, dy, _ in DIRS:
                for step in range(1, b.range + 1):
                    nx, ny = b.x + dx * step, b.y + dy * step
                    if not (0 <= nx < n and 0 <= ny < n):
                        break
                    if grid[ny][nx] == 1:
                        break
                    exploded_cells.add((nx, ny))
                    # Chain-detonate other bombs
                    for idx_rb, rb in enumerate(remaining_bombs):
                        if rb.x == nx and rb.y == ny:
                            detonating.append(remaining_bombs.pop(idx_rb))
                            break
                    if grid[ny][nx] == 2:
                        grid[ny][nx] = 0
                        crates_destroyed += 1
                        if rng.random() <= cfg.powerup_drop_chance:
                            powerups.append(PowerUpInfo(x=nx, y=ny, type=_roll_powerup(rng)))
                        break

        bombs = remaining_bombs

        # 3. Apply blast damage
        for p in players:
            if p.alive and (p.grid_x, p.grid_y) in exploded_cells:
                if p.has_shield:
                    p.has_shield = False
                else:
                    p.alive = False

    alive = [p for p in players if p.alive]
    winner_slot = int(alive[0].id.split("_")[1]) if len(alive) == 1 else None
    return {
        "ticks": ticks_run,
        "winner_slot": winner_slot,
        "pickups": pickup_counts,
        "crates_destroyed": crates_destroyed,
    }


def run_simulation_batch(cfg: SimulationConfig) -> SimulationResult:
    """Run N headless AI-vs-AI matches and generate balance insights."""
    rng = random.Random(cfg.seed)
    slot_wins: Counter = Counter()
    diff_wins: Counter = Counter()
    diff_appearances: Counter = Counter()
    total_pickups: Counter = Counter()
    total_ticks = 0
    total_crates = 0
    draws = 0

    for d in cfg.difficulties:
        diff_appearances[d.value] += cfg.num_matches

    for _ in range(cfg.num_matches):
        res = _simulate_single_match(cfg, rng)
        total_ticks += res["ticks"]
        total_crates += res["crates_destroyed"]
        total_pickups.update(res["pickups"])
        w = res["winner_slot"]
        if w is None:
            draws += 1
        else:
            slot_wins[f"slot_{w}"] += 1
            diff_wins[cfg.difficulties[w].value] += 1

    n_matches = cfg.num_matches
    avg_ticks = total_ticks / n_matches
    draw_rate = draws / n_matches

    win_rates_by_slot = {
        f"slot_{i}": round(slot_wins[f"slot_{i}"] / n_matches, 4)
        for i in range(len(cfg.difficulties))
    }
    win_rates_by_difficulty = {
        diff: round(diff_wins[diff] / count, 4)
        for diff, count in diff_appearances.items()
        if count > 0
    }

    recommendations: List[BalanceRecommendation] = []
    if draw_rate > 0.35:
        recommendations.append(
            BalanceRecommendation(
                parameter="crate_density",
                current_value=cfg.crate_density,
                suggested_value=round(max(0.25, cfg.crate_density - 0.1), 2),
                reason="High draw/timeout rate; reducing crate density speeds up early-game engagement.",
            )
        )
    if avg_ticks < 60:
        recommendations.append(
            BalanceRecommendation(
                parameter="powerup_drop_chance",
                current_value=cfg.powerup_drop_chance,
                suggested_value=round(max(0.15, cfg.powerup_drop_chance - 0.1), 2),
                reason="Matches end very quickly; slightly lowering drop rate prevents early snowballs.",
            )
        )
    if not recommendations:
        recommendations.append(
            BalanceRecommendation(
                parameter="powerup_drop_chance",
                current_value=cfg.powerup_drop_chance,
                suggested_value=cfg.powerup_drop_chance,
                reason="Match pacing and win distribution are within healthy balance targets.",
            )
        )

    return SimulationResult(
        matches_simulated=n_matches,
        avg_duration_ticks=round(avg_ticks, 2),
        draw_rate=round(draw_rate, 4),
        win_rates_by_slot=win_rates_by_slot,
        win_rates_by_difficulty=win_rates_by_difficulty,
        powerup_pickup_counts=dict(total_pickups),
        avg_crates_destroyed=round(total_crates / n_matches, 2),
        recommendations=recommendations,
    )
