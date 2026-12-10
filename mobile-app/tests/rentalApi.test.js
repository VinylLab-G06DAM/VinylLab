const test = require("node:test");
const assert = require("node:assert/strict");

global.__DEV__ = true;
process.env.EXPO_PUBLIC_ORDER_API_URL = "http://orders.test";
const { cancelRental, createRental, listRentals } = require("../src/rentalApi");

const session = { token: "test-token", user: { id: 5 } };
const rental = {
  id: 19, client_id: 5, vinyl_id: 7, vinyl_name: "Azul Profundo", price: 5, rental_days: 7,
  status: "RESERVED", hold_expires_at: "2027-01-03T10:00:00Z", stock_restored_at: null,
  cancelled_at: null, created_at: "2027-01-01T10:00:00Z", updated_at: "2027-01-01T10:00:00Z",
};

test("crea, lista y cancela un alquiler propio con autenticación", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    const data = options.method === "POST" && url.endsWith("/cancel")
      ? { ...rental, status: "CANCELLED", stock_restored_at: "2027-01-01T11:00:00Z", cancelled_at: "2027-01-01T11:00:00Z" }
      : url.endsWith("/rentals") && options.method !== "POST" ? [rental] : rental;
    return { ok: true, status: options.method === "POST" ? 201 : 200, json: async () => data };
  };

  assert.deepEqual(await createRental(session, 7, "rental-key-01"), rental);
  assert.deepEqual(JSON.parse(calls[0].options.body), { vinyl_id: 7, idempotency_key: "rental-key-01" });
  assert.equal(calls[0].options.headers.Authorization, "Bearer test-token");
  assert.deepEqual(await listRentals(session), [rental]);
  assert.equal((await cancelRental(session, 19)).status, "CANCELLED");
  assert.deepEqual(calls.map(({ url }) => url), [
    "http://orders.test/rentals", "http://orders.test/rentals", "http://orders.test/rentals/19/cancel",
  ]);
});

test("explica falta de stock, sesión caducada y respuestas ajenas", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  global.fetch = async () => ({
    ok: false, status: 409, headers: { get: () => null },
    json: async () => ({ detail: { message: "Insufficient stock", vinyl_id: 7, available: 0 } }),
  });
  await assert.rejects(createRental(session, 7, "rental-key-02"), /ya no está disponible/);

  global.fetch = async () => ({
    ok: false, status: 401, headers: { get: () => "Bearer" },
    json: async () => ({ detail: "Invalid or expired authentication" }),
  });
  await assert.rejects(listRentals(session), (error) => error.sessionExpired && /sesión ha caducado/.test(error.message));

  global.fetch = async () => ({ ok: true, status: 200, json: async () => [{ ...rental, client_id: 99 }] });
  await assert.rejects(listRentals(session), /alquileres inesperados/);
});
