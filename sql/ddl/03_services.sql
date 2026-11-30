-- VinylLab · DDL · 03 services
-- Spec: SDD/specs/003-services (plan.md §7)

CREATE TABLE IF NOT EXISTS services (
    id               SERIAL        PRIMARY KEY,
    name             VARCHAR(150)  NOT NULL CHECK (btrim(name) <> ''),
    description      TEXT          NOT NULL DEFAULT '',
    price            NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    -- Fixed duration of every reservation of this service (RF-4, RN-5)
    duration_minutes INTEGER       NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
    is_active        BOOLEAN       NOT NULL DEFAULT TRUE
);

-- Mobile catalog lists only active services (RF-1).
CREATE INDEX IF NOT EXISTS services_active_idx ON services (id) WHERE is_active;

COMMENT ON TABLE  services                  IS 'Bookable services catalog (SDD 003).';
COMMENT ON COLUMN services.duration_minutes IS 'Every reservation must last exactly this long (RF-4).';
COMMENT ON COLUMN services.is_active        IS 'Inactive services are hidden on mobile and cannot be booked (RN-3).';
-- RN-4: reservations.service_id REFERENCES services(id) ON DELETE RESTRICT (see 04_reservations).
