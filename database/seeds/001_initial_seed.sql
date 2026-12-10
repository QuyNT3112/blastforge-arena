-- ============================================================================
-- BLASTFORGE ARENA - INITIAL SEED DATA
-- ============================================================================

INSERT INTO currency_types (currency_code, currency_name, currency_category, is_active) VALUES
('COINS', 'Blast Coins', 'standard', TRUE),
('GEMS', 'Nova Gems', 'premium', TRUE)
ON CONFLICT (currency_code) DO NOTHING;

INSERT INTO game_modes (mode_code, mode_name, min_players, max_players, is_active) VALUES
('SOLO_AI', 'Solo vs AI', 4, 8, TRUE),
('ONLINE_CLASSIC', 'Online Arena', 4, 8, TRUE)
ON CONFLICT (mode_code) DO NOTHING;

INSERT INTO arenas (arena_code, arena_name, arena_theme, procedural_configuration, is_active) VALUES
('GREEN_FOREST', 'Green Forest', 'forest', '{"gridSize":15,"groundColor":"#4caf50","wallColor":"#5d4037","crateColor":"#8d6e63","ambientColor":"#dcedc8"}', TRUE),
('DESERT_TEMPLE', 'Desert Temple', 'desert', '{"gridSize":15,"groundColor":"#e6c280","wallColor":"#a1887f","crateColor":"#d4a373","ambientColor":"#fff3e0"}', TRUE),
('FROZEN_CASTLE', 'Frozen Castle', 'frozen', '{"gridSize":15,"groundColor":"#e0f7fa","wallColor":"#546e7a","crateColor":"#81d4fa","ambientColor":"#e1f5fe"}', TRUE)
ON CONFLICT (arena_code) DO NOTHING;

INSERT INTO item_categories (category_code, category_name, description, display_order) VALUES
('characters', 'Characters', 'Playable 3D low-poly heroes', 1),
('character_skins', 'Character Skins', 'Custom color palettes and styles', 2),
('bomb_skins', 'Bomb Skins', 'Procedural bomb appearances', 3),
('explosion_effects', 'Explosion Effects', 'Custom blast particle bursts', 4),
('movement_trails', 'Movement Trails', 'Footstep and dash trails', 5),
('emotes', 'Emotes', 'In-lobby and in-match expressions', 6),
('victory_animations', 'Victory Animations', 'Winner podium celebrations', 7),
('profile_frames', 'Profile Frames', 'Decorative profile borders', 8)
ON CONFLICT (category_code) DO NOTHING;

-- 8 Original Playable Characters
INSERT INTO items (item_code, item_name, description, item_type, rarity, item_class, metadata) VALUES
('CHAR_PYRO_BOT', 'Pyro-Bot', 'Cheerful round demolition droid with a glowing antenna.', 'character', 'common', 'standard', '{"primaryColor":"#ef4444","secondaryColor":"#f59e0b","headShape":"dome_antenna"}'),
('CHAR_MOSS_HOP', 'Moss-Hop', 'Bouncy forest sprout spirit wearing a leaf crown.', 'character', 'common', 'standard', '{"primaryColor":"#22c55e","secondaryColor":"#84cc16","headShape":"leaf_sprout"}'),
('CHAR_FROST_CUB', 'Frost-Cub', 'Cool arctic bear cub in a cozy parka hood.', 'character', 'uncommon', 'standard', '{"primaryColor":"#38bdf8","secondaryColor":"#e0f2fe","headShape":"bear_ears"}'),
('CHAR_SAND_FOX', 'Sand-Fox', 'Agile desert explorer with oversized geometric ears.', 'character', 'uncommon', 'standard', '{"primaryColor":"#f59e0b","secondaryColor":"#fef3c7","headShape":"fox_ears"}'),
('CHAR_VOLT_IMP', 'Volt-Imp', 'Mischievous spark creature with twin lightning horns.', 'character', 'rare', 'standard', '{"primaryColor":"#eab308","secondaryColor":"#6366f1","headShape":"bolt_horns"}'),
('CHAR_ASTRO_PUG', 'Astro-Pug', 'Spacefaring pug inside a clear procedural helmet.', 'character', 'epic', 'premium', '{"primaryColor":"#a855f7","secondaryColor":"#f8fafc","headShape":"astro_helmet"}'),
('CHAR_CORAL_FIN', 'Coral-Fin', 'Deep-sea guardian with a finned crest.', 'character', 'rare', 'standard', '{"primaryColor":"#06b6d4","secondaryColor":"#fb7185","headShape":"aqua_crest"}'),
('CHAR_VOID_KNIGHT', 'Void-Knight', 'Chibi armored sentinel with a glowing visor.', 'character', 'legendary', 'pro', '{"primaryColor":"#312e81","secondaryColor":"#ec4899","headShape":"knight_visor"}')
ON CONFLICT (item_code) DO NOTHING;

-- Cosmetics: Bomb Skins, Explosions, Trails, Victory Animations, Frames
INSERT INTO items (item_code, item_name, description, item_type, rarity, item_class, metadata) VALUES
('BOMB_CLASSIC', 'Iron Fuse', 'Classic spherical fuse bomb.', 'bomb_skin', 'common', 'standard', '{"color":"#1e293b","fuseColor":"#f97316","shape":"sphere"}'),
('BOMB_CRYSTAL', 'Prism Core', 'Faceted crystalline energy bomb.', 'bomb_skin', 'epic', 'premium', '{"color":"#38bdf8","fuseColor":"#c084fc","shape":"octahedron"}'),
('BOMB_PUMPKIN', 'Lantern Pop', 'Festive carved jack-o-bomb.', 'bomb_skin', 'rare', 'seasonal', '{"color":"#ea580c","fuseColor":"#fde047","shape":"pumpkin"}'),
('EXPL_CLASSIC', 'Fireburst', 'Crisp cartoon flame spheres.', 'explosion_effect', 'common', 'standard', '{"coreColor":"#fef08a","outerColor":"#ef4444"}'),
('EXPL_PLASMA', 'Nova Plasma', 'Electric violet and cyan shockwave.', 'explosion_effect', 'legendary', 'pro', '{"coreColor":"#e0f2fe","outerColor":"#a855f7"}'),
('TRAIL_NONE', 'Standard Step', 'Clean arena movement.', 'movement_trail', 'common', 'standard', '{"color":"none"}'),
('TRAIL_SPARK', 'Ember Trail', 'Floating golden sparks behind every step.', 'movement_trail', 'rare', 'premium', '{"color":"#fbbf24"}'),
('VICTORY_JUMP', 'Joyful Bounce', 'Classic celebratory spin and jump.', 'victory_animation', 'common', 'standard', '{"style":"bounce"}'),
('VICTORY_CROWN', 'Champion Halo', 'Levitates with orbiting golden stars.', 'victory_animation', 'epic', 'pro', '{"style":"halo_spin"}'),
('FRAME_BRONZE', 'Starter Frame', 'Clean metallic slate border.', 'profile_frame', 'common', 'standard', '{"borderColor":"#94a3b8"}'),
('FRAME_MYTHIC', 'Solar Crest', 'Radiant gold & ember profile frame.', 'profile_frame', 'mythic', 'pro', '{"borderColor":"#f59e0b"}')
ON CONFLICT (item_code) DO NOTHING;

INSERT INTO system_configurations (config_key, config_value, description) VALUES
('xp_curve', '{"baseXp":100,"multiplier":1.25}', 'XP required per level formula'),
('match_rewards', '{"winCoins":120,"lossCoins":40,"drawCoins":60,"winXp":150,"lossXp":60,"eliminationCoins":15}', 'Base currency and XP match payouts'),
('powerup_drop_rates', '{"dropChance":0.35,"weights":{"bomb_up":20,"fire_up":20,"speed_up":18,"shield":10,"remote_bomb":8,"bomb_kick":10,"bomb_pass":6,"fire_suit":4,"slow":2,"extra_life":2}}', 'Authoritative power-up drop probabilities')
ON CONFLICT (config_key) DO NOTHING;
