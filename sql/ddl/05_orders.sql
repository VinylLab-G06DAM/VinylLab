-- VinylLab · DDL · 05 orders
-- Spec: SDD/specs/005-mobile-app (CA-7, CA-8, CA-10, CA-13); online payment fields are added by 06.
-- Requires 01_users.sql and 02_vinyls.sql.

CREATE TABLE IF NOT EXISTS orders (
    id                  BIGSERIAL       PRIMARY KEY,
    client_id           INTEGER         NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    idempotency_key     VARCHAR(128)    NOT NULL,
    request_hash        CHAR(64)        NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
    delivery_method     VARCHAR(16)     NOT NULL CHECK (delivery_method IN ('PICKUP', 'SHIPPING')),
    payment_method      VARCHAR(16)     NOT NULL CHECK (payment_method IN ('IN_STORE', 'ONLINE')),
    fulfillment_status  VARCHAR(16)     NOT NULL DEFAULT 'PENDING'
                                          CHECK (fulfillment_status IN ('PENDING', 'PREPARING', 'READY', 'DELIVERED', 'CANCELLED')),
    payment_status      VARCHAR(20)     NOT NULL DEFAULT 'PENDING'
                                          CHECK (payment_status IN ('PENDING', 'PAID', 'REFUND_PENDING', 'REFUNDED', 'CANCELLED')),
    subtotal            NUMERIC(12,2)   NOT NULL CHECK (subtotal >= 0),
    shipping_cost       NUMERIC(12,2)   NOT NULL CHECK (shipping_cost IN (0.00, 5.00)),
    total               NUMERIC(12,2)   NOT NULL CHECK (total = subtotal + shipping_cost),
    shipping_name       VARCHAR(120),
    shipping_address    VARCHAR(240),
    shipping_postal_code VARCHAR(10),
    shipping_city       VARCHAR(120),
    shipping_province   VARCHAR(120),
    shipping_phone      VARCHAR(30),
    shipping_country    CHAR(2),
    stock_restored_at   TIMESTAMPTZ,
    cancelled_at        TIMESTAMPTZ,
    created_at          TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT orders_client_idempotency_key UNIQUE (client_id, idempotency_key),
    CONSTRAINT orders_delivery_payment_rule CHECK (delivery_method = 'PICKUP' OR payment_method = 'ONLINE'),
    CONSTRAINT orders_shipping_cost_rule CHECK (
        (delivery_method = 'PICKUP' AND shipping_cost = 0.00) OR
        (delivery_method = 'SHIPPING' AND shipping_cost = 5.00)
    ),
    CONSTRAINT orders_shipping_address_rule CHECK (
        (delivery_method = 'PICKUP' AND shipping_name IS NULL AND shipping_address IS NULL
         AND shipping_postal_code IS NULL AND shipping_city IS NULL AND shipping_province IS NULL
         AND shipping_phone IS NULL AND shipping_country IS NULL) OR
        (delivery_method = 'SHIPPING' AND btrim(shipping_name) <> '' AND btrim(shipping_address) <> ''
         AND shipping_postal_code ~ '^[0-9]{5}$' AND btrim(shipping_city) <> ''
         AND btrim(shipping_province) <> '' AND btrim(shipping_phone) <> '' AND shipping_country = 'ES')
    ),
    CONSTRAINT orders_delivery_requires_payment CHECK (
        fulfillment_status <> 'DELIVERED' OR payment_status = 'PAID'
    ),
    CONSTRAINT orders_cancel_restoration_rule CHECK (
        (fulfillment_status = 'CANCELLED' AND stock_restored_at IS NOT NULL AND cancelled_at IS NOT NULL) OR
        (fulfillment_status <> 'CANCELLED' AND stock_restored_at IS NULL AND cancelled_at IS NULL)
    )
);

CREATE TABLE IF NOT EXISTS order_lines (
    id          BIGSERIAL       PRIMARY KEY,
    order_id    BIGINT          NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    vinyl_id    INTEGER         NOT NULL REFERENCES vinyls(id) ON DELETE RESTRICT,
    vinyl_name  VARCHAR(200)    NOT NULL CHECK (btrim(vinyl_name) <> ''),
    quantity    INTEGER         NOT NULL CHECK (quantity > 0 AND quantity <= 99),
    unit_price  NUMERIC(10,2)   NOT NULL CHECK (unit_price >= 0),
    line_total  NUMERIC(12,2)   NOT NULL CHECK (line_total = unit_price * quantity),
    CONSTRAINT order_lines_order_vinyl_key UNIQUE (order_id, vinyl_id)
);

CREATE INDEX IF NOT EXISTS orders_client_created_idx ON orders (client_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS orders_fulfillment_idx ON orders (fulfillment_status, created_at, id);
CREATE INDEX IF NOT EXISTS order_lines_order_idx ON order_lines (order_id, id);

COMMENT ON TABLE orders IS 'Client orders with independent payment and fulfillment state (SDD 005).';
COMMENT ON COLUMN orders.idempotency_key IS 'Client-generated retry key, unique per authenticated client.';
COMMENT ON COLUMN orders.request_hash IS 'Canonical request fingerprint used to reject key reuse with another payload.';
COMMENT ON COLUMN orders.stock_restored_at IS 'Non-null after the one permitted stock restoration during cancellation.';
COMMENT ON TABLE order_lines IS 'Immutable order price snapshots; prices and totals are calculated by the server.';
