-- VinylLab · DDL · 02 vinyls
-- Spec: SDD/specs/002-vinyl-catalog (plan.md §7)

CREATE TABLE IF NOT EXISTS vinyls (
    id           SERIAL        PRIMARY KEY,
    name         VARCHAR(200)  NOT NULL CHECK (btrim(name) <> ''),
    author       VARCHAR(200)  NOT NULL CHECK (btrim(author) <> ''),
    price        NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    is_active    BOOLEAN       NOT NULL DEFAULT TRUE,
    -- Optional fields (RF-5)
    genre        VARCHAR(100),
    release_year SMALLINT      CHECK (release_year >= 1948),  -- upper bound (current year) is validated in the API (RN-6)
    cover_url    TEXT          CHECK (cover_url ~ '^https?://'),
    stock        INTEGER       NOT NULL DEFAULT 0 CHECK (stock >= 0),
    description  VARCHAR(2000),
    label        VARCHAR(100),
    rental_price NUMERIC(10,2) CHECK (rental_price >= 0),
    rental_days  SMALLINT      NOT NULL DEFAULT 7 CHECK (rental_days > 0),
    rental_available BOOLEAN   NOT NULL DEFAULT TRUE
);

-- Repeatable upgrade for databases created before rentals were introduced.
ALTER TABLE vinyls ADD COLUMN IF NOT EXISTS rental_price NUMERIC(10,2) CHECK (rental_price >= 0);
ALTER TABLE vinyls ADD COLUMN IF NOT EXISTS rental_days SMALLINT NOT NULL DEFAULT 7 CHECK (rental_days > 0);
ALTER TABLE vinyls ADD COLUMN IF NOT EXISTS rental_available BOOLEAN NOT NULL DEFAULT TRUE;

-- Mobile catalog lists only active vinyls (RF-1).
CREATE INDEX IF NOT EXISTS vinyls_active_idx ON vinyls (id) WHERE is_active;

COMMENT ON TABLE  vinyls           IS 'Vinyl catalog (SDD 002).';
COMMENT ON COLUMN vinyls.is_active IS 'Inactive vinyls are hidden from the mobile catalog (RF-4).';
COMMENT ON COLUMN vinyls.stock     IS 'Units available; stock = 0 is still listed as sold out (RN-5).';
COMMENT ON COLUMN vinyls.rental_price IS 'Seven-day in-store rental price snapshot source; null disables rental.';
