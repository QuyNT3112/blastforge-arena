"""
Matchmaking (MMR / Elo) & Loadout Recommendation Service.

Implements pairwise multi-player Elo rating updates, greedy balanced lobby
assignment, and playstyle-driven item/cosmetic recommendations.
"""

from typing import List

from app.schemas.matchmaking import (
    BalancedLobby,
    LoadoutRecommendationResponse,
    MatchmakingBalanceRequest,
    MatchmakingBalanceResponse,
    RatingUpdateRequest,
    RatingUpdateResult,
    PlayerPlaystyleStats,
)


def _get_tier(mmr: float) -> str:
    if mmr >= 1800:
        return "Grandmaster"
    if mmr >= 1500:
        return "Diamond"
    if mmr >= 1250:
        return "Gold"
    if mmr >= 1000:
        return "Silver"
    return "Bronze"


def compute_multiplayer_elo(req: RatingUpdateRequest) -> List[RatingUpdateResult]:
    """Update MMR for all participants using pairwise expected-score Elo."""
    outcomes = req.outcomes
    n = len(outcomes)
    results: List[RatingUpdateResult] = []

    for p in outcomes:
        k_factor = 40.0 if p.matches_played < 15 else 24.0
        total_delta = 0.0

        for opp in outcomes:
            if opp.player_id == p.player_id:
                continue
            expected = 1.0 / (1.0 + 10.0 ** ((opp.mmr - p.mmr) / 400.0))
            if p.rank < opp.rank:
                actual = 1.0
            elif p.rank == opp.rank:
                actual = 0.5
            else:
                actual = 0.0
            total_delta += k_factor * (actual - expected) / max(1, n - 1)

        # Small performance bonus for eliminations
        total_delta += min(6.0, p.eliminations * 1.2)
        new_mmr = max(100.0, round(p.mmr + total_delta, 1))
        results.append(
            RatingUpdateResult(
                player_id=p.player_id,
                old_mmr=round(p.mmr, 1),
                new_mmr=new_mmr,
                delta=round(new_mmr - p.mmr, 1),
                tier=_get_tier(new_mmr),
            )
        )

    return results


def balance_lobbies(req: MatchmakingBalanceRequest) -> MatchmakingBalanceResponse:
    """Sort players by MMR and form skill-matched lobbies of `lobby_size`."""
    sorted_players = sorted(req.players, key=lambda p: p.mmr, reverse=True)
    lobbies: List[BalancedLobby] = []
    idx = 0
    lobby_index = 0

    while idx + req.lobby_size <= len(sorted_players):
        group = sorted_players[idx : idx + req.lobby_size]
        mmrs = [p.mmr for p in group]
        lobbies.append(
            BalancedLobby(
                lobby_index=lobby_index,
                player_ids=[p.player_id for p in group],
                avg_mmr=round(sum(mmrs) / len(mmrs), 1),
                mmr_spread=round(max(mmrs) - min(mmrs), 1),
            )
        )
        idx += req.lobby_size
        lobby_index += 1

    unassigned = [p.player_id for p in sorted_players[idx:]]
    return MatchmakingBalanceResponse(lobbies=lobbies, unassigned_player_ids=unassigned)


def recommend_loadout(stats: PlayerPlaystyleStats) -> LoadoutRecommendationResponse:
    """Classify playstyle archetype and suggest optimal item priority & cosmetics."""
    if stats.avg_eliminations >= 2.2:
        archetype = "Aggressive Rusher"
        priority = ["speed_up", "fire_up", "bomb_kick", "bomb_up", "shield"]
        bomb_skin = "bomb_crystal"
        character = "char_pyro"
        tips = [
            "Prioritize speed_up early to cut off opponent escape lanes.",
            "Combine bomb_kick with fire_up to snipe enemies across corridors.",
        ]
    elif stats.avg_crates_destroyed >= 12.0:
        archetype = "Map Controller"
        priority = ["bomb_up", "fire_up", "remote_bomb", "bomb_pass", "speed_up"]
        bomb_skin = "bomb_pumpkin"
        character = "char_engineer"
        tips = [
            "Clear central crates fast to monopolize remote_bomb and fire_up.",
            "Use bomb_pass to weave safely through dense bomb chains.",
        ]
    else:
        archetype = "Tactical Survivor"
        priority = ["shield", "extra_life", "fire_suit", "speed_up", "bomb_up"]
        bomb_skin = "bomb_classic"
        character = "char_knight"
        tips = [
            "Hold shield or fire_suit before contesting late-game center zones.",
            "Keep at least 2 escape routes open before placing your first bomb.",
        ]

    return LoadoutRecommendationResponse(
        player_id=stats.player_id,
        playstyle_archetype=archetype,
        recommended_powerup_priority=priority,
        recommended_bomb_skin=bomb_skin,
        recommended_character=character,
        coaching_tips=tips,
    )
