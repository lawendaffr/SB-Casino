INSERT INTO game_catalog(game_type, enabled, max_bet)
VALUES ('PLINKO', TRUE, 1000000)
ON CONFLICT (game_type) DO NOTHING;

CREATE TABLE plinko_games (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    game_record_id BIGINT UNIQUE REFERENCES game_records(id) ON DELETE SET NULL,
    bet BIGINT NOT NULL CHECK (bet > 0),
    risk_level VARCHAR(16) NOT NULL CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH')),
    rows_count INT NOT NULL CHECK (rows_count IN (8, 12, 16)),
    slot_index INT NOT NULL CHECK (slot_index >= 0 AND slot_index <= rows_count),
    multiplier_bps INT NOT NULL CHECK (multiplier_bps >= 0),
    payout BIGINT NOT NULL DEFAULT 0 CHECK (payout >= 0),
    path VARCHAR(32) NOT NULL,
    result VARCHAR(30) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_plinko_games_user_created
    ON plinko_games(user_id, created_at DESC, id DESC);
