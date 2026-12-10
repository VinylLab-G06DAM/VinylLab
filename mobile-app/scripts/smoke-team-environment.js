const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { validateReleaseEnvironment } = require("./validate-release-env");

const API_NAMES = {
  vinyls: "EXPO_PUBLIC_VINYL_API_URL",
  services: "EXPO_PUBLIC_SERVICE_API_URL",
  users: "EXPO_PUBLIC_USER_API_URL",
  reservations: "EXPO_PUBLIC_RESERVATION_API_URL",
  orders: "EXPO_PUBLIC_ORDER_API_URL",
};

function apiUrl(base, route) {
  return `${base.replace(/\/+$/, "")}${route}`;
}

async function requestJson(fetchImpl, url, options = {}, expectedStatuses = [200]) {
  const response = await fetchImpl(url, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`${url} devolvió una respuesta que no es JSON.`);
  }
  if (!expectedStatuses.includes(response.status)) {
    const detail = typeof data?.detail === "string" ? `: ${data.detail}` : "";
    const error = new Error(`${options.method || "GET"} ${url} respondió ${response.status}${detail}`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function timeFromMinutes(minutes) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const rest = String(minutes % 60).padStart(2, "0");
  return `${hours}:${rest}:00`;
}

function reservationCandidates(now, durationMinutes) {
  const candidates = [];
  for (let offset = 2; offset <= 30; offset += 1) {
    const date = addDays(now, offset);
    if (date.getUTCDay() === 0) continue;
    for (let start = 10 * 60; start + durationMinutes <= 20 * 60; start += 30) {
      candidates.push({
        reservation_date: isoDate(date),
        starts_at: timeFromMinutes(start),
        ends_at: timeFromMinutes(start + durationMinutes),
      });
    }
  }
  return candidates;
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

async function createAvailableReservation(fetchImpl, baseUrl, token, userId, service, now) {
  for (const candidate of reservationCandidates(now, service.duration_minutes)) {
    const body = { ...candidate, client_id: userId, service_id: service.id, status: "PENDING", notes: "Prueba Android #35" };
    try {
      return await requestJson(fetchImpl, apiUrl(baseUrl, "/postreservation"), {
        method: "POST",
        headers: bearer(token),
        body: JSON.stringify(body),
      }, [201]);
    } catch (error) {
      if (error.status !== 409) throw error;
    }
  }
  throw new Error("No se encontró una franja libre en los próximos 30 días.");
}

async function runTeamEnvironmentSmoke({ environment = process.env, fetchImpl = global.fetch, now = new Date() } = {}) {
  if (typeof fetchImpl !== "function") throw new Error("Esta prueba requiere una implementación de fetch.");
  if (environment.VINYLLAB_JWT_SECRET) {
    throw new Error("VINYLLAB_JWT_SECRET no debe exponerse al proceso del cliente ni a esta prueba.");
  }
  const urls = validateReleaseEnvironment(environment);
  const startedAt = new Date().toISOString();
  const suffix = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const email = `android-issue-35-${suffix}@example.invalid`;
  const password = crypto.randomBytes(18).toString("base64url");

  const vinyls = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.vinyls], "/vinyls"));
  const services = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.services], "/services"));
  if (!Array.isArray(vinyls)) throw new Error("El catálogo de discos no devolvió una lista.");
  if (!Array.isArray(services)) throw new Error("El catálogo de servicios no devolvió una lista.");
  const service = services
    .filter((item) => Number.isInteger(item?.id) && Number.isInteger(item?.duration_minutes) && item.duration_minutes > 0 && item.duration_minutes <= 600)
    .sort((left, right) => left.duration_minutes - right.duration_minutes)[0];
  if (!service) throw new Error("No hay un servicio activo reservable entre 1 y 600 minutos.");
  const vinyl = vinyls.find((item) => Number.isInteger(item?.id) && Number.isInteger(item?.stock) && item.stock > 0);
  if (!vinyl) throw new Error("No hay un disco activo con stock para probar una compra ficticia.");

  const registered = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.users], "/users/register"), {
    method: "POST",
    body: JSON.stringify({ name: "Prueba Android Issue 35", email, password, phone: "600000035" }),
  }, [201]);
  const login = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.users], "/users/login"), {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (!login?.access_token || login?.user?.id !== registered?.id) throw new Error("El acceso no devolvió una sesión válida.");
  const token = login.access_token;
  const profile = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.users], `/users/${registered.id}`), {
    headers: bearer(token),
  });
  if (profile?.id !== registered.id) throw new Error("El perfil no corresponde a la cuenta ficticia.");

  const created = await createAvailableReservation(
    fetchImpl, urls[API_NAMES.reservations], token, registered.id, service, now,
  );
  const listed = await requestJson(
    fetchImpl,
    apiUrl(urls[API_NAMES.reservations], `/getreservations?client_id=${registered.id}`),
    { headers: bearer(token) },
  );
  if (!Array.isArray(listed) || !listed.some((item) => item.id === created.id)) {
    throw new Error("La reserva creada no apareció al consultar las reservas propias.");
  }
  const cancelled = await requestJson(
    fetchImpl,
    apiUrl(urls[API_NAMES.reservations], `/putreservation/${created.id}`),
    {
      method: "PUT",
      headers: bearer(token),
      body: JSON.stringify({ ...created, status: "CANCELLED" }),
    },
  );
  if (cancelled?.status !== "CANCELLED") throw new Error("La API no confirmó la cancelación.");

  const order = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.orders], "/orders"), {
    method: "POST",
    headers: bearer(token),
    body: JSON.stringify({
      idempotency_key: `android-smoke-${suffix}`,
      items: [{ vinyl_id: vinyl.id, quantity: 1 }],
      delivery_method: "PICKUP",
      payment_method: "IN_STORE",
    }),
  }, [201]);
  if (!Number.isInteger(order?.id) || order?.shipping_cost !== 0 || !Number.isFinite(order?.total)) {
    throw new Error("La API de pedidos no devolvió los importes esperados.");
  }
  const orders = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.orders], "/orders"), {
    headers: bearer(token),
  });
  if (!Array.isArray(orders) || !orders.some((item) => item.id === order.id)) {
    throw new Error("El pedido creado no apareció al consultar los pedidos propios.");
  }
  const cancelledOrder = await requestJson(fetchImpl, apiUrl(urls[API_NAMES.orders], `/orders/${order.id}/cancel`), {
    method: "POST", headers: bearer(token),
  });
  if (cancelledOrder?.fulfillment_status !== "CANCELLED") {
    throw new Error("La API no confirmó la cancelación del pedido.");
  }

  return {
    schema_version: 1,
    issue: 35,
    status: "passed",
    started_at: startedAt,
    completed_at: new Date().toISOString(),
    urls,
    checks: {
      vinyl_catalog_items: vinyls.length,
      service_catalog_items: services.length,
      registration: "passed",
      login: "passed",
      profile: "passed",
      reservation_create_list_cancel: "passed",
      order_create_list_cancel: "passed",
    },
    test_data: {
      user_id: registered.id, reservation_id: created.id, reservation_final_status: cancelled.status,
      order_id: order.id, order_final_status: cancelledOrder.fulfillment_status,
    },
  };
}

async function main() {
  const report = await runTeamEnvironmentSmoke();
  const output = process.env.ANDROID_SMOKE_REPORT || path.join(".expo", "team-smoke-report.json");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log(`Prueba del entorno completada. Informe sin credenciales: ${output}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { reservationCandidates, runTeamEnvironmentSmoke };
