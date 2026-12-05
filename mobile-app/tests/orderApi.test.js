const test = require("node:test");
const assert = require("node:assert/strict");

global.__DEV__ = true;
process.env.EXPO_PUBLIC_ORDER_API_URL = "http://orders.test";
const { cancelOrder, createOrder, createPaymentSession, getOrder, listOrders } = require("../src/orderApi");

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
  id: 11, client_id: 5, idempotency_key: "android-test-1",
  delivery_method: "SHIPPING", payment_method: "ONLINE",
  fulfillment_status: "PENDING", payment_status: "PENDING",
  subtotal: 56, shipping_cost: 5, total: 61,
  shipping_address: payload.shipping_address,
  created_at: "2026-12-05T10:00:00Z", updated_at: "2026-12-05T10:00:00Z",
  lines: [{ id: 21, vinyl_id: 7, vinyl_name: "Azul Profundo", quantity: 2, unit_price: 28, line_total: 56 }],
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

test("lista y abre solo pedidos propios y confirma su cancelación", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    const data = options.method === "POST"
      ? { ...order, fulfillment_status: "CANCELLED", payment_status: "REFUND_PENDING" }
      : url.endsWith("/orders") ? [order] : order;
    return { ok: true, status: 200, json: async () => data };
  };
  assert.deepEqual(await listOrders(session), [order]);
  assert.deepEqual(await getOrder(session, 11), order);
  const cancelled = await cancelOrder(session, 11);
  assert.equal(cancelled.fulfillment_status, "CANCELLED");
  assert.equal(cancelled.payment_status, "REFUND_PENDING");
  assert.deepEqual(calls.map(({ url }) => url), [
    "http://orders.test/orders", "http://orders.test/orders/11", "http://orders.test/orders/11/cancel",
  ]);
  assert.equal(calls[2].options.method, "POST");
  assert.equal(calls[2].options.headers.Authorization, "Bearer test-token");

  global.fetch = async () => ({ ok: true, status: 200, json: async () => [{ ...order, client_id: 99 }] });
  await assert.rejects(listOrders(session), /pedidos inesperados/);
});

test("explica acceso denegado y cambios que impiden cancelar", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  global.fetch = async () => ({
    ok: false, status: 403, headers: { get: () => null }, json: async () => ({ detail: "Forbidden" }),
  });
  await assert.rejects(getOrder(session, 11), /No tienes permiso/);

  global.fetch = async () => ({
    ok: false, status: 409, headers: { get: () => null },
    json: async () => ({ detail: "Delivered orders cannot be cancelled" }),
  });
  await assert.rejects(cancelOrder(session, 11), /ya fue entregado/);
});
