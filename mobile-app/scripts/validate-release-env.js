const RELEASE_URLS = [
  "EXPO_PUBLIC_VINYL_API_URL",
  "EXPO_PUBLIC_SERVICE_API_URL",
  "EXPO_PUBLIC_USER_API_URL",
  "EXPO_PUBLIC_RESERVATION_API_URL",
  "EXPO_PUBLIC_ORDER_API_URL",
];

function createReleaseManifest(environment = process.env, metadata = {}) {
  return {
    schema_version: 1,
    issue: 35,
    generated_at: new Date().toISOString(),
    source: {
      commit: metadata.commit || environment.GITHUB_SHA || null,
      ref: metadata.ref || environment.GITHUB_REF_NAME || null,
      run_id: metadata.runId || environment.GITHUB_RUN_ID || null,
    },
    urls: validateReleaseEnvironment(environment),
    server_secret_in_client: false,
  };
}

function validateReleaseEnvironment(environment = process.env) {
  const validated = {};
  const errors = [];

  for (const name of RELEASE_URLS) {
    const raw = environment[name]?.trim();
    if (!raw) {
      errors.push(`${name} no está definida.`);
      continue;
    }

    try {
      const url = new URL(raw);
      if (url.protocol !== "https:") errors.push(`${name} debe usar HTTPS.`);
      if (url.username || url.password) errors.push(`${name} no puede incluir credenciales.`);
      if (url.hash || url.search) errors.push(`${name} no puede incluir query ni fragmento.`);
      validated[name] = raw.replace(/\/+$/, "");
    } catch {
      errors.push(`${name} no es una URL válida.`);
    }
  }

  if (errors.length) throw new Error(errors.join("\n"));
  return validated;
}

if (require.main === module) {
  try {
    const validated = validateReleaseEnvironment();
    if (process.env.ANDROID_RELEASE_MANIFEST) {
      const fs = require("node:fs");
      const path = require("node:path");
      const output = process.env.ANDROID_RELEASE_MANIFEST;
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, `${JSON.stringify(createReleaseManifest(), null, 2)}\n`, "utf8");
      console.log(`Manifiesto de configuración sin secretos: ${output}`);
    }
    console.log(`Configuración Android válida: ${Object.keys(validated).length} APIs HTTPS.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { RELEASE_URLS, createReleaseManifest, validateReleaseEnvironment };
