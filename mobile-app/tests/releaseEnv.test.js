const test = require("node:test");
const assert = require("node:assert/strict");
const {
  RELEASE_URLS, createReleaseManifest, validateReleaseEnvironment,
} = require("../scripts/validate-release-env");

const validEnvironment = Object.fromEntries(RELEASE_URLS.map((name, index) => [
  name, `https://android-test.example/api-${index + 1}/`,
]));

test("acepta exactamente las cuatro API HTTPS de la compilación Android", () => {
  assert.deepEqual(validateReleaseEnvironment(validEnvironment), Object.fromEntries(
    RELEASE_URLS.map((name, index) => [name, `https://android-test.example/api-${index + 1}`]),
  ));
});

test("rechaza una URL ausente o que no use HTTPS", () => {
  const missing = { ...validEnvironment };
  delete missing.EXPO_PUBLIC_USER_API_URL;
  assert.throws(() => validateReleaseEnvironment(missing), /EXPO_PUBLIC_USER_API_URL no está definida/);
  assert.throws(() => validateReleaseEnvironment({
    ...validEnvironment, EXPO_PUBLIC_VINYL_API_URL: "http://android-test.example/vinyls",
  }), /EXPO_PUBLIC_VINYL_API_URL debe usar HTTPS/);
});

test("rechaza credenciales, query y fragmentos en las URL públicas", () => {
  assert.throws(() => validateReleaseEnvironment({
    ...validEnvironment, EXPO_PUBLIC_SERVICE_API_URL: "https://user:pass@example.com/services",
  }), /no puede incluir credenciales/);
  assert.throws(() => validateReleaseEnvironment({
    ...validEnvironment, EXPO_PUBLIC_RESERVATION_API_URL: "https://example.com/reservations?token=secret#x",
  }), /no puede incluir query ni fragmento/);
});

test("la configuración del cliente no contempla la clave JWT del servidor", () => {
  assert.equal(RELEASE_URLS.includes("VINYLLAB_JWT_SECRET"), false);
});

test("el manifiesto registra la compilación y las URL sin secretos", () => {
  const manifest = createReleaseManifest(validEnvironment, {
    commit: "abc123", ref: "yangpeng_dev", runId: "99",
  });
  assert.equal(manifest.issue, 35);
  assert.equal(manifest.source.commit, "abc123");
  assert.equal(manifest.urls.EXPO_PUBLIC_USER_API_URL, "https://android-test.example/api-3");
  assert.equal(manifest.server_secret_in_client, false);
  assert.equal(JSON.stringify(manifest).includes("VINYLLAB_JWT_SECRET"), false);
});
