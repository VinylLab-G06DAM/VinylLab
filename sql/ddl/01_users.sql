-- VinylLab · DDL · 01 users
-- Spec: SDD/specs/001-users-clients (plan.md §8)
-- Users (mobile) and clients (desktop) share this table.

CREATE TABLE IF NOT EXISTS users (
    id            SERIAL       PRIMARY KEY,
    name          VARCHAR(100) NOT NULL CHECK (btrim(name) <> ''),
    email         VARCHAR(255) NOT NULL CHECK (email = lower(btrim(email)) AND email LIKE '%_@_%'),
    phone         VARCHAR(30),
    avatar        TEXT,
    is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
    -- PBKDF2-HMAC-SHA256 stored as "<salt>$<hex digest>" (never plain text)
    password_hash TEXT         NOT NULL CHECK (password_hash LIKE '%$%'),
    CONSTRAINT users_email_key UNIQUE (email)
);

COMMENT ON TABLE  users               IS 'Mobile users and desktop clients (SDD 001).';
COMMENT ON COLUMN users.email         IS 'Stored lower-cased; unique case-insensitively (RN-1).';
COMMENT ON COLUMN users.is_active     IS 'Inactive users cannot log in (RN-3).';
COMMENT ON COLUMN users.password_hash IS 'salt$digest, PBKDF2-HMAC-SHA256, 100000 iterations.';
