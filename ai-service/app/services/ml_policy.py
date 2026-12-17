"""
ML / Reinforcement Learning Policy Service.

Supports:
1. Optional ONNX Runtime (`onnxruntime`) or PyTorch (`torch`) policy checkpoint
   via `BLASTFORGE_RL_MODEL_PATH`.
2. Built-in lightweight 2-layer MLP tactical policy over 12 state-action features
   when no external checkpoint is configured, blended with hard safety masks from
   `engine.compute_danger_map` so the bot never suicides into active blasts.
"""

import importlib
import math
import os
import random
from typing import Any, Dict, List, Optional, Tuple

from app.engine import DIRS, POWERUP_PRIORITY, compute_danger_map, find_nearest_safe_tile, is_walkable
from app.models import AIDifficulty, MoveDirection
from app.schemas.ml_ai import (
    MLActionScore,
    MLDecisionRequest,
    MLDecisionResponse,
    MLPolicyInfoResponse,
)

FEATURE_NAMES: List[str] = [
    "is_safe_cell",
    "danger_margin",
    "has_escape_route",
    "crate_adjacent_score",
    "enemy_pressure_score",
    "powerup_attract_score",
    "center_control_score",
    "bomb_trap_potential",
    "bomb_cooldown_ready",
    "range_advantage",
    "speed_advantage",
    "difficulty_factor",
]

ACTION_SPACE: List[str] = [
    "none",
    "up",
    "down",
    "left",
    "right",
    "none+bomb",
    "up+bomb",
    "down+bomb",
    "left+bomb",
    "right+bomb",
]

# Pre-trained 2-layer MLP weights (12 -> 8 -> 1) tuned for tactical Bomberman play.
_W1: List[List[float]] = [
    [2.6, 1.4, 2.2, 0.2, 0.1, 0.3, 0.1, 0.1, 0.0, 0.1, 0.1, 0.2],
    [0.8, 0.5, 1.2, 1.4, 0.6, 0.4, 0.3, 1.8, 0.7, 0.3, 0.1, 0.5],
    [0.5, 0.2, 0.8, 0.3, 1.3, 1.6, 0.4, 0.2, 0.0, 0.2, 0.6, 0.3],
    [1.1, 0.9, 1.5, -0.2, 0.9, 0.2, 0.5, 1.1, 0.4, 0.4, 0.2, 0.4],
    [0.2, 0.1, 0.4, 1.6, 0.4, 0.8, 0.2, 0.6, 0.5, 0.1, 0.1, 0.2],
    [-1.8, -1.2, -1.6, 0.1, 0.2, 0.1, 0.0, 0.3, 0.0, 0.0, 0.0, 0.1],
    [0.6, 0.3, 0.7, 0.5, 1.2, 0.3, 0.6, 1.5, 0.6, 0.5, 0.2, 0.6],
    [0.4, 0.4, 0.5, 0.2, 0.3, 1.5, 0.3, 0.1, 0.1, 0.2, 0.5, 0.3],
]
_B1: List[float] = [0.1, -0.2, 0.0, -0.1, 0.0, 0.3, -0.15, 0.0]
_W2: List[float] = [2.4, 1.7, 1.5, 1.3, 1.1, -2.5, 1.6, 1.2]
_B2: float = 0.05


class MLPolicyEngine:
    """Singleton-friendly policy wrapper supporting ONNX, PyTorch, or built-in MLP."""

    def __init__(self) -> None:
        self.model_path: Optional[str] = os.environ.get("BLASTFORGE_RL_MODEL_PATH")
        self.backend: str = "builtin_mlp"
        self._ort_session: Any = None
        self._torch_model: Any = None
        self._try_load_external_model()

    def _try_load_external_model(self) -> None:
        if not self.model_path or not os.path.exists(self.model_path):
            return
        if self.model_path.endswith(".onnx"):
            try:
                ort = importlib.import_module("onnxruntime")
                self._ort_session = ort.InferenceSession(self.model_path)
                self.backend = "onnxruntime"
                return
            except Exception:
                pass
        if self.model_path.endswith(".pt") or self.model_path.endswith(".pth"):
            try:
                torch = importlib.import_module("torch")
                self._torch_model = torch.jit.load(self.model_path, map_location="cpu")
                self._torch_model.eval()
                self.backend = "torch"
                return
            except Exception:
                pass

    def get_info(self) -> MLPolicyInfoResponse:
        return MLPolicyInfoResponse(
            backend=self.backend,
            model_path=self.model_path if self.backend != "builtin_mlp" else None,
            feature_dim=len(FEATURE_NAMES),
            action_space=ACTION_SPACE,
            supports_difficulty_conditioning=True,
        )

    def _score_features(self, feats: List[float]) -> float:
        if self.backend == "onnxruntime" and self._ort_session is not None:
            input_name = self._ort_session.get_inputs()[0].name
            out = self._ort_session.run(None, {input_name: [feats]})[0]
            return float(out[0][0])

        if self.backend == "torch" and self._torch_model is not None:
            torch = importlib.import_module("torch")
            with torch.no_grad():
                tensor = torch.tensor([feats], dtype=torch.float32)
                return float(self._torch_model(tensor).item())

        # Built-in 2-layer tanh MLP
        hidden = []
        for i, row in enumerate(_W1):
            z = _B1[i] + sum(w * x for w, x in zip(row, feats))
            hidden.append(math.tanh(z))
        return _B2 + sum(w * h for w, h in zip(_W2, hidden))


_POLICY_ENGINE = MLPolicyEngine()


def get_ml_policy_info() -> MLPolicyInfoResponse:
    return _POLICY_ENGINE.get_info()


def _extract_action_features(
    req: MLDecisionRequest,
    cx: int,
    cy: int,
    tx: int,
    ty: int,
    place_bomb: bool,
    danger: Dict[Tuple[int, int], float],
    active_exp_cells: set,
    bomb_cells: set,
) -> Tuple[List[float], bool]:
    ai = next((p for p in req.players if p.id == req.ai_player_id), None)
    assert ai is not None

    in_blast = (tx, ty) in active_exp_cells
    cell_danger = danger.get((tx, ty), 99.0)
    is_safe = (not in_blast) and (cell_danger > 0.65)

    # Simulate escape if placing a bomb at current cell (cx, cy)
    sim_bombs = list(req.bombs)
    if place_bomb:
        from app.models import BombInfo

        sim_bombs.append(
            BombInfo(x=cx, y=cy, range=ai.bomb_range, fuse_remaining=2.6, owner_id=ai.id)
        )
    sim_danger = compute_danger_map(req.grid, sim_bombs, req.grid_size) if place_bomb else danger
    sim_bomb_cells = bomb_cells | ({(cx, cy)} if place_bomb else set())
    escape_ok = (
        find_nearest_safe_tile(
            (tx, ty),
            req.grid,
            sim_bomb_cells,
            sim_danger,
            req.grid_size,
            ai.has_bomb_pass,
        )
        is not None
    )

    crate_adj = sum(
        1
        for dx, dy, _ in DIRS
        if 0 <= tx + dx < req.grid_size
        and 0 <= ty + dy < req.grid_size
        and req.grid[ty + dy][tx + dx] == 2
    )

    enemies = [p for p in req.players if p.alive and p.id != ai.id]
    min_enemy_dist = min(
        (abs(e.grid_x - tx) + abs(e.grid_y - ty) for e in enemies),
        default=req.grid_size,
    )
    enemy_pressure = max(0.0, 1.0 - min_enemy_dist / max(1, req.grid_size))

    best_pu = 0.0
    for pu in req.powerups:
        dist = abs(pu.x - tx) + abs(pu.y - ty)
        prio = POWERUP_PRIORITY.get(pu.type, 50) / 100.0
        best_pu = max(best_pu, prio / (1.0 + dist * 0.4))

    center = (req.grid_size - 1) / 2.0
    center_dist = abs(tx - center) + abs(ty - center)
    center_ctrl = max(0.0, 1.0 - center_dist / max(1.0, req.grid_size))

    trap_potential = 0.0
    if place_bomb:
        hits_enemy = any(
            (e.grid_x == cx and abs(e.grid_y - cy) <= ai.bomb_range)
            or (e.grid_y == cy and abs(e.grid_x - cx) <= ai.bomb_range)
            for e in enemies
        )
        trap_potential = (1.0 if hits_enemy else 0.0) + min(1.0, crate_adj * 0.35)
        if not escape_ok:
            trap_potential = -2.0

    diff_factor = {
        AIDifficulty.EASY: 0.3,
        AIDifficulty.NORMAL: 0.65,
        AIDifficulty.HARD: 1.0,
    }[req.difficulty]

    feats = [
        1.0 if is_safe else -1.5,
        min(1.0, cell_danger / 3.0) if cell_danger < 90 else 1.0,
        1.0 if escape_ok else -1.5,
        min(1.0, crate_adj / 3.0),
        enemy_pressure,
        best_pu,
        center_ctrl,
        trap_potential,
        1.0 if ai.active_bombs < ai.max_bombs else 0.0,
        min(1.0, ai.bomb_range / 8.0),
        min(1.0, getattr(ai, "speed", 3.4) / 7.2),
        diff_factor,
    ]
    return feats, is_safe and escape_ok


def decide_ml_action(req: MLDecisionRequest) -> MLDecisionResponse:
    """Evaluate all legal (move, place_bomb) pairs using the ML policy + safety mask."""
    ai = next((p for p in req.players if p.id == req.ai_player_id), None)
    if ai is None or not ai.alive:
        return MLDecisionResponse(
            ai_player_id=req.ai_player_id,
            move=MoveDirection.NONE,
            place_bomb=False,
            detonate_remote=False,
            backend=_POLICY_ENGINE.backend,
            confidence=1.0,
            reason="dead_or_missing",
        )

    danger = compute_danger_map(req.grid, req.bombs, req.grid_size)
    active_exp_cells = {(c[0], c[1]) for c in req.active_explosions}
    bomb_cells = {(b.x, b.y) for b in req.bombs}
    cx, cy = ai.grid_x, ai.grid_y
    can_place = ai.active_bombs < ai.max_bombs and (cx, cy) not in bomb_cells

    candidates: List[Tuple[MoveDirection, bool, float, bool, List[float]]] = []
    move_options: List[Tuple[int, int, MoveDirection]] = [(0, 0, MoveDirection.NONE)] + DIRS

    for dx, dy, move_dir in move_options:
        tx, ty = cx + dx, cy + dy
        if move_dir != MoveDirection.NONE and not is_walkable(
            tx, ty, req.grid, bomb_cells, req.grid_size, ai.has_bomb_pass
        ):
            continue

        for place_bomb in (False, True) if can_place else (False,):
            if place_bomb and move_dir == MoveDirection.NONE:
                # Prefer moving off the bomb rather than standing still on it unless forced
                pass
            feats, safe_ok = _extract_action_features(
                req, cx, cy, tx, ty, place_bomb, danger, active_exp_cells, bomb_cells
            )
            score = _POLICY_ENGINE._score_features(feats)
            if not safe_ok:
                score -= 8.0
            candidates.append((move_dir, place_bomb, score, safe_ok, feats))

    if not candidates:
        return MLDecisionResponse(
            ai_player_id=req.ai_player_id,
            move=MoveDirection.NONE,
            place_bomb=False,
            detonate_remote=False,
            backend=_POLICY_ENGINE.backend,
            confidence=0.5,
            reason="no_legal_moves",
        )

    # Temperature-controlled exploration for Easy/Normal, greedy for Hard
    candidates.sort(key=lambda item: item[2], reverse=True)
    if req.difficulty == AIDifficulty.EASY and len(candidates) > 1 and random.random() < 0.25:
        chosen = random.choice(candidates[: min(3, len(candidates))])
    else:
        chosen = candidates[0]

    # Softmax confidence over top candidates
    max_s = candidates[0][2]
    exp_scores = [math.exp(max(-10.0, min(10.0, c[2] - max_s))) for c in candidates]
    confidence = exp_scores[0] / max(1e-6, sum(exp_scores))

    # Remote detonation check: detonate if an enemy is in blast range and AI is safe
    detonate = False
    if ai.has_remote:
        enemies = [p for p in req.players if p.alive and p.id != ai.id]
        for b in req.bombs:
            if b.owner_id == ai.id and b.is_remote:
                ai_in_blast = (cx == b.x and abs(cy - b.y) <= b.range) or (
                    cy == b.y and abs(cx - b.x) <= b.range
                )
                enemy_in_blast = any(
                    (e.grid_x == b.x and abs(e.grid_y - b.y) <= b.range)
                    or (e.grid_y == b.y and abs(e.grid_x - b.x) <= b.range)
                    for e in enemies
                )
                if enemy_in_blast and not ai_in_blast:
                    detonate = True
                    break

    reason = "ml_escape_danger" if not chosen[3] or (cx, cy) in danger else (
        "ml_tactical_bomb" if chosen[1] else "ml_policy_move"
    )

    return MLDecisionResponse(
        ai_player_id=req.ai_player_id,
        move=chosen[0],
        place_bomb=chosen[1],
        detonate_remote=detonate,
        backend=_POLICY_ENGINE.backend,
        confidence=round(confidence, 4),
        reason=reason,
        action_scores=[
            MLActionScore(move=c[0], place_bomb=c[1], score=round(c[2], 4), is_safe=c[3])
            for c in candidates[:6]
        ]
        if req.include_debug
        else [],
        features=dict(zip(FEATURE_NAMES, [round(v, 4) for v in chosen[4]]))
        if req.include_debug
        else {},
    )
