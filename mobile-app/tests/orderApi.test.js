const test = require("node:test");
const assert = require("node:assert/strict");

global.__DEV__ = true;
process.env.EXPO_PUBLIC_ORDER_API_URL = "http://orders.test";
const { createOrder, createPaymentSession } = require("../src/orderApi");

const session = { token: "test-token", user: { id: 5 } };
const payload = {
  idempotency_key: "android-test-1", items: [{ vinyl_id: 7, quantity: 2 }],
  delivery_method: "SHIPPING", payment_method: "ONLINE",
  shipping_address: {
    name: "Ana", address: "Carrer de la Música 1", postal_code: "08001", city: "Barcelona",
    province: "Barcelona", phone: "600000000", country: "ES",
  },
};
const order = {
  id: 11, client_id: 5, delivery_method: "SHIPPING", payment_method: "ONLINE",
  subtotal: 56, shipping_cost: 5, total: 61,
  lines: [{ vinyl_id: 7, quantity: 2, unit_price: 28, line_total: 56 }],
};

test("crea un pedido propio y prepara una sesión Stripe de pruebas", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    const data = url.endsWith("payment-session")
      ? { order_id: 11, publishable_key: "pk_test_example", client_secret: "pi_secret", expires_at: "2026-12-04T20:00:00Z" }
      : order;
    return { ok: true, status: url.endsWith("payment-session") ? 200 : 201, json: async () => data };
  };
  assert.deepEqual(await createOrder(session, payload), order);
  assert.equal(calls[0].url, "http://orders.test/orders");
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
  assert.deepEqual(JSON.parse(calls[0].options.body), payload);
  assert.equal((await createPaymentSession(session, 11)).publishable_key, "pk_test_example");
  assert.equal(calls[1].url, "http://orders.test/orders/11/payment-session");
});

test("expone el stock disponible en conflictos y permite reintentar", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  global.fetch = async () => ({
    ok: false, status: 409, headers: { get: () => null },
    json: async () => ({ detail: { message: "Insufficient stock", vinyl_id: 7, available: 1 } }),
  });
  await assert.rejects(createOrder(session, payload), (error) =>
    error.stockConflict && error.vinylId === 7 && error.available === 1 && /quedan 1/.test(error.message));
});

test("distingue una sesión caducada y rechaza respuestas de otro cliente", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  global.fetch = async () => ({
    ok: false, status: 401, headers: { get: () => "Bearer" },
    json: async () => ({ detail: "Invalid or expired authentication" }),
  });
  await assert.rejects(createOrder(session, payload), (error) => error.sessionExpired && /sesión ha caducado/.test(error.message));
  global.fetch = async () => ({ ok: true, status: 201, json: async () => ({ ...order, client_id: 99 }) });
  await assert.rejects(createOrder(session, payload), /pedido inesperado/);
});
