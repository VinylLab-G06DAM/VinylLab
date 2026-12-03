-- VinylLab · DDL · 04 reservations
-- Spec: SDD/specs/004-reservations (plan.md §8). Requires 01_users and 03_services.

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS reservations (
    id               SERIAL      PRIMARY KEY,
    -- NULL when the client is deleted (RN-4 of 001: active reservations are cancelled first)
    client_id        INT         REFERENCES users(id) ON DELETE SET NULL,
    -- A service with reservations cannot be deleted (RN-4 of 003)
    service_id       INT         NOT NULL REFERENCES services(id) ON DELETE RESTRICT,
    reservation_date DATE        NOT NULL,
    starts_at        TIME        NOT NULL,
    ends_at          TIME        NOT NULL,
    status           VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                     CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED')),  -- RN-5
    notes            TEXT,
    CONSTRAINT reservations_time_range CHECK (starts_at < ends_at),                                    -- RN-1
    CONSTRAINT reservations_opening_hours CHECK (starts_at >= TIME '10:00' AND ends_at <= TIME '20:00'), -- RN-7
    CONSTRAINT reservations_closed_sunday CHECK (EXTRACT(ISODOW FROM reservation_date) <> 7),          -- RN-7
    -- RN-2 / RN-3 / RN-6: single studio, active reservations never overlap; [start, end) allows adjacency.
    CONSTRAINT reservations_no_overlap EXCLUDE USING gist (
        tsrange(reservation_date + starts_at, reservation_date + ends_at) WITH &&
    ) WHERE (status IN ('PENDING', 'CONFIRMED'))
);

-- Desktop agenda filters (RF-3).
CREATE INDEX IF NOT EXISTS reservations_date_idx   ON reservations (reservation_date);
CREATE INDEX IF NOT EXISTS reservations_client_idx ON reservations (client_id);

COMMENT ON TABLE reservations IS 'Reservations and agenda (SDD 004). Past dates and exact service duration (RN-8) are validated in the API.';
