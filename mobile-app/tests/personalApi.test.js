const test = require("node:test");
const assert = require("node:assert/strict");

global.__DEV__ = true;
process.env.EXPO_PUBLIC_USER_API_URL = "http://users.test";
process.env.EXPO_PUBLIC_RESERVATION_API_URL = "http://reservations.test";
const api = require("../src/personalApi");
const { reservationEnd } = require("../src/bookingTime");

const user = { id: 1, name: "Ana", email: "ana@example.com" };
const session = { token: "test-token", user };
const reservation = {
  id: 3, client_id: 1, service_id: 2, reservation_date: "2026-12-05",
  starts_at: "10:00:00", ends_at: "11:00:00", status: "PENDING", notes: null,
};

test("login y perfil usan las rutas y credenciales correctas", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    const body = url.endsWith("/login") ? { access_token: "test-token", token_type: "bearer", user } : user;
    return { ok: true, json: async () => body };
  };
  assert.deepEqual(await api.login(user.email, "secret"), session);
  assert.deepEqual(await api.getProfile(session), user);
  assert.equal(calls[0].url, "http://users.test/users/login");
  assert.equal(calls[1].url, "http://users.test/users/1");
  assert.equal(calls[1].options.headers.Authorization, "Bearer test-token");
});

test("reservas usan identidad propia y rechazan respuestas ajenas o incompletas", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  let sent;
  global.fetch = async (_url, options) => {
    sent = options.body && JSON.parse(options.body);
    return { ok: true, json: async () => reservation };
  };
  assert.deepEqual(await api.createReservation(session, { client_id: 99, service_id: 2 }), reservation);
  assert.equal(sent.client_id, 1);
  global.fetch = async () => ({ ok: true, json: async () => [{ ...reservation, client_id: 2 }] });
  await assert.rejects(api.listReservations(session), /reservas inesperadas/);
  global.fetch = async () => ({ ok: true, json: async () => ({ id: 3 }) });
  await assert.rejects(api.cancelReservation(session, reservation), /reserva inesperada/);
});

test("errores HTTP y transporte inseguro se muestran sin inventar éxito", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; global.__DEV__ = true; });
  global.fetch = async () => ({ ok: false, status: 409, json: async () => ({ detail: "Slot not available" }) });
  await assert.rejects(api.createReservation(session, {}), (error) => error.status === 409 && /ocupada/.test(error.message));
  global.__DEV__ = false;
  await assert.rejects(api.login(user.email, "secret"), /HTTPS/);
});

test("distingue red, campos inválidos, contraseña incorrecta y sesión caducada", async (t) => {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  global.fetch = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(api.login(user.email, "secret"), /No se pudo conectar/);

  const respond = (status, detail) => { global.fetch = async () => ({ status, ok: false, json: async () => ({ detail }) }); };
  respond(422, [{ loc: ["body", "email"] }, { loc: ["body", "password"] }]);
  await assert.rejects(api.register({}), /correo electrónico, contraseña/);
  respond(401, "Current password is incorrect");
  await assert.rejects(api.changePassword(session, {}), (error) =>
    !error.sessionExpired && /contraseña actual/.test(error.message));
  respond(401, "Invalid or expired authentication");
  await assert.rejects(api.getProfile(session), (error) =>
    error.sessionExpired && /Vuelve a iniciar sesión/.test(error.message));
});

test("hora de fin respeta duración y rechaza fechas y franjas inválidas", () => {
  assert.equal(reservationEnd("2026-12-05", "10:15", 90), "11:45:00");
  assert.equal(reservationEnd("2026-12-05", "19:00", 60), "20:00:00");
  assert.throws(() => reservationEnd("2026-02-31", "10:00", 60), /fecha/i);
  assert.throws(() => reservationEnd("2026-12-05", "19:30", 60), /20:00/);
  assert.throws(() => reservationEnd("2026-12-05", "09:59", 60), /10:00/);
  assert.throws(() => reservationEnd("2026-12-06", "10:00", 60), /domingos/);
});
