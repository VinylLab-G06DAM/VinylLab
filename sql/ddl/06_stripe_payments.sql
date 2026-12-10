-- VinylLab · DDL · 06 Stripe test payments
-- Spec: SDD/specs/005-mobile-app (T023, CA-9, CA-14)
-- Requires 05_orders.sql.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_expired_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS stripe_payment_intent_id VARCHAR(255);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS stripe_refund_id VARCHAR(255);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_requested_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refunded_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_failed_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS refund_failure_reason VARCHAR(200);

UPDATE orders
SET payment_expires_at = created_at + INTERVAL '60 minutes'
WHERE payment_method = 'ONLINE' AND payment_expires_at IS NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_online_expiry_rule') THEN
        ALTER TABLE orders ADD CONSTRAINT orders_online_expiry_rule CHECK (
            (payment_method = 'ONLINE' AND payment_expires_at IS NOT NULL) OR
            (payment_method = 'IN_STORE' AND payment_expires_at IS NULL)
        );
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS orders_stripe_payment_intent_key
    ON orders (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS orders_stripe_refund_key
    ON orders (stripe_refund_id) WHERE stripe_refund_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_online_expiry_idx
    ON orders (payment_expires_at, id)
    WHERE payment_method = 'ONLINE' AND payment_status = 'PENDING';

CREATE TABLE IF NOT EXISTS stripe_events (
    event_id       VARCHAR(255)    PRIMARY KEY,
    event_type     VARCHAR(100)    NOT NULL,
    object_id      VARCHAR(255),
    received_at    TIMESTAMPTZ     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    processed_at   TIMESTAMPTZ
);

COMMENT ON COLUMN orders.payment_expires_at IS 'Online stock reservation deadline, exactly 60 minutes after order creation.';
COMMENT ON COLUMN orders.stripe_payment_intent_id IS 'Server-created Stripe test PaymentIntent; unique per order.';
COMMENT ON COLUMN orders.refund_requested_at IS 'Refund requested from Stripe; payment remains REFUND_PENDING until a signed confirmation.';
COMMENT ON TABLE stripe_events IS 'Minimal signed-event receipt log used for idempotent Stripe webhook processing; payloads and card data are not stored.';
