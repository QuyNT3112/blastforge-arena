from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def make_empty_grid(size: int = 13):
    grid = [[0 for _ in range(size)] for _ in range(size)]
    for y in range(size):
        for x in range(size):
            if x == 0 or y == 0 or x == size - 1 or y == size - 1 or (x % 2 == 0 and y % 2 == 0):
                grid[y][x] = 1
    return grid


def test_ml_policy_info_and_escape():
    info = client.get("/ai/ml/model-info")
    assert info.status_code == 200
    assert info.json()["backend"] == "builtin_mlp"
    assert info.json()["feature_dim"] == 12

    grid = make_empty_grid(13)
    res = client.post(
        "/ai/ml/decide",
        json={
            "grid_size": 13,
            "grid": grid,
            "bombs": [{"x": 1, "y": 1, "range": 2, "fuse_remaining": 1.2, "owner_id": "ai1"}],
            "powerups": [],
            "players": [
                {"id": "ai1", "x": 1.0, "y": 1.0, "grid_x": 1, "grid_y": 1, "alive": True},
                {"id": "p1", "x": 11.0, "y": 11.0, "grid_x": 11, "grid_y": 11, "alive": True},
            ],
            "ai_player_id": "ai1",
            "difficulty": "hard",
            "include_debug": True,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["move"] in ("right", "down")
    assert len(data["action_scores"]) > 0
    assert "is_safe_cell" in data["features"]


def test_anti_cheat_detects_speed_and_illegal_bombs():
    res = client.post(
        "/analytics/anti-cheat",
        json={
            "match_id": "m-1",
            "grid_size": 13,
            "samples": [
                {"player_id": "p1", "timestamp": 1.0, "x": 1.0, "y": 1.0, "speed_stat": 3.4},
                {"player_id": "p1", "timestamp": 1.2, "x": 8.0, "y": 1.0, "speed_stat": 3.4, "active_bombs": 3, "max_bombs": 1},
                {"player_id": "p2", "timestamp": 1.0, "x": 11.0, "y": 11.0, "speed_stat": 3.4},
                {"player_id": "p2", "timestamp": 1.2, "x": 11.5, "y": 11.0, "speed_stat": 3.4},
            ],
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_clean"] is False
    assert data["summary"]["teleport"] >= 1
    assert data["summary"]["illegal_bomb_count"] == 1
    assert data["risk_score"] > 0


def test_heatmap_generation():
    res = client.post(
        "/analytics/heatmap",
        json={
            "match_id": "m-1",
            "grid_size": 9,
            "events": [
                {"x": 4, "y": 4, "event_type": "explosion", "weight": 2.0},
                {"x": 4, "y": 4, "event_type": "elimination", "weight": 3.0},
                {"x": 2, "y": 2, "event_type": "bomb", "weight": 1.0},
            ],
            "normalize": True,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["max_intensity"] == 5.0
    assert data["matrix"][4][4] == 1.0
    assert data["top_hotspots"][0] == {"x": 4, "y": 4, "intensity": 1.0}


def test_headless_simulation_batch():
    res = client.post(
        "/simulation/run",
        json={
            "num_matches": 6,
            "grid_size": 11,
            "max_ticks_per_match": 80,
            "seed": 123,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["matches_simulated"] == 6
    assert data["avg_duration_ticks"] > 0
    assert len(data["recommendations"]) >= 1


def test_matchmaking_elo_balance_and_recommend():
    rate_res = client.post(
        "/matchmaking/rate",
        json={
            "outcomes": [
                {"player_id": "a", "mmr": 1000, "matches_played": 5, "rank": 1, "eliminations": 2},
                {"player_id": "b", "mmr": 1000, "matches_played": 20, "rank": 2, "eliminations": 0},
            ]
        },
    )
    assert rate_res.status_code == 200
    rated = rate_res.json()
    assert rated[0]["delta"] > 0
    assert rated[1]["delta"] < 0

    bal_res = client.post(
        "/matchmaking/balance",
        json={
            "lobby_size": 2,
            "players": [
                {"player_id": "p1", "mmr": 1600},
                {"player_id": "p2", "mmr": 1000},
                {"player_id": "p3", "mmr": 1580},
                {"player_id": "p4", "mmr": 1020},
                {"player_id": "p5", "mmr": 900},
            ],
        },
    )
    assert bal_res.status_code == 200
    bal = bal_res.json()
    assert len(bal["lobbies"]) == 2
    assert bal["lobbies"][0]["mmr_spread"] <= 50
    assert bal["unassigned_player_ids"] == ["p5"]

    rec_res = client.post(
        "/matchmaking/recommend",
        json={
            "player_id": "p1",
            "mmr": 1450,
            "avg_eliminations": 2.8,
            "avg_survival_seconds": 75,
            "avg_crates_destroyed": 10,
        },
    )
    assert rec_res.status_code == 200
    assert rec_res.json()["playstyle_archetype"] == "Aggressive Rusher"


def test_map_generate_and_validate():
    gen_res = client.post(
        "/maps/generate",
        json={"grid_size": 15, "crate_density": 0.45, "symmetry": "quad", "seed": 7},
    )
    assert gen_res.status_code == 200
    gen = gen_res.json()
    assert gen["validation"]["is_valid"] is True
    assert gen["validation"]["all_spawns_connected"] is True
    assert gen["validation"]["symmetry_score"] == 1.0

    # Break connectivity around spawn (13, 13)
    broken_grid = gen["grid"]
    broken_grid[12][13] = 1
    broken_grid[13][12] = 1
    val_res = client.post(
        "/maps/validate",
        json={"grid_size": 15, "grid": broken_grid},
    )
    assert val_res.status_code == 200
    val = val_res.json()
    assert val["is_valid"] is False
    assert val["all_spawns_connected"] is False
