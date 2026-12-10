const test = require("node:test");
const assert = require("node:assert/strict");
global.__DEV__ = true;
process.env.EXPO_PUBLIC_VINYL_API_URL = "http://vinyl-api.test";
process.env.EXPO_PUBLIC_SERVICE_API_URL = "http://service-api.test";
const { fetchCatalog } = require("../src/catalogApi");

test("consulta las listas y el detalle en las APIs correspondientes", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  const urls = [];
  global.fetch = async (url) => {
    urls.push(url);
    return { ok: true, json: async () => url.endsWith("/3") ? { id: 3, name: "Servicio", price: 20, duration_minutes: 60 } : [] };
  };
  assert.deepEqual(await fetchCatalog("vinyls", null), []);
  assert.deepEqual(await fetchCatalog("services", 3), { id: 3, name: "Servicio", price: 20, duration_minutes: 60 });
  assert.deepEqual(urls, ["http://vinyl-api.test/vinyls", "http://service-api.test/services/3"]);
});

test("acepta el contrato de alquiler del catálogo y rechaza valores inválidos", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  const rentable = {
    id: 7, name: "Azul Profundo", author: "Marta Salas", price: 28, stock: 3,
    rental_price: 5, rental_days: 7, rental_available: true,
  };
  global.fetch = async () => ({ ok: true, json: async () => rentable });
  assert.deepEqual(await fetchCatalog("vinyls", 7), rentable);
  global.fetch = async () => ({ ok: true, json: async () => ({ ...rentable, rental_days: 0 }) });
  await assert.rejects(fetchCatalog("vinyls", 7), /respuesta inesperada/);
});

test("comunica errores de conexión, HTTP y respuestas inesperadas", async (t) => {
  const originalFetch = global.fetch;
  t.after(() => { global.fetch = originalFetch; });
  global.fetch = async () => { throw new TypeError("network"); };
  await assert.rejects(fetchCatalog("vinyls", null), /No se pudo conectar/);
  global.fetch = async () => ({ ok: false, status: 404 });
  await assert.rejects(fetchCatalog("vinyls", 99), /404/);
  global.fetch = async () => ({ ok: true, json: async () => ({}) });
  await assert.rejects(fetchCatalog("services", null), /respuesta inesperada/);
  global.fetch = async () => ({ ok: true, json: async () => [{ id: 1, name: "Disco" }] });
  await assert.rejects(fetchCatalog("vinyls", null), /respuesta inesperada/);
});

test("en producción rechaza HTTP antes de enviar una petición de catálogo", async (t) => {
  const originalFetch = global.fetch;
  global.__DEV__ = false;
  global.fetch = () => assert.fail("La petición HTTP no debería salir del cliente");
  t.after(() => { global.__DEV__ = true; global.fetch = originalFetch; });
  await assert.rejects(fetchCatalog("vinyls", null), /HTTPS/);
});
