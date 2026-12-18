"""
Procedural Symmetric Map Generation & Graph Connectivity Validator.

Generates 4-way/horizontal/vertical symmetric Bomberman arenas and validates
via BFS flood-fill that all spawn points are mutually reachable and no
unreachable walkable pockets exist.
"""

import random
from collections import deque
from typing import List, Optional, Set, Tuple

from app.schemas.mapgen import MapValidationReport


def default_spawn_points(grid_size: int) -> List[Tuple[int, int]]:
    return [
        (1, 1),
        (grid_size - 2, 1),
        (1, grid_size - 2),
        (grid_size - 2, grid_size - 2),
    ]


def _safe_spawn_zone(grid_size: int) -> Set[Tuple[int, int]]:
    zone: Set[Tuple[int, int]] = set()
    for sx, sy in default_spawn_points(grid_size):
        for dx, dy in (
            (0, 0),
            (1, 0),
            (-1, 0),
            (0, 1),
            (0, -1),
            (2, 0),
            (-2, 0),
            (0, 2),
            (0, -2),
        ):
            nx, ny = sx + dx, sy + dy
            if 1 <= nx < grid_size - 1 and 1 <= ny < grid_size - 1:
                zone.add((nx, ny))
    return zone


def validate_map_graph(
    grid: List[List[int]],
    grid_size: int,
    spawn_points: Optional[List[Tuple[int, int]]] = None,
) -> MapValidationReport:
    """Validate wall borders, spawn reachability, pocket isolation, and symmetry."""
    spawns = spawn_points or default_spawn_points(grid_size)
    issues: List[str] = []

    if len(grid) != grid_size or any(len(row) != grid_size for row in grid):
        return MapValidationReport(
            is_valid=False,
            all_spawns_connected=False,
            unreachable_walkable_cells=0,
            symmetry_score=0.0,
            crate_count=0,
            wall_count=0,
            walkable_count=0,
            issues=["Grid dimensions do not match grid_size."],
        )

    wall_count = sum(1 for y in range(grid_size) for x in range(grid_size) if grid[y][x] == 1)
    crate_count = sum(1 for y in range(grid_size) for x in range(grid_size) if grid[y][x] == 2)
    walkable_cells = {
        (x, y)
        for y in range(grid_size)
        for x in range(grid_size)
        if grid[y][x] != 1
    }

    # Verify spawn points are open (cell == 0)
    for sx, sy in spawns:
        if not (0 <= sx < grid_size and 0 <= sy < grid_size) or grid[sy][sx] != 0:
            issues.append(f"Spawn ({sx}, {sy}) is blocked or out of bounds.")

    # BFS over all non-wall cells (0 and 2) from first spawn
    visited: Set[Tuple[int, int]] = set()
    start = spawns[0]
    if start in walkable_cells:
        q = deque([start])
        visited.add(start)
        while q:
            cx, cy = q.popleft()
            for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)):
                nx, ny = cx + dx, cy + dy
                if (nx, ny) in walkable_cells and (nx, ny) not in visited:
                    visited.add((nx, ny))
                    q.append((nx, ny))

    all_spawns_connected = all(sp in visited for sp in spawns)
    if not all_spawns_connected:
        issues.append("Not all spawn points are connected in the playable graph.")

    unreachable_count = len(walkable_cells - visited)
    if unreachable_count > 0:
        issues.append(f"Found {unreachable_count} isolated walkable cells.")

    # Symmetry score (4-way rotational/mirror check)
    matches = 0
    total_interior = max(1, (grid_size - 2) * (grid_size - 2))
    for y in range(1, grid_size - 1):
        for x in range(1, grid_size - 1):
            mx = grid_size - 1 - x
            my = grid_size - 1 - y
            if grid[y][x] == grid[my][mx]:
                matches += 1
    symmetry_score = round(matches / total_interior, 4)

    return MapValidationReport(
        is_valid=len(issues) == 0,
        all_spawns_connected=all_spawns_connected,
        unreachable_walkable_cells=unreachable_count,
        symmetry_score=symmetry_score,
        crate_count=crate_count,
        wall_count=wall_count,
        walkable_count=len(walkable_cells),
        issues=issues,
    )


def generate_symmetric_map(
    grid_size: int = 15,
    crate_density: float = 0.48,
    symmetry: str = "quad",
    rng: Optional[random.Random] = None,
) -> Tuple[List[List[int]], List[Tuple[int, int]]]:
    """Generate a symmetric Bomberman grid (0=floor, 1=wall, 2=crate)."""
    rand = rng or random.Random()
    grid = [[0 for _ in range(grid_size)] for _ in range(grid_size)]

    for y in range(grid_size):
        for x in range(grid_size):
            if x == 0 or y == 0 or x == grid_size - 1 or y == grid_size - 1 or (x % 2 == 0 and y % 2 == 0):
                grid[y][x] = 1

    safe_zone = _safe_spawn_zone(grid_size)
    half_x = (grid_size + 1) // 2
    half_y = (grid_size + 1) // 2

    for y in range(1, half_y if symmetry in ("quad", "horizontal") else grid_size - 1):
        for x in range(1, half_x if symmetry in ("quad", "vertical") else grid_size - 1):
            if grid[y][x] != 0:
                continue
            place_crate = rand.random() < crate_density
            coords = [(x, y)]
            if symmetry in ("quad", "vertical"):
                coords.append((grid_size - 1 - x, y))
            if symmetry in ("quad", "horizontal"):
                coords.append((x, grid_size - 1 - y))
            if symmetry == "quad":
                coords.append((grid_size - 1 - x, grid_size - 1 - y))

            for cx, cy in coords:
                if (cx, cy) not in safe_zone and grid[cy][cx] == 0:
                    grid[cy][cx] = 2 if place_crate else 0

    return grid, default_spawn_points(grid_size)
