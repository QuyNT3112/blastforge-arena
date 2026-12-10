-- ============================================================================
-- BLASTFORGE ARENA - PRODUCTION POSTGRESQL SCHEMA
-- Modules A through K + Administration & LiveOps Audit Logs
-- All timestamps stored in UTC (TIMESTAMPTZ). Monetary values in BIGINT minor units.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- MODULE A: AUTHENTICATION AND USERS
-- ============================================================================

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(32) NOT NULL,
    normalized_email VARCHAR(255) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(24) NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'moderator', 'liveops', 'admin', 'superadmin')),
    account_status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended', 'banned', 'pending_verification')),
    email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX uq_users_username_active ON users (LOWER(username)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX uq_users_email_active ON users (LOWER(normalized_email)) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_status ON users (account_status) WHERE deleted_at IS NULL;

CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    refresh_token_hash TEXT NOT NULL,
    device_identifier VARCHAR(128) NOT NULL,
    ip_address INET,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_sessions_user ON user_sessions (user_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX uq_user_sessions_token_hash ON user_sessions (refresh_token_hash);

CREATE TABLE user_profiles (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name VARCHAR(40) NOT NULL,
    bio VARCHAR(280) NOT NULL DEFAULT '',
    avatar_item_id UUID,
    country_code CHAR(2),
    profile_visibility VARCHAR(16) NOT NULL DEFAULT 'public' CHECK (profile_visibility IN ('public', 'friends', 'private')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_settings (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    language VARCHAR(12) NOT NULL DEFAULT 'en',
    sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    music_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    graphics_quality VARCHAR(16) NOT NULL DEFAULT 'high' CHECK (graphics_quality IN ('low', 'medium', 'high', 'ultra')),
    control_preferences JSONB NOT NULL DEFAULT '{"up":"KeyW","down":"KeyS","left":"KeyA","right":"KeyD","bomb":"Space","detonate":"KeyE","emote":"KeyQ"}'::jsonb,
    notification_preferences JSONB NOT NULL DEFAULT '{"friendRequests":true,"matchInvites":true,"dailyRewards":true}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE B: PLAYER STATISTICS AND PROGRESSION
-- ============================================================================

CREATE TABLE player_stats (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    total_matches INTEGER NOT NULL DEFAULT 0 CHECK (total_matches >= 0),
    total_wins INTEGER NOT NULL DEFAULT 0 CHECK (total_wins >= 0),
    total_losses INTEGER NOT NULL DEFAULT 0 CHECK (total_losses >= 0),
    total_draws INTEGER NOT NULL DEFAULT 0 CHECK (total_draws >= 0),
    total_eliminations INTEGER NOT NULL DEFAULT 0 CHECK (total_eliminations >= 0),
    total_blocks_destroyed INTEGER NOT NULL DEFAULT 0 CHECK (total_blocks_destroyed >= 0),
    total_powerups_collected INTEGER NOT NULL DEFAULT 0 CHECK (total_powerups_collected >= 0),
    total_playtime_seconds BIGINT NOT NULL DEFAULT 0 CHECK (total_playtime_seconds >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE player_progression (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    player_level INTEGER NOT NULL DEFAULT 1 CHECK (player_level >= 1),
    total_xp BIGINT NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
    current_season_id UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE xp_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL CHECK (amount > 0),
    source_type VARCHAR(32) NOT NULL,
    source_id VARCHAR(128) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX uq_xp_transactions_idempotency ON xp_transactions (idempotency_key);
CREATE INDEX idx_xp_transactions_user ON xp_transactions (user_id, created_at DESC);

-- ============================================================================
-- MODULE C: CURRENCY AND WALLET LEDGER
-- ============================================================================

CREATE TABLE currency_types (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    currency_code VARCHAR(16) NOT NULL UNIQUE,
    currency_name VARCHAR(48) NOT NULL,
    currency_category VARCHAR(24) NOT NULL CHECK (currency_category IN ('standard', 'premium', 'event')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE player_wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    currency_type_id UUID NOT NULL REFERENCES currency_types(id),
    balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_player_wallet_user_currency UNIQUE (user_id, currency_type_id)
);

CREATE TABLE wallet_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    wallet_id UUID NOT NULL REFERENCES player_wallets(id) ON DELETE RESTRICT,
    transaction_type VARCHAR(24) NOT NULL CHECK (transaction_type IN ('earn', 'spend', 'purchase', 'reward', 'refund', 'compensation', 'adjustment')),
    amount BIGINT NOT NULL CHECK (amount <> 0),
    balance_before BIGINT NOT NULL CHECK (balance_before >= 0),
    balance_after BIGINT NOT NULL CHECK (balance_after >= 0),
    source_type VARCHAR(48) NOT NULL,
    source_id VARCHAR(128) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_wallet_transactions_wallet ON wallet_transactions (wallet_id, created_at DESC);

-- ============================================================================
-- MODULE D: ITEM CATALOG AND SHOP
-- ============================================================================

CREATE TABLE item_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_code VARCHAR(32) NOT NULL UNIQUE,
    category_name VARCHAR(64) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    display_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_code VARCHAR(64) NOT NULL UNIQUE,
    item_name VARCHAR(96) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    item_type VARCHAR(32) NOT NULL CHECK (item_type IN (
        'character', 'character_skin', 'bomb_skin', 'explosion_effect',
        'movement_trail', 'emote', 'victory_animation', 'profile_frame',
        'special_effect', 'arena_decoration'
    )),
    rarity VARCHAR(24) NOT NULL CHECK (rarity IN ('common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'exclusive')),
    item_class VARCHAR(24) NOT NULL DEFAULT 'standard' CHECK (item_class IN ('standard', 'premium', 'pro', 'seasonal', 'event')),
    is_tradeable BOOLEAN NOT NULL DEFAULT FALSE,
    is_stackable BOOLEAN NOT NULL DEFAULT FALSE,
    default_duration_seconds INTEGER CHECK (default_duration_seconds IS NULL OR default_duration_seconds > 0),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE user_profiles
    ADD CONSTRAINT fk_user_profiles_avatar_item FOREIGN KEY (avatar_item_id) REFERENCES items(id) ON DELETE SET NULL;

CREATE TABLE item_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    asset_type VARCHAR(32) NOT NULL,
    procedural_asset_key VARCHAR(96) NOT NULL,
    preview_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_item_assets_item ON item_assets (item_id);

CREATE TABLE shop_products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID REFERENCES items(id) ON DELETE SET NULL,
    product_code VARCHAR(64) NOT NULL UNIQUE,
    product_name VARCHAR(96) NOT NULL,
    product_description TEXT NOT NULL DEFAULT '',
    product_type VARCHAR(24) NOT NULL CHECK (product_type IN ('single_item', 'bundle', 'battle_pass')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_new BOOLEAN NOT NULL DEFAULT FALSE,
    is_limited BOOLEAN NOT NULL DEFAULT FALSE,
    available_from TIMESTAMPTZ,
    available_until TIMESTAMPTZ,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shop_prices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
    currency_type_id UUID NOT NULL REFERENCES currency_types(id),
    price_amount BIGINT NOT NULL CHECK (price_amount >= 0),
    original_price_amount BIGINT CHECK (original_price_amount IS NULL OR original_price_amount >= price_amount),
    valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    valid_until TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX idx_shop_prices_product ON shop_prices (product_id) WHERE is_active = TRUE;

CREATE TABLE shop_bundles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL UNIQUE REFERENCES shop_products(id) ON DELETE CASCADE,
    bundle_name VARCHAR(96) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shop_bundle_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bundle_id UUID NOT NULL REFERENCES shop_bundles(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    CONSTRAINT uq_bundle_item UNIQUE (bundle_id, item_id)
);

CREATE TABLE shop_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_code VARCHAR(32) NOT NULL UNIQUE,
    category_name VARCHAR(64) NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE shop_product_categories (
    product_id UUID NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES shop_categories(id) ON DELETE CASCADE,
    PRIMARY KEY (product_id, category_id)
);

-- ============================================================================
-- MODULE E: INVENTORY AND EQUIPMENT
-- ============================================================================

CREATE TABLE player_inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    ownership_type VARCHAR(24) NOT NULL CHECK (ownership_type IN ('permanent', 'timed', 'event', 'reward', 'bundle', 'starter')),
    acquired_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    source_type VARCHAR(48) NOT NULL,
    source_id VARCHAR(128) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_player_inventory_user ON player_inventory (user_id, item_id);

CREATE TABLE player_equipment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    equipment_slot VARCHAR(32) NOT NULL CHECK (equipment_slot IN (
        'character', 'character_skin', 'bomb_skin', 'explosion_effect',
        'movement_trail', 'victory_animation', 'emote', 'profile_frame'
    )),
    inventory_item_id UUID NOT NULL REFERENCES player_inventory(id) ON DELETE CASCADE,
    equipped_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_player_equipment_slot UNIQUE (user_id, equipment_slot)
);

CREATE TABLE player_loadouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    loadout_name VARCHAR(48) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE player_loadout_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loadout_id UUID NOT NULL REFERENCES player_loadouts(id) ON DELETE CASCADE,
    equipment_slot VARCHAR(32) NOT NULL,
    inventory_item_id UUID NOT NULL REFERENCES player_inventory(id) ON DELETE CASCADE,
    CONSTRAINT uq_loadout_slot UNIQUE (loadout_id, equipment_slot)
);

-- ============================================================================
-- MODULE F: PURCHASES AND PAYMENT RECORDS
-- ============================================================================

CREATE TABLE purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    purchase_reference VARCHAR(64) NOT NULL UNIQUE,
    purchase_status VARCHAR(24) NOT NULL CHECK (purchase_status IN ('pending', 'completed', 'failed', 'refunded')),
    total_amount BIGINT NOT NULL CHECK (total_amount >= 0),
    currency_type_id UUID NOT NULL REFERENCES currency_types(id),
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_purchases_user ON purchases (user_id, created_at DESC);

CREATE TABLE purchase_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES shop_products(id),
    item_id UUID REFERENCES items(id),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price_snapshot BIGINT NOT NULL CHECK (unit_price_snapshot >= 0),
    item_name_snapshot VARCHAR(96) NOT NULL,
    metadata_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    payment_provider VARCHAR(32) NOT NULL,
    provider_order_reference VARCHAR(128) NOT NULL,
    amount BIGINT NOT NULL CHECK (amount > 0),
    currency_code CHAR(3) NOT NULL,
    payment_status VARCHAR(24) NOT NULL CHECK (payment_status IN ('created', 'pending', 'succeeded', 'failed', 'refunded')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_payment_provider_order UNIQUE (payment_provider, provider_order_reference)
);

CREATE TABLE payment_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_provider VARCHAR(32) NOT NULL,
    provider_event_id VARCHAR(128) NOT NULL,
    event_type VARCHAR(64) NOT NULL,
    processing_status VARCHAR(24) NOT NULL CHECK (processing_status IN ('received', 'processed', 'ignored', 'failed')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    CONSTRAINT uq_webhook_provider_event UNIQUE (payment_provider, provider_event_id)
);

CREATE TABLE refund_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id),
    refund_reference VARCHAR(64) NOT NULL UNIQUE,
    amount BIGINT NOT NULL CHECK (amount > 0),
    refund_status VARCHAR(24) NOT NULL CHECK (refund_status IN ('pending', 'completed', 'rejected')),
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE G: MISSIONS, ACHIEVEMENTS AND REWARDS
-- ============================================================================

CREATE TABLE mission_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mission_code VARCHAR(64) NOT NULL UNIQUE,
    mission_name VARCHAR(96) NOT NULL,
    description TEXT NOT NULL,
    mission_type VARCHAR(32) NOT NULL,
    target_value INTEGER NOT NULL CHECK (target_value > 0),
    reset_period VARCHAR(16) NOT NULL CHECK (reset_period IN ('daily', 'weekly', 'seasonal', 'event', 'once')),
    reward_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    available_from TIMESTAMPTZ,
    available_until TIMESTAMPTZ
);

CREATE TABLE player_missions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_definition_id UUID NOT NULL REFERENCES mission_definitions(id) ON DELETE CASCADE,
    progress_value INTEGER NOT NULL DEFAULT 0 CHECK (progress_value >= 0),
    mission_status VARCHAR(24) NOT NULL DEFAULT 'in_progress' CHECK (mission_status IN ('in_progress', 'completed', 'claimed', 'expired')),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    claimed_at TIMESTAMPTZ
);

CREATE INDEX idx_player_missions_user ON player_missions (user_id, mission_status);

CREATE TABLE achievement_definitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    achievement_code VARCHAR(64) NOT NULL UNIQUE,
    achievement_name VARCHAR(96) NOT NULL,
    description TEXT NOT NULL,
    target_value INTEGER NOT NULL CHECK (target_value > 0),
    reward_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE player_achievements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement_definition_id UUID NOT NULL REFERENCES achievement_definitions(id) ON DELETE CASCADE,
    progress_value INTEGER NOT NULL DEFAULT 0 CHECK (progress_value >= 0),
    unlocked_at TIMESTAMPTZ,
    CONSTRAINT uq_player_achievement UNIQUE (user_id, achievement_definition_id)
);

CREATE TABLE reward_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reward_source_type VARCHAR(32) NOT NULL,
    reward_source_id VARCHAR(128) NOT NULL,
    reward_configuration_snapshot JSONB NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- MODULE H: SEASONS AND BATTLE PASS
-- ============================================================================

CREATE TABLE seasons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_code VARCHAR(32) NOT NULL UNIQUE,
    season_name VARCHAR(96) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    theme VARCHAR(64) NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    season_status VARCHAR(24) NOT NULL CHECK (season_status IN ('upcoming', 'active', 'ended'))
);

ALTER TABLE player_progression
    ADD CONSTRAINT fk_progression_season FOREIGN KEY (current_season_id) REFERENCES seasons(id) ON DELETE SET NULL;

CREATE TABLE battle_passes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    season_id UUID NOT NULL UNIQUE REFERENCES seasons(id) ON DELETE CASCADE,
    premium_price_configuration JSONB NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE battle_pass_tiers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    battle_pass_id UUID NOT NULL REFERENCES battle_passes(id) ON DELETE CASCADE,
    tier_number INTEGER NOT NULL CHECK (tier_number > 0),
    required_xp INTEGER NOT NULL CHECK (required_xp >= 0),
    CONSTRAINT uq_bp_tier UNIQUE (battle_pass_id, tier_number)
);

CREATE TABLE battle_pass_rewards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tier_id UUID NOT NULL REFERENCES battle_pass_tiers(id) ON DELETE CASCADE,
    reward_track VARCHAR(16) NOT NULL CHECK (reward_track IN ('free', 'premium')),
    reward_type VARCHAR(32) NOT NULL,
    reward_configuration JSONB NOT NULL
);

CREATE TABLE player_battle_passes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    battle_pass_id UUID NOT NULL REFERENCES battle_passes(id) ON DELETE CASCADE,
    is_premium_unlocked BOOLEAN NOT NULL DEFAULT FALSE,
    current_xp INTEGER NOT NULL DEFAULT 0 CHECK (current_xp >= 0),
    purchased_at TIMESTAMPTZ,
    CONSTRAINT uq_player_bp UNIQUE (user_id, battle_pass_id)
);

CREATE TABLE player_battle_pass_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reward_id UUID NOT NULL REFERENCES battle_pass_rewards(id) ON DELETE CASCADE,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_player_bp_claim UNIQUE (user_id, reward_id)
);

-- ============================================================================
-- MODULE I: EVENTS AND PROMOTIONS
-- ============================================================================

CREATE TABLE game_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_code VARCHAR(48) NOT NULL UNIQUE,
    event_name VARCHAR(96) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    event_status VARCHAR(24) NOT NULL CHECK (event_status IN ('scheduled', 'active', 'ended')),
    configuration JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE event_missions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES game_events(id) ON DELETE CASCADE,
    mission_definition_id UUID NOT NULL REFERENCES mission_definitions(id) ON DELETE CASCADE,
    CONSTRAINT uq_event_mission UNIQUE (event_id, mission_definition_id)
);

CREATE TABLE event_rewards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES game_events(id) ON DELETE CASCADE,
    reward_type VARCHAR(32) NOT NULL,
    reward_configuration JSONB NOT NULL
);

CREATE TABLE shop_promotions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    promotion_code VARCHAR(48) NOT NULL UNIQUE,
    promotion_name VARCHAR(96) NOT NULL,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    discount_configuration JSONB NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE promotion_products (
    promotion_id UUID NOT NULL REFERENCES shop_promotions(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
    PRIMARY KEY (promotion_id, product_id)
);

-- ============================================================================
-- MODULE J: MATCHMAKING AND MATCH HISTORY
-- ============================================================================

CREATE TABLE game_modes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mode_code VARCHAR(32) NOT NULL UNIQUE,
    mode_name VARCHAR(64) NOT NULL,
    min_players INTEGER NOT NULL DEFAULT 4 CHECK (min_players >= 4),
    max_players INTEGER NOT NULL DEFAULT 8 CHECK (max_players <= 8),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE arenas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    arena_code VARCHAR(32) NOT NULL UNIQUE,
    arena_name VARCHAR(64) NOT NULL,
    arena_theme VARCHAR(32) NOT NULL,
    procedural_configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_code VARCHAR(24) NOT NULL UNIQUE,
    game_mode_id UUID NOT NULL REFERENCES game_modes(id),
    arena_id UUID NOT NULL REFERENCES arenas(id),
    host_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    match_status VARCHAR(24) NOT NULL CHECK (match_status IN ('lobby', 'in_progress', 'completed', 'cancelled')),
    match_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    duration_seconds INTEGER,
    winner_participant_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_matches_status_created ON matches (match_status, created_at DESC);

CREATE TABLE match_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    is_ai BOOLEAN NOT NULL DEFAULT FALSE,
    ai_difficulty VARCHAR(16) CHECK (ai_difficulty IS NULL OR ai_difficulty IN ('easy', 'normal', 'hard')),
    character_item_id UUID REFERENCES items(id),
    skin_item_id UUID REFERENCES items(id),
    spawn_slot INTEGER NOT NULL CHECK (spawn_slot BETWEEN 0 AND 7),
    final_rank INTEGER,
    eliminations INTEGER NOT NULL DEFAULT 0,
    deaths INTEGER NOT NULL DEFAULT 0,
    blocks_destroyed INTEGER NOT NULL DEFAULT 0,
    powerups_collected INTEGER NOT NULL DEFAULT 0,
    survival_time_seconds INTEGER NOT NULL DEFAULT 0,
    rewards_granted JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX idx_match_participants_match ON match_participants (match_id);
CREATE INDEX idx_match_participants_user ON match_participants (user_id) WHERE user_id IS NOT NULL;

-- ============================================================================
-- MODULE K: SOCIAL, FRIENDS AND MODERATION
-- ============================================================================

CREATE TABLE friendships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(16) NOT NULL CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_friendship_not_self CHECK (requester_id <> addressee_id),
    CONSTRAINT uq_friendship_pair UNIQUE (requester_id, addressee_id)
);

CREATE TABLE user_blocks (
    blocker_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (blocker_id, blocked_id),
    CONSTRAINT chk_block_not_self CHECK (blocker_id <> blocked_id)
);

CREATE TABLE player_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reported_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    match_id UUID REFERENCES matches(id) ON DELETE SET NULL,
    reason_category VARCHAR(32) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    report_status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (report_status IN ('open', 'under_review', 'resolved', 'dismissed')),
    reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE daily_login_claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    claim_date_utc DATE NOT NULL,
    streak_count INTEGER NOT NULL CHECK (streak_count >= 1),
    reward_granted JSONB NOT NULL,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_daily_login_user_date UNIQUE (user_id, claim_date_utc)
);

-- ============================================================================
-- ADMINISTRATION & LIVEOPS AUDIT LOGS & SYSTEM CONFIG
-- ============================================================================

CREATE TABLE system_configurations (
    config_key VARCHAR(64) PRIMARY KEY,
    config_value JSONB NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    action_type VARCHAR(64) NOT NULL,
    target_resource VARCHAR(64) NOT NULL,
    target_id VARCHAR(128),
    before_state JSONB,
    after_state JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_admin_audit_logs_created ON admin_audit_logs (created_at DESC);
