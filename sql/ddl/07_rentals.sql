-- VinylLab · DDL · 07 rentals
-- A rental reserves one physical copy for 48 hours and is collected and paid in store.
-- Requires 01_users.sql and 02_vinyls.sql.

ALTER TABLE vinyls ADD COLUMN IF NOT EXISTS rental_price NUMERIC(10,2) CHECK (rental_price >= 0);
ALTER TABLE vinyls ADD COLUMN IF NOT EXISTS rental_days SMALLINT NOT NULL DEFAULT 7 CHECK (rental_days > 0);
ALTER TABLE vinyls ADD COLUMN IF NOT EXISTS rental_available BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS rentals (
    id                 BIGSERIAL       PRIMARY KEY,
    client_id          INTEGER         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    vinyl_id           INTEGER         NOT NULL REFERENCES vinyls(id) ON DELETE RESTRICT,
    vinyl_name         VARCHAR(200)    NOT NULL CHECK (btrim(vinyl_name) <> ''),
    price              NUMERIC(10,2)   NOT NULL CHECK (price >= 0),
    rental_days        SMALLINT        NOT NULL DEFAULT 7 CHECK (rental_days > 0),
    status             VARCHAR(16)     NOT NULL DEFAULT 'RESERVED'
                                          CHECK (status IN ('RESERVED', 'CANCELLED', 'EXPIRED')),
    idempotency_key    VARCHAR(128)    NOT NULL,
    request_hash       CHAR(64)        NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    hold_expires_at    TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP + INTERVAL '48 hours',
    stock_restored_at  TIMESTAMPTZ,
    cancelled_at       TIMESTAMPTZ,
    created_at         TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at         TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT rentals_client_idempotency_key UNIQUE (client_id, idempotency_key),
    CONSTRAINT rentals_restoration_rule CHECK (
        (status = 'RESERVED' AND stock_restored_at IS NULL AND cancelled_at IS NULL) OR
        (status = 'CANCELLED' AND stock_restored_at IS NOT NULL AND cancelled_at IS NOT NULL) OR
        (status = 'EXPIRED' AND stock_restored_at IS NOT NULL AND cancelled_at IS NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS rentals_client_active_vinyl_idx
    ON rentals (client_id, vinyl_id) WHERE status = 'RESERVED';
CREATE INDEX IF NOT EXISTS rentals_client_created_idx ON rentals (client_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS rentals_expiry_idx ON rentals (hold_expires_at, id) WHERE status = 'RESERVED';

COMMENT ON TABLE rentals IS 'Authenticated in-store vinyl rental holds; each reserves one stock unit for 48 hours.';
COMMENT ON COLUMN rentals.price IS 'Immutable rental price captured from the vinyl catalog by the server.';
