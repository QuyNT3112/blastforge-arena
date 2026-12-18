import heapq
import random
from collections import deque
from typing import Dict, List, Optional, Set, Tuple

from .models import (
    AIDecisionRequest,
    AIDecisionResponse,
    AIDifficulty,
    BombInfo,
    MoveDirection,
    PlayerInfo,
)

DIRS: List[Tuple[int, int, MoveDirection]] = [
    (0, -1, MoveDirection.UP),
    (0, 1, MoveDirection.DOWN),
    (-1, 0, MoveDirection.LEFT),
    (1, 0, MoveDirection.RIGHT),
]

POWERUP_PRIORITY: Dict[str, int] = {
    "extra_life": 100,
    "shield": 90,
    "fire_up": 85,
    "bomb_up": 85,
    "speed_up": 80,
    "remote_bomb": 70,
    "bomb_kick": 65,
    "fire_suit": 60,
    "bomb_pass": 55,
    "slow": 10,
}


def compute_danger_map(
    grid: List[List[int]],
    bombs: List[BombInfo],
    grid_size: int,
) -> Dict[Tuple[int, int], float]:
    """
    Returns a map of (x, y) -> minimum seconds until explosion reaches that cell.
    Models chain reactions between bombs.
    """
    bomb_positions: Dict[Tuple[int, int], BombInfo] = {(b.x, b.y): b for b in bombs}
    effective_fuse: Dict[Tuple[int, int], float] = {
        (b.x, b.y): b.fuse_remaining for b in bombs
    }

    # Propagate chain-reaction minimum fuse times
    changed = True
    while changed:
        changed = False
        for bx, by in list(bomb_positions.keys()):
            b = bomb_positions[(bx, by)]
            t = effective_fuse[(bx, by)]
            for dx, dy, _ in DIRS:
                for step in range(1, b.range + 1):
                    nx, ny = bx + dx * step, by + dy * step
                    if not (0 <= nx < grid_size and 0 <= ny < grid_size):
                        break
                    cell = grid[ny][nx]
                    if cell == 1:  # Indestructible wall stops blast
                        break
                    if (nx, ny) in effective_fuse and t < effective_fuse[(nx, ny)]:
                        effective_fuse[(nx, ny)] = t
                        changed = True
                    if cell == 2:  # Destructible crate absorbs blast
                        break

    danger: Dict[Tuple[int, int], float] = {}
    for (bx, by), b in bomb_positions.items():
        t = effective_fuse[(bx, by)]
        danger[(bx, by)] = min(danger.get((bx, by), float("inf")), t)
        for dx, dy, _ in DIRS:
            for step in range(1, b.range + 1):
                nx, ny = bx + dx * step, by + dy * step
                if not (0 <= nx < grid_size and 0 <= ny < grid_size):
                    break
                cell = grid[ny][nx]
                if cell == 1:
                    break
                danger[(nx, ny)] = min(danger.get((nx, ny), float("inf")), t)
                if cell == 2:
                    break
    return danger


def is_walkable(
    x: int,
    y: int,
    grid: List[List[int]],
    bomb_set: Set[Tuple[int, int]],
    grid_size: int,
    has_bomb_pass: bool = False,
) -> bool:
    if not (0 <= x < grid_size and 0 <= y < grid_size):
        return False
    if grid[y][x] != 0:
        return False
    if not has_bomb_pass and (x, y) in bomb_set:
        return False
    return True


def find_nearest_safe_tile(
    start: Tuple[int, int],
    grid: List[List[int]],
    bomb_set: Set[Tuple[int, int]],
    danger: Dict[Tuple[int, int], float],
    grid_size: int,
    has_bomb_pass: bool = False,
) -> Optional[List[Tuple[int, int]]]:
    """BFS to nearest tile not in danger."""
    if start not in danger:
        return [start]

    queue = deque([(start, [start])])
    visited = {start}
    while queue:
        (cx, cy), path = queue.popleft()
        for dx, dy, _ in DIRS:
            nx, ny = cx + dx, cy + dy
            if (nx, ny) in visited:
                continue
            if not is_walkable(nx, ny, grid, bomb_set, grid_size, has_bomb_pass):
                continue
            # Avoid stepping into a tile that explodes before we can pass through
            new_path = path + [(nx, ny)]
            if (nx, ny) not in danger:
                return new_path
            if danger[(nx, ny)] > len(new_path) * 0.32:
                visited.add((nx, ny))
                queue.append(((nx, ny), new_path))
    return None


def astar_path(
    start: Tuple[int, int],
    goal: Tuple[int, int],
    grid: List[List[int]],
    bomb_set: Set[Tuple[int, int]],
    danger: Dict[Tuple[int, int], float],
    grid_size: int,
    has_bomb_pass: bool = False,
    avoid_danger: bool = True,
) -> Optional[List[Tuple[int, int]]]:
    if start == goal:
        return [start]

    def h(a: Tuple[int, int], b: Tuple[int, int]) -> int:
        return abs(a[0] - b[0]) + abs(a[1] - b[1])

    open_heap: List[Tuple[int, int, Tuple[int, int]]] = [(h(start, goal), 0, start)]
    came_from: Dict[Tuple[int, int], Tuple[int, int]] = {}
    g_score: Dict[Tuple[int, int], int] = {start: 0}

    while open_heap:
        _, current_g, current = heapq.heappop(open_heap)
        if current == goal:
            path = [current]
            while current in came_from:
                current = came_from[current]
                path.append(current)
            path.reverse()
            return path

        if current_g > g_score.get(current, 10**9):
            continue

        cx, cy = current
        for dx, dy, _ in DIRS:
            nx, ny = cx + dx, cy + dy
            if not is_walkable(nx, ny, grid, bomb_set, grid_size, has_bomb_pass):
                continue
            if avoid_danger and (nx, ny) in danger and (nx, ny) != goal:
                continue
            tentative_g = current_g + 1
            if tentative_g < g_score.get((nx, ny), 10**9):
                came_from[(nx, ny)] = current
                g_score[(nx, ny)] = tentative_g
                f = tentative_g + h((nx, ny), goal)
                heapq.heappush(open_heap, (f, tentative_g, (nx, ny)))

    return None


def direction_to(src: Tuple[int, int], dst: Tuple[int, int]) -> MoveDirection:
    dx = dst[0] - src[0]
    dy = dst[1] - src[1]
    if dx == 1:
        return MoveDirection.RIGHT
    if dx == -1:
        return MoveDirection.LEFT
    if dy == 1:
        return MoveDirection.DOWN
    if dy == -1:
        return MoveDirection.UP
    return MoveDirection.NONE


def has_adjacent_target(
    pos: Tuple[int, int],
    grid: List[List[int]],
    opponents: List[PlayerInfo],
    bomb_range: int,
    grid_size: int,
) -> Tuple[bool, int]:
    """Returns (worth_bombing, score) if a bomb here hits crates or opponents."""
    score = 0
    px, py = pos
    opp_cells = {(o.grid_x, o.grid_y) for o in opponents if o.alive}

    for dx, dy, _ in DIRS:
        for step in range(1, bomb_range + 1):
            nx, ny = px + dx * step, py + dy * step
            if not (0 <= nx < grid_size and 0 <= ny < grid_size):
                break
            if grid[ny][nx] == 1:
                break
            if (nx, ny) in opp_cells:
                score += 50
            if grid[ny][nx] == 2:
                score += 15
                break
    return score > 0, score


def decide_ai_action(req: AIDecisionRequest) -> AIDecisionResponse:
    me = next((p for p in req.players if p.id == req.ai_player_id), None)
    if me is None or not me.alive:
        return AIDecisionResponse(
            ai_player_id=req.ai_player_id,
            move=MoveDirection.NONE,
            reason="eliminated_or_missing",
        )

    pos = (me.grid_x, me.grid_y)
    bomb_set = {(b.x, b.y) for b in req.bombs}
    danger = compute_danger_map(req.grid, req.bombs, req.grid_size)
    for ex, ey in req.active_explosions:
        danger[(ex, ey)] = 0.0
    opponents = [p for p in req.players if p.id != me.id and p.alive]

    # Check if AI has an active remote bomb that can hit an opponent safely
    if me.has_remote:
        for b in req.bombs:
            if b.owner_id == me.id and b.is_remote:
                blast = compute_danger_map(req.grid, [b], req.grid_size)
                if pos not in blast:
                    for opp in opponents:
                        if (opp.grid_x, opp.grid_y) in blast:
                            return AIDecisionResponse(
                                ai_player_id=me.id,
                                move=MoveDirection.NONE,
                                detonate_remote=True,
                                reason="remote_detonate_opponent",
                            )

    # 1. Immediate survival: if standing in danger, escape to nearest safe tile
    if pos in danger:
        escape_path = find_nearest_safe_tile(
            pos, req.grid, bomb_set, danger, req.grid_size, me.has_bomb_pass
        )
        if escape_path and len(escape_path) > 1:
            return AIDecisionResponse(
                ai_player_id=me.id,
                move=direction_to(pos, escape_path[1]),
                reason="escape_danger",
            )
        # Fallback: pick any walkable neighbor with longest fuse time
        best_dir = MoveDirection.NONE
        best_fuse = danger.get(pos, 0.0)
        for dx, dy, d in DIRS:
            nx, ny = pos[0] + dx, pos[1] + dy
            if is_walkable(nx, ny, req.grid, bomb_set, req.grid_size, me.has_bomb_pass):
                t = danger.get((nx, ny), 999.0)
                if t > best_fuse:
                    best_fuse = t
                    best_dir = d
        return AIDecisionResponse(
            ai_player_id=me.id, move=best_dir, reason="emergency_evade"
        )

    # Easy AI: simpler behavior with occasional random safe moves
    if req.difficulty == AIDifficulty.EASY:
        if random.random() < 0.2:
            safe_moves = [
                d
                for dx, dy, d in DIRS
                if is_walkable(
                    pos[0] + dx, pos[1] + dy, req.grid, bomb_set, req.grid_size, me.has_bomb_pass
                )
                and (pos[0] + dx, pos[1] + dy) not in danger
            ]
            if safe_moves:
                return AIDecisionResponse(
                    ai_player_id=me.id,
                    move=random.choice(safe_moves),
                    reason="easy_wander",
                )

    # 2. Evaluate placing a bomb at current position
    can_place = me.active_bombs < me.max_bombs and pos not in bomb_set
    if can_place:
        worth, score = has_adjacent_target(
            pos, req.grid, opponents, me.bomb_range, req.grid_size
        )
        if worth:
            # Hard & Normal verify an escape route exists before placing a bomb
            if req.difficulty in (AIDifficulty.NORMAL, AIDifficulty.HARD):
                sim_bomb = BombInfo(
                    x=pos[0],
                    y=pos[1],
                    range=me.bomb_range,
                    fuse_remaining=2.5,
                    owner_id=me.id,
                )
                sim_danger = compute_danger_map(
                    req.grid, req.bombs + [sim_bomb], req.grid_size
                )
                sim_bombs = bomb_set | {pos}
                escape = find_nearest_safe_tile(
                    pos, req.grid, sim_bombs, sim_danger, req.grid_size, me.has_bomb_pass
                )
                if escape and 1 < len(escape) <= 5:
                    # Hard AI prefers higher-value targets or trapping opponents
                    if req.difficulty == AIDifficulty.NORMAL or score >= 15:
                        return AIDecisionResponse(
                            ai_player_id=me.id,
                            move=direction_to(pos, escape[1]),
                            place_bomb=True,
                            reason="tactical_bomb_and_retreat",
                        )
            elif random.random() < 0.5:
                sim_bomb = BombInfo(
                    x=pos[0],
                    y=pos[1],
                    range=me.bomb_range,
                    fuse_remaining=2.5,
                    owner_id=me.id,
                )
                sim_danger = compute_danger_map(
                    req.grid, req.bombs + [sim_bomb], req.grid_size
                )
                sim_bombs = bomb_set | {pos}
                escape = find_nearest_safe_tile(
                    pos, req.grid, sim_bombs, sim_danger, req.grid_size, me.has_bomb_pass
                )
                if escape and 1 < len(escape) <= 5:
                    return AIDecisionResponse(
                        ai_player_id=me.id,
                        move=direction_to(pos, escape[1]),
                        place_bomb=True,
                        reason="easy_place_bomb",
                    )

    # 3. Seek valuable power-ups (Normal & Hard)
    if req.difficulty != AIDifficulty.EASY and req.powerups:
        best_pu_path: Optional[List[Tuple[int, int]]] = None
        best_pu_score = -1.0
        for pu in req.powerups:
            if (pu.x, pu.y) in danger:
                continue
            path = astar_path(
                pos,
                (pu.x, pu.y),
                req.grid,
                bomb_set,
                danger,
                req.grid_size,
                me.has_bomb_pass,
                avoid_danger=True,
            )
            if path and len(path) > 1:
                weight = POWERUP_PRIORITY.get(pu.type, 50)
                pu_score = weight / len(path)
                if pu_score > best_pu_score:
                    best_pu_score = pu_score
                    best_pu_path = path
        if best_pu_path:
            return AIDecisionResponse(
                ai_player_id=me.id,
                move=direction_to(pos, best_pu_path[1]),
                reason="seek_powerup",
            )

    # 4. Hunt nearest opponent or move toward destructible crates
    targets: List[Tuple[int, int]] = [(o.grid_x, o.grid_y) for o in opponents]
    if not targets or req.difficulty == AIDifficulty.NORMAL:
        # Also consider adjacent tiles to crates
        for y in range(req.grid_size):
            for x in range(req.grid_size):
                if req.grid[y][x] == 2:
                    for dx, dy, _ in DIRS:
                        nx, ny = x + dx, y + dy
                        if is_walkable(nx, ny, req.grid, bomb_set, req.grid_size, me.has_bomb_pass):
                            targets.append((nx, ny))

    best_path: Optional[List[Tuple[int, int]]] = None
    for target in targets[:12]:
        path = astar_path(
            pos,
            target,
            req.grid,
            bomb_set,
            danger,
            req.grid_size,
            me.has_bomb_pass,
            avoid_danger=True,
        )
        if path and len(path) > 1:
            if best_path is None or len(path) < len(best_path):
                best_path = path

    if best_path:
        return AIDecisionResponse(
            ai_player_id=me.id,
            move=direction_to(pos, best_path[1]),
            reason="advance_to_target",
        )

    # 5. Safe fallback movement
    safe_dirs = [
        d
        for dx, dy, d in DIRS
        if is_walkable(
            pos[0] + dx, pos[1] + dy, req.grid, bomb_set, req.grid_size, me.has_bomb_pass
        )
        and (pos[0] + dx, pos[1] + dy) not in danger
    ]
    if safe_dirs:
        return AIDecisionResponse(
            ai_player_id=me.id,
            move=random.choice(safe_dirs),
            reason="patrol_safe",
        )

    return AIDecisionResponse(
        ai_player_id=me.id, move=MoveDirection.NONE, reason="hold_position"
    )
