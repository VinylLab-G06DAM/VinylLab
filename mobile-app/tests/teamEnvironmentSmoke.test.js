const test = require("node:test");
const assert = require("node:assert/strict");
const { RELEASE_URLS } = require("../scripts/validate-release-env");
const { reservationCandidates, runTeamEnvironmentSmoke } = require("../scripts/smoke-team-environment");

const environment = Object.fromEntries(RELEASE_URLS.map((name, index) => [
  name, `https://api-${index + 1}.team.example`,
]));

function response(status, data) {
  return { status, text: async () => JSON.stringify(data) };
}

test("genera franjas futuras dentro del horario y nunca en domingo", () => {
  const slots = reservationCandidates(new Date("2026-12-04T12:00:00Z"), 90);
  assert.ok(slots.length > 0);
  assert.ok(slots.every((slot) => new Date(`${slot.reservation_date}T00:00:00Z`).getUTCDay() !== 0));
  assert.ok(slots.every((slot) => slot.starts_at >= "10:00:00" && slot.ends_at <= "20:00:00"));
});

test("recorre catálogos, cuenta, reservas y pedidos con creación, listado y cancelación", async () => {
  const calls = [];
  let reservationAttempts = 0;
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith("/vinyls")) return response(200, [{ id: 1, name: "Disco", stock: 3 }]);
    if (url.endsWith("/services")) return response(200, [{ id: 2, duration_minutes: 60 }]);
    if (url.endsWith("/users/register")) return response(201, { id: 35 });
    if (url.endsWith("/users/login")) return response(200, { access_token: "token-private", user: { id: 35 } });
    if (url.endsWith("/users/35")) return response(200, { id: 35 });
    if (url.endsWith("/postreservation")) {
      reservationAttempts += 1;
      if (reservationAttempts === 1) return response(409, { detail: "Slot not available" });
      const body = JSON.parse(options.body);
      return response(201, { id: 7, ...body });
    }
    if (url.includes("/getreservations?")) return response(200, [{ id: 7 }]);
    if (url.endsWith("/putreservation/7")) return response(200, { id: 7, status: "CANCELLED" });
    if (url.endsWith("/orders") && options?.method === "POST") {
      return response(201, { id: 8, shipping_cost: 0, total: 25 });
    }
    if (url.endsWith("/orders")) return response(200, [{ id: 8 }]);
    if (url.endsWith("/orders/8/cancel")) return response(200, { id: 8, fulfillment_status: "CANCELLED" });
    return response(404, { detail: "not found" });
  };

  const report = await runTeamEnvironmentSmoke({
    environment,
    fetchImpl,
    now: new Date("2026-12-04T12:00:00Z"),
  });
  assert.equal(report.status, "passed");
  assert.equal(report.checks.reservation_create_list_cancel, "passed");
  assert.equal(report.checks.order_create_list_cancel, "passed");
  assert.equal(report.test_data.reservation_final_status, "CANCELLED");
  assert.equal(report.test_data.order_final_status, "CANCELLED");
  assert.equal(JSON.stringify(report).includes("token-private"), false);
  assert.equal(calls.some(({ options }) => options?.headers?.Authorization === "Bearer token-private"), true);
  assert.equal(reservationAttempts, 2);
});

test("impide que el secreto JWT del servidor llegue a la prueba del cliente", async () => {
  await assert.rejects(runTeamEnvironmentSmoke({
    environment: { ...environment, VINYLLAB_JWT_SECRET: "server-only" },
    fetchImpl: async () => assert.fail("No debe hacer peticiones"),
  }), /no debe exponerse/);
});
