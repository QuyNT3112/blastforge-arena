from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _login(identifier: str, password: str) -> dict:
    res = client.post("/api/auth/login", json={"identifier": identifier, "password": password})
    assert res.status_code == 200
    return res.json()


def test_auth_login_refresh_and_me():
    login_data = _login("player1", "Player123!")
    token = login_data["accessToken"]
    refresh = login_data["refreshToken"]

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    assert me_res.json()["user"]["username"] == "player1"
    assert me_res.json()["wallets"]["COINS"] >= 0

    ref_res = client.post("/api/auth/refresh", json={"refreshToken": refresh})
    assert ref_res.status_code == 200
    assert "accessToken" in ref_res.json()


def test_shop_catalog_purchase_and_equip():
    token = _login("player2", "Player123!")["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}

    cat = client.get("/api/shop/catalog", headers=headers)
    assert cat.status_code == 200
    assert len(cat.json()["products"]) >= 1

    buy = client.post(
        "/api/shop/purchase",
        headers=headers,
        json={"productId": "prod-char-frost", "idempotencyKey": "test-buy-frost-1"},
    )
    assert buy.status_code == 200
    assert buy.json()["wallets"]["COINS"] == 750

    eq = client.post("/api/shop/equip", headers=headers, json={"itemId": "item-char-frost"})
    assert eq.status_code == 200
    assert eq.json()["equipment"]["characterKey"] == "char_frost_cub"


def test_progression_overview_daily_and_leaderboard():
    token = _login("player2", "Player123!")["accessToken"]
    headers = {"Authorization": f"Bearer {token}"}

    ov = client.get("/api/progression/overview", headers=headers)
    assert ov.status_code == 200
    assert "battlePass" in ov.json()

    daily = client.post("/api/progression/daily-login/claim", headers=headers)
    assert daily.status_code == 200
    assert daily.json()["streak"] >= 1

    lb = client.get("/api/progression/leaderboard")
    assert lb.status_code == 200
    assert len(lb.json()["leaderboard"]) >= 3


def test_social_friends_and_admin_controls():
    p1_token = _login("player1", "Player123!")["accessToken"]
    p2_token = _login("player2", "Player123!")["accessToken"]
    admin_token = _login("admin1", "Admin123!")["accessToken"]

    req = client.post(
        "/api/social/friends/request",
        headers={"Authorization": f"Bearer {p1_token}"},
        json={"targetUserId": "user-player2"},
    )
    assert req.status_code == 200
    fid = req.json()["friendship"]["id"]

    resp = client.post(
        "/api/social/friends/respond",
        headers={"Authorization": f"Bearer {p2_token}"},
        json={"friendshipId": fid, "action": "accept"},
    )
    assert resp.status_code == 200
    assert resp.json()["friendship"]["status"] == "accepted"

    ov = client.get("/api/admin/overview", headers={"Authorization": f"Bearer {admin_token}"})
    assert ov.status_code == 200
    assert ov.json()["totalUsers"] >= 3

    sim = client.post(
        "/api/admin/simulate",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={"num_matches": 4, "grid_size": 11, "max_ticks_per_match": 60, "seed": 9},
    )
    assert sim.status_code == 200
    assert sim.json()["matches_simulated"] == 4
