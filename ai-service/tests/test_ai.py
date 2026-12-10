from fastapi.testclient import TestClient
from app.main import app


client = TestClient(app)


def make_empty_grid(size: int = 15):
    grid = [[0 for _ in range(size)] for _ in range(size)]
    for y in range(size):
        for x in range(size):
            if x == 0 or y == 0 or x == size - 1 or y == size - 1 or (x % 2 == 0 and y % 2 == 0):
                grid[y][x] = 1
    return grid


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_ai_escapes_bomb_danger():
    grid = make_empty_grid()
    payload = {
        "grid_size": 15,
        "grid": grid,
        "bombs": [{"x": 1, "y": 1, "range": 2, "fuse_remaining": 1.5, "owner_id": "ai1"}],
        "powerups": [],
        "players": [
            {"id": "ai1", "x": 1.0, "y": 1.0, "grid_x": 1, "grid_y": 1, "alive": True},
            {"id": "p1", "x": 13.0, "y": 13.0, "grid_x": 13, "grid_y": 13, "alive": True},
        ],
        "ai_player_id": "ai1",
        "difficulty": "hard",
    }
    res = client.post("/decide", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert data["move"] in ("right", "down")
    assert data["reason"] == "escape_danger"


def test_ai_batch_decisions():
    grid = make_empty_grid()
    grid[1][2] = 2  # Crate next to ai1
    payload = {
        "grid_size": 15,
        "grid": grid,
        "bombs": [],
        "powerups": [{"x": 3, "y": 1, "type": "fire_up"}],
        "players": [
            {"id": "ai1", "x": 1.0, "y": 1.0, "grid_x": 1, "grid_y": 1, "alive": True},
            {"id": "ai2", "x": 13.0, "y": 1.0, "grid_x": 13, "grid_y": 1, "alive": True},
        ],
        "ai_targets": [["ai1", "hard"], ["ai2", "normal"]],
    }
    res = client.post("/decide-batch", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert len(data) == 2
    assert data[0]["ai_player_id"] == "ai1"
    assert data[1]["ai_player_id"] == "ai2"
