<<<<<<< HEAD
var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);
import { app, BrowserWindow, ipcMain } from "electron";
import { fileURLToPath } from "node:url";
import path from "node:path";
const reservationStatuses = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"];
const fulfillmentStatuses = ["PENDING", "PREPARING", "READY", "DELIVERED", "CANCELLED"];
const paymentStatuses = ["PENDING", "PAID", "REFUND_PENDING", "REFUNDED", "CANCELLED"];
const deliveryMethods = ["PICKUP", "SHIPPING"];
const paymentMethods = ["IN_STORE", "ONLINE"];
const environmentKeys = {
  clients: "VINYLLAB_DESKTOP_CLIENTS_API_URL",
  vinyls: "VINYLLAB_DESKTOP_VINYLS_API_URL",
  services: "VINYLLAB_DESKTOP_SERVICES_API_URL",
  reservations: "VINYLLAB_DESKTOP_RESERVATIONS_API_URL",
  orders: "VINYLLAB_DESKTOP_ORDERS_API_URL"
};
function parseBaseUrl(service, isPackaged) {
  var _a;
  const key = environmentKeys[service];
  const rawValue = (_a = process.env[key]) == null ? void 0 : _a.trim();
  if (!rawValue) {
    throw new Error(`Falta la variable de entorno ${key}.`);
  }
  let url;
  try {
    url = new URL(rawValue);
  } catch {
    throw new Error(`${key} debe contener una URL absoluta válida.`);
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error(`${key} debe usar HTTP o HTTPS.`);
  }
  if (isPackaged && url.protocol !== "https:") {
    throw new Error(`${key} debe usar HTTPS en una aplicación empaquetada.`);
  }
  if (url.username || url.password) {
    throw new Error(`${key} no puede incluir credenciales.`);
  }
  if (url.search || url.hash) {
    throw new Error(`${key} no puede incluir parámetros ni fragmentos.`);
  }
  url.pathname = `${url.pathname.replace(/\/$/, "")}/`;
  return url;
}
function loadApiConfig(isPackaged) {
  var _a;
  return {
    clients: parseBaseUrl("clients", isPackaged),
    vinyls: parseBaseUrl("vinyls", isPackaged),
    services: parseBaseUrl("services", isPackaged),
    reservations: parseBaseUrl("reservations", isPackaged),
    orders: ((_a = process.env[environmentKeys.orders]) == null ? void 0 : _a.trim()) ? parseBaseUrl("orders", isPackaged) : null
  };
}
const isRecord$2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value) => typeof value === "string";
const isBoolean = (value) => typeof value === "boolean";
const isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
const isInteger = (value) => Number.isInteger(value);
const isNullableString$1 = (value) => value === null || isString(value);
const isNullableInteger = (value) => value === null || isInteger(value);
const isNullableNumber = (value) => value === null || isFiniteNumber(value);
function propertyOrDefault(record, key, fallback) {
  return key in record ? record[key] : fallback;
}
function isClient(value) {
  if (!isRecord$2(value)) return false;
  return isInteger(value.id) && isString(value.name) && isString(value.email) && isNullableString$1(propertyOrDefault(value, "phone", null)) && isNullableString$1(propertyOrDefault(value, "avatar", null)) && isBoolean(propertyOrDefault(value, "is_active", true));
}
function isClientDeleteResult(value) {
  return isRecord$2(value) && isString(value.message) && isClient(value.client);
}
function isVinyl(value) {
  if (!isRecord$2(value)) return false;
  return isInteger(value.id) && isString(value.name) && isString(value.author) && isFiniteNumber(value.price) && isInteger(propertyOrDefault(value, "stock", 0)) && isBoolean(propertyOrDefault(value, "is_active", true)) && isNullableString$1(propertyOrDefault(value, "genre", null)) && isNullableInteger(propertyOrDefault(value, "release_year", null)) && isNullableString$1(propertyOrDefault(value, "cover_url", null)) && isNullableString$1(propertyOrDefault(value, "description", null)) && isNullableString$1(propertyOrDefault(value, "label", null)) && isNullableNumber(propertyOrDefault(value, "rental_price", null)) && isInteger(propertyOrDefault(value, "rental_days", 7)) && isBoolean(propertyOrDefault(value, "rental_available", true));
}
function isService(value) {
  if (!isRecord$2(value)) return false;
  return isInteger(value.id) && isString(value.name) && isString(propertyOrDefault(value, "description", "")) && isFiniteNumber(value.price) && isInteger(value.duration_minutes) && isBoolean(propertyOrDefault(value, "is_active", true));
}
function normalizeVinyl(value) {
  const record = value;
  return {
    id: value.id,
    name: value.name,
    author: value.author,
    price: value.price,
    stock: propertyOrDefault(record, "stock", 0),
    is_active: propertyOrDefault(record, "is_active", true),
    genre: propertyOrDefault(record, "genre", null),
    release_year: propertyOrDefault(record, "release_year", null),
    cover_url: propertyOrDefault(record, "cover_url", null),
    description: propertyOrDefault(record, "description", null),
    label: propertyOrDefault(record, "label", null),
    rental_price: propertyOrDefault(record, "rental_price", null),
    rental_days: propertyOrDefault(record, "rental_days", 7),
    rental_available: propertyOrDefault(record, "rental_available", true)
  };
}
function normalizeService(value) {
  const record = value;
  return {
    id: value.id,
    name: value.name,
    description: propertyOrDefault(record, "description", ""),
    price: value.price,
    duration_minutes: value.duration_minutes,
    is_active: propertyOrDefault(record, "is_active", true)
  };
}
function isVinylDeleteResult(value) {
  return isRecord$2(value) && isString(value.message) && isVinyl(value.vinyl);
}
function isServiceDeleteResult(value) {
  return isRecord$2(value) && isString(value.message) && isService(value.service);
}
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
function isReservation(value) {
  if (!isRecord$2(value)) return false;
  const status = propertyOrDefault(value, "status", "PENDING");
  return isInteger(propertyOrDefault(value, "id", 0)) && isInteger(value.client_id) && isInteger(value.service_id) && isString(value.reservation_date) && datePattern.test(value.reservation_date) && isString(value.starts_at) && timePattern.test(value.starts_at) && isString(value.ends_at) && timePattern.test(value.ends_at) && isString(status) && reservationStatuses.includes(status) && isNullableString$1(propertyOrDefault(value, "notes", null));
}
function normalizeReservation(value) {
  const record = value;
  return {
    id: propertyOrDefault(record, "id", 0),
    client_id: value.client_id,
    service_id: value.service_id,
    reservation_date: value.reservation_date,
    starts_at: value.starts_at,
    ends_at: value.ends_at,
    status: propertyOrDefault(record, "status", "PENDING"),
    notes: propertyOrDefault(record, "notes", null)
  };
}
function isReservationDeleteResult(value) {
  return isRecord$2(value) && isString(value.message);
}
const isOneOf = (values, value) => isString(value) && values.includes(value);
const orderDateFields = [
  "payment_expires_at",
  "payment_expired_at",
  "paid_at",
  "refund_requested_at",
  "refunded_at",
  "refund_failed_at",
  "cancelled_at"
];
function isOrderLine(value) {
  return isRecord$2(value) && isInteger(value.id) && isInteger(value.vinyl_id) && isString(value.vinyl_name) && isInteger(value.quantity) && isFiniteNumber(value.unit_price) && isFiniteNumber(value.line_total);
}
function isShippingAddress(value) {
  return isRecord$2(value) && ["name", "address", "postal_code", "city", "province", "phone"].every((key) => isString(value[key])) && isString(propertyOrDefault(value, "country", "ES"));
}
function isOrder(value) {
  if (!isRecord$2(value)) return false;
  const nullableRequired = ["shipping_address", ...orderDateFields, "refund_failure_reason"];
  if (!nullableRequired.every((key) => key in value)) return false;
  const address = value.shipping_address;
  return isInteger(value.id) && isInteger(value.client_id) && isOneOf(deliveryMethods, value.delivery_method) && isOneOf(paymentMethods, value.payment_method) && isOneOf(fulfillmentStatuses, value.fulfillment_status) && isOneOf(paymentStatuses, value.payment_status) && isFiniteNumber(value.subtotal) && isFiniteNumber(value.shipping_cost) && isFiniteNumber(value.total) && (address === null || isShippingAddress(address)) && orderDateFields.every((key) => isNullableString$1(value[key])) && isNullableString$1(value.refund_failure_reason) && isString(value.created_at) && isString(value.updated_at) && isArrayOf(value.lines, isOrderLine);
}
function normalizeOrder(value) {
  const record = value;
  const address = propertyOrDefault(record, "shipping_address", null);
  return {
    id: value.id,
    client_id: value.client_id,
    delivery_method: value.delivery_method,
    payment_method: value.payment_method,
    fulfillment_status: value.fulfillment_status,
    payment_status: value.payment_status,
    subtotal: value.subtotal,
    shipping_cost: value.shipping_cost,
    total: value.total,
    shipping_address: address && {
      name: address.name,
      address: address.address,
      postal_code: address.postal_code,
      city: address.city,
      province: address.province,
      phone: address.phone,
      country: propertyOrDefault(address, "country", "ES")
    },
    payment_expires_at: propertyOrDefault(record, "payment_expires_at", null),
    payment_expired_at: propertyOrDefault(record, "payment_expired_at", null),
    paid_at: propertyOrDefault(record, "paid_at", null),
    refund_requested_at: propertyOrDefault(record, "refund_requested_at", null),
    refunded_at: propertyOrDefault(record, "refunded_at", null),
    refund_failed_at: propertyOrDefault(record, "refund_failed_at", null),
    refund_failure_reason: propertyOrDefault(record, "refund_failure_reason", null),
    cancelled_at: propertyOrDefault(record, "cancelled_at", null),
    created_at: value.created_at,
    updated_at: value.updated_at,
    lines: value.lines.map((line) => ({
      id: line.id,
      vinyl_id: line.vinyl_id,
      vinyl_name: line.vinyl_name,
      quantity: line.quantity,
      unit_price: line.unit_price,
      line_total: line.line_total
    }))
  };
}
function isArrayOf(value, guard) {
  return Array.isArray(value) && value.every(guard);
}
function jsonBody(method, body) {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
function errorResult(error) {
  return { ok: false, error };
}
function detailFrom(value) {
  if (!isRecord$2(value)) return void 0;
  if (isString(value.detail)) return value.detail;
  if (Array.isArray(value.detail)) {
    const messages = value.detail.flatMap((item) => {
      if (!isRecord$2(item) || !isString(item.msg)) return [];
      const location = Array.isArray(item.loc) ? item.loc.filter((part) => typeof part === "string" || typeof part === "number").slice(1).join(".") : "";
      return [location ? `${location}: ${item.msg}` : item.msg];
    });
    return messages.length > 0 ? messages.join(" · ") : void 0;
  }
  return void 0;
}
function httpErrorMessage(status, detail) {
  const suffix = detail ? ` ${detail}` : "";
  switch (status) {
    case 400:
      return `La API rechazó los datos enviados.${suffix}`;
    case 404:
      return `El recurso solicitado ya no existe.${suffix}`;
    case 409:
      return `La operación entra en conflicto con los datos actuales.${suffix}`;
    case 422:
      return `Revisa los campos enviados.${suffix}`;
    default:
      return detail ?? `La API respondió con el estado ${status}.`;
  }
}
class DesktopApiClient {
  constructor(config, onSessionEnded) {
    __publicField(this, "session", null);
    __publicField(this, "expiryTimer", null);
    this.config = config;
    this.onSessionEnded = onSessionEnded;
  }
  getPublicSession() {
    if (!this.session) return null;
    if (Date.now() >= this.session.expiresAt) {
      this.clearSession("expired");
      return null;
    }
    return { username: this.session.username, expiresAt: this.session.expiresAt };
  }
  logout() {
    this.clearTimer();
    this.session = null;
  }
  async login(credentials) {
    const result = await this.request("clients", "admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials)
    }, false);
    if (!result.ok) return result;
    const value = result.data;
    if (!isRecord$2(value) || !isString(value.access_token) || value.access_token.length < 1 || propertyOrDefault(value, "token_type", "bearer") !== "bearer" || !isInteger(propertyOrDefault(value, "expires_in", 0)) || value.expires_in <= 0) {
      return errorResult({
        kind: "invalid-response",
        message: "La API de acceso devolvió una respuesta inválida. Puedes intentarlo de nuevo."
      });
    }
    const expiresAt = Date.now() + value.expires_in * 1e3;
    this.session = { token: value.access_token, username: credentials.username, expiresAt };
    this.scheduleExpiry(expiresAt);
    return { ok: true, data: { username: credentials.username, expiresAt } };
  }
  async listClients() {
    return this.list("clients", "clients", isClient, "clientes");
  }
  async getClient(clientId) {
    return this.item("clients", `clients/${clientId}`, { method: "GET" }, isClient, "cliente");
  }
  async createClient(input) {
    return this.item("clients", "clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input)
    }, isClient, "cliente creado");
  }
  async updateClient(clientId, input) {
    return this.item("clients", `clients/${clientId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input)
    }, isClient, "cliente actualizado");
  }
  async deleteClient(clientId) {
    return this.item(
      "clients",
      `clients/${clientId}`,
      { method: "DELETE" },
      isClientDeleteResult,
      "confirmación de baja"
    );
  }
  async listVinyls() {
    const result = await this.list("vinyls", "vinyls", isVinyl, "discos");
    return result.ok ? { ok: true, data: result.data.map(normalizeVinyl) } : result;
  }
  async getVinyl(vinylId) {
    const result = await this.item("vinyls", `vinyls/${vinylId}`, { method: "GET" }, isVinyl, "disco");
    return result.ok ? { ok: true, data: normalizeVinyl(result.data) } : result;
  }
  async createVinyl(input) {
    const result = await this.item("vinyls", "vinyls", jsonBody("POST", input), isVinyl, "disco creado");
    return result.ok ? { ok: true, data: normalizeVinyl(result.data) } : result;
  }
  async updateVinyl(vinylId, input) {
    const result = await this.item("vinyls", `vinyls/${vinylId}`, jsonBody("PUT", input), isVinyl, "disco actualizado");
    return result.ok ? { ok: true, data: normalizeVinyl(result.data) } : result;
  }
  async deleteVinyl(vinylId) {
    const result = await this.item("vinyls", `vinyls/${vinylId}`, { method: "DELETE" }, isVinylDeleteResult, "confirmación de eliminación");
    return result.ok ? { ok: true, data: { message: result.data.message, vinyl: normalizeVinyl(result.data.vinyl) } } : result;
  }
  async listServices() {
    const result = await this.list("services", "services", isService, "servicios");
    return result.ok ? { ok: true, data: result.data.map(normalizeService) } : result;
  }
  async getService(serviceId) {
    const result = await this.item("services", `services/${serviceId}`, { method: "GET" }, isService, "servicio");
    return result.ok ? { ok: true, data: normalizeService(result.data) } : result;
  }
  async createService(input) {
    const result = await this.item("services", "services", jsonBody("POST", input), isService, "servicio creado");
    return result.ok ? { ok: true, data: normalizeService(result.data) } : result;
  }
  async updateService(serviceId, input) {
    const result = await this.item("services", `services/${serviceId}`, jsonBody("PUT", input), isService, "servicio actualizado");
    return result.ok ? { ok: true, data: normalizeService(result.data) } : result;
  }
  async deactivateService(serviceId) {
    const result = await this.item("services", `services/${serviceId}/deactivate`, { method: "PATCH" }, isService, "servicio desactivado");
    return result.ok ? { ok: true, data: normalizeService(result.data) } : result;
  }
  async deleteService(serviceId) {
    const result = await this.item("services", `services/${serviceId}`, { method: "DELETE" }, isServiceDeleteResult, "confirmación de eliminación");
    return result.ok ? { ok: true, data: { message: result.data.message, service: normalizeService(result.data.service) } } : result;
  }
  async listReservations(filters) {
    const parameters = new URLSearchParams();
    if ((filters == null ? void 0 : filters.clientId) !== void 0) parameters.set("client_id", String(filters.clientId));
    if (filters == null ? void 0 : filters.date) parameters.set("date", filters.date);
    const query = parameters.size > 0 ? `?${parameters.toString()}` : "";
    const result = await this.list("reservations", `getreservations${query}`, isReservation, "reservas");
    return result.ok ? { ok: true, data: result.data.map(normalizeReservation) } : result;
  }
  async getReservation(reservationId) {
    const result = await this.item("reservations", `getreservations/${reservationId}`, { method: "GET" }, isReservation, "reserva");
    return result.ok ? { ok: true, data: normalizeReservation(result.data) } : result;
  }
  async createReservation(input) {
    const result = await this.item("reservations", "postreservation", jsonBody("POST", input), isReservation, "reserva creada");
    return result.ok ? { ok: true, data: normalizeReservation(result.data) } : result;
  }
  async updateReservation(reservationId, input) {
    const result = await this.item("reservations", `putreservation/${reservationId}`, jsonBody("PUT", input), isReservation, "reserva actualizada");
    return result.ok ? { ok: true, data: normalizeReservation(result.data) } : result;
  }
  async deleteReservation(reservationId) {
    return this.item("reservations", `deletereservation/${reservationId}`, { method: "DELETE" }, isReservationDeleteResult, "confirmación de eliminación");
  }
  async listOrders() {
    const result = await this.list("orders", "orders", isOrder, "pedidos");
    return result.ok ? { ok: true, data: result.data.map(normalizeOrder) } : result;
  }
  async getOrder(orderId) {
    const result = await this.item("orders", `orders/${orderId}`, { method: "GET" }, isOrder, "pedido");
    return result.ok ? { ok: true, data: normalizeOrder(result.data) } : result;
  }
  async updateOrderFulfillment(orderId, status) {
    const result = await this.item("orders", `orders/${orderId}/fulfillment`, jsonBody("PUT", { status }), isOrder, "pedido actualizado");
    return result.ok ? { ok: true, data: normalizeOrder(result.data) } : result;
  }
  async updateOrderPayment(orderId, status) {
    const result = await this.item("orders", `orders/${orderId}/payment`, jsonBody("PUT", { status }), isOrder, "pedido actualizado");
    return result.ok ? { ok: true, data: normalizeOrder(result.data) } : result;
  }
  async item(service, path2, init, guard, label) {
    const result = await this.request(service, path2, init, true);
    if (!result.ok) return result;
    if (!guard(result.data)) {
      return errorResult({
        kind: "invalid-response",
        message: `La API devolvió ${label} con un formato inesperado. Puedes volver a intentarlo.`
      });
    }
    return { ok: true, data: result.data };
  }
  async list(service, path2, guard, label) {
    const result = await this.request(service, path2, { method: "GET" }, true);
    if (!result.ok) return result;
    if (!isArrayOf(result.data, guard)) {
      return errorResult({
        kind: "invalid-response",
        message: `La API devolvió ${label} con un formato inesperado. Puedes volver a intentarlo.`
      });
    }
    return { ok: true, data: result.data };
  }
  async request(service, path2, init, authenticated) {
    const headers = new Headers(init.headers);
    if (authenticated) {
      const session = this.getPublicSession();
      if (!session || !this.session) {
        return errorResult({ kind: "unauthorized", message: "La sesión administrativa ha caducado." });
      }
      headers.set("Authorization", `Bearer ${this.session.token}`);
    }
    let response;
    const baseUrl = this.config[service];
    if (!baseUrl) {
      return errorResult({
        kind: "configuration",
        message: `La API de ${service === "orders" ? "pedidos" : service} no está configurada. Define ${environmentKeys[service]} y reinicia la aplicación.`
      });
    }
    try {
      response = await fetch(new URL(path2, baseUrl), { ...init, headers });
    } catch {
      return errorResult({
        kind: "network",
        message: "No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo."
      });
    }
    if (response.status === 401) {
      if (authenticated) this.clearSession("unauthorized");
      return errorResult({
        kind: "unauthorized",
        status: 401,
        message: authenticated ? "La sesión ya no es válida. Inicia sesión de nuevo." : "El usuario o la contraseña no son válidos."
      });
    }
    let data = null;
    if (response.status !== 204) {
      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.toLowerCase().includes("application/json")) {
        return errorResult({
          kind: "invalid-response",
          status: response.status,
          message: "La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo."
        });
      }
      try {
        data = await response.json();
      } catch {
        return errorResult({
          kind: "invalid-response",
          status: response.status,
          message: "La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo."
        });
      }
    }
    if (!response.ok) {
      const detail = detailFrom(data);
      return errorResult({
        kind: "http",
        status: response.status,
        message: httpErrorMessage(response.status, detail)
      });
    }
    return { ok: true, data };
  }
  scheduleExpiry(expiresAt) {
    this.clearTimer();
    const delay = Math.max(0, expiresAt - Date.now());
    this.expiryTimer = setTimeout(() => this.clearSession("expired"), delay);
  }
  clearSession(reason) {
    const hadSession = this.session !== null;
    this.clearTimer();
    this.session = null;
    if (hadSession) this.onSessionEnded(reason);
  }
  clearTimer() {
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    this.expiryTimer = null;
  }
}
const vinylKeys = [
  "name",
  "author",
  "price",
  "stock",
  "is_active",
  "genre",
  "release_year",
  "cover_url",
  "description",
  "label",
  "rental_price",
  "rental_days",
  "rental_available"
];
const serviceKeys = ["name", "description", "price", "duration_minutes", "is_active"];
const FIRST_LP_YEAR = 1948;
function isRecord$1(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasExactKeys(value, keys) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => key in value);
}
const isNonEmptyText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
const isOptionalText = (value, max) => value === null || typeof value === "string" && value.length <= max;
const isNonNegativeNumber = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
const isIntegerInRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
function isEntityId(value) {
  return Number.isInteger(value) && value > 0;
}
function isVinylInput(value, currentYear = (/* @__PURE__ */ new Date()).getFullYear()) {
  if (!isRecord$1(value) || !hasExactKeys(value, vinylKeys)) return false;
  return isNonEmptyText(value.name, 200) && isNonEmptyText(value.author, 200) && isNonNegativeNumber(value.price) && isIntegerInRange(value.stock, 0, Number.MAX_SAFE_INTEGER) && typeof value.is_active === "boolean" && isOptionalText(value.genre, 100) && (value.release_year === null || isIntegerInRange(value.release_year, FIRST_LP_YEAR, currentYear)) && (value.cover_url === null || typeof value.cover_url === "string" && /^https?:\/\//.test(value.cover_url)) && isOptionalText(value.description, 2e3) && isOptionalText(value.label, 100) && (value.rental_price === null || isNonNegativeNumber(value.rental_price)) && isIntegerInRange(value.rental_days, 1, 30) && typeof value.rental_available === "boolean";
}
function isServiceInput(value) {
  if (!isRecord$1(value) || !hasExactKeys(value, serviceKeys)) return false;
  return isNonEmptyText(value.name, 150) && typeof value.description === "string" && isNonNegativeNumber(value.price) && isIntegerInRange(value.duration_minutes, 1, 1440) && typeof value.is_active === "boolean";
}
const reservationKeys = ["client_id", "service_id", "reservation_date", "starts_at", "ends_at", "status", "notes"];
function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}
const isTime = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);
function isReservationInput(value) {
  if (!isRecord$1(value) || !hasExactKeys(value, reservationKeys)) return false;
  return isEntityId(value.client_id) && isEntityId(value.service_id) && isIsoDate(value.reservation_date) && isTime(value.starts_at) && isTime(value.ends_at) && typeof value.status === "string" && reservationStatuses.includes(value.status) && (value.notes === null || typeof value.notes === "string");
}
function isReservationFilters(value) {
  if (value === void 0) return true;
  if (!isRecord$1(value)) return false;
  if (!Object.keys(value).every((key) => ["clientId", "date"].includes(key))) return false;
  if ("clientId" in value && !isEntityId(value.clientId)) return false;
  if ("date" in value && !isIsoDate(value.date)) return false;
  return true;
}
function isFulfillmentTarget(value) {
  return value === "PREPARING" || value === "READY" || value === "DELIVERED";
}
function isPaymentTarget(value) {
  return value === "PAID" || value === "REFUNDED";
}
const __dirname$1 = path.dirname(fileURLToPath(import.meta.url));
process.env.APP_ROOT = path.join(__dirname$1, "..");
const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
const MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron");
const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");
const publicDirectory = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, "public") : RENDERER_DIST;
process.env.VITE_PUBLIC = publicDirectory;
let win = null;
let apiClient = null;
let configurationMessage = "";
function configurationError() {
  return {
    ok: false,
    error: {
      kind: "configuration",
      message: configurationMessage || "No se pudo cargar la configuración de las APIs."
    }
  };
}
function invalidRequest(message) {
  return { ok: false, error: { kind: "invalid-request", message } };
}
function createApiClient() {
  try {
    const config = loadApiConfig(app.isPackaged);
    apiClient = new DesktopApiClient(config, (reason) => {
      win == null ? void 0 : win.webContents.send("session:ended", reason);
    });
    configurationMessage = "";
  } catch (error) {
    apiClient = null;
    configurationMessage = error instanceof Error ? error.message : "La configuración de las APIs no es válida.";
  }
}
function isAdminCredentials(value) {
  if (typeof value !== "object" || value === null) return false;
  const credentials = value;
  return typeof credentials.username === "string" && credentials.username.trim().length > 0 && credentials.username.length <= 128 && typeof credentials.password === "string" && credentials.password.length > 0 && credentials.password.length <= 256;
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isClientId(value) {
  return Number.isInteger(value) && value > 0;
}
function isNullableString(value) {
  return value === null || typeof value === "string";
}
function isClientCreateInput(value) {
  if (!isRecord(value)) return false;
  const allowed = /* @__PURE__ */ new Set(["name", "email", "password", "phone", "avatar", "is_active"]);
  return Object.keys(value).every((key) => allowed.has(key)) && typeof value.name === "string" && value.name.trim().length > 0 && value.name.length <= 160 && typeof value.email === "string" && value.email.trim().length >= 3 && value.email.length <= 254 && typeof value.password === "string" && value.password.length >= 4 && value.password.length <= 256 && isNullableString(value.phone) && isNullableString(value.avatar) && typeof value.is_active === "boolean";
}
function isClientUpdateInput(value) {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  const allowed = /* @__PURE__ */ new Set(["name", "email", "phone", "avatar", "is_active"]);
  if (keys.length === 0 || !keys.every((key) => allowed.has(key))) return false;
  if ("name" in value && (typeof value.name !== "string" || value.name.trim().length === 0 || value.name.length > 160)) return false;
  if ("email" in value && (typeof value.email !== "string" || value.email.trim().length < 3 || value.email.length > 254)) return false;
  if ("phone" in value && !isNullableString(value.phone)) return false;
  if ("avatar" in value && !isNullableString(value.avatar)) return false;
  if ("is_active" in value && typeof value.is_active !== "boolean") return false;
  return true;
}
function registerIpcHandlers() {
  ipcMain.handle("session:get", () => (apiClient == null ? void 0 : apiClient.getPublicSession()) ?? null);
  ipcMain.handle("session:login", async (_event, credentials) => {
    if (!isAdminCredentials(credentials)) {
      return {
        ok: false,
        error: { kind: "invalid-request", message: "Introduce un usuario y una contraseña válidos." }
      };
    }
    return apiClient ? apiClient.login(credentials) : configurationError();
  });
  ipcMain.handle("session:logout", () => {
    apiClient == null ? void 0 : apiClient.logout();
  });
  ipcMain.handle("clients:list", () => apiClient ? apiClient.listClients() : configurationError());
  ipcMain.handle("clients:get", (_event, clientId) => {
    if (!isClientId(clientId)) return invalidRequest("El identificador del cliente no es válido.");
    return apiClient ? apiClient.getClient(clientId) : configurationError();
  });
  ipcMain.handle("clients:create", (_event, input) => {
    if (!isClientCreateInput(input)) return invalidRequest("Los datos del cliente no son válidos.");
    return apiClient ? apiClient.createClient(input) : configurationError();
  });
  ipcMain.handle("clients:update", (_event, clientId, input) => {
    if (!isClientId(clientId) || !isClientUpdateInput(input)) {
      return invalidRequest("Los datos para actualizar el cliente no son válidos.");
    }
    return apiClient ? apiClient.updateClient(clientId, input) : configurationError();
  });
  ipcMain.handle("clients:remove", (_event, clientId) => {
    if (!isClientId(clientId)) return invalidRequest("El identificador del cliente no es válido.");
    return apiClient ? apiClient.deleteClient(clientId) : configurationError();
  });
  ipcMain.handle("vinyls:list", () => apiClient ? apiClient.listVinyls() : configurationError());
  ipcMain.handle("vinyls:get", (_event, vinylId) => {
    if (!isEntityId(vinylId)) return invalidRequest("El identificador del disco no es válido.");
    return apiClient ? apiClient.getVinyl(vinylId) : configurationError();
  });
  ipcMain.handle("vinyls:create", (_event, input) => {
    if (!isVinylInput(input)) return invalidRequest("Los datos del disco no son válidos.");
    return apiClient ? apiClient.createVinyl(input) : configurationError();
  });
  ipcMain.handle("vinyls:update", (_event, vinylId, input) => {
    if (!isEntityId(vinylId) || !isVinylInput(input)) {
      return invalidRequest("Los datos para actualizar el disco no son válidos.");
    }
    return apiClient ? apiClient.updateVinyl(vinylId, input) : configurationError();
  });
  ipcMain.handle("vinyls:remove", (_event, vinylId) => {
    if (!isEntityId(vinylId)) return invalidRequest("El identificador del disco no es válido.");
    return apiClient ? apiClient.deleteVinyl(vinylId) : configurationError();
  });
  ipcMain.handle("services:list", () => apiClient ? apiClient.listServices() : configurationError());
  ipcMain.handle("services:get", (_event, serviceId) => {
    if (!isEntityId(serviceId)) return invalidRequest("El identificador del servicio no es válido.");
    return apiClient ? apiClient.getService(serviceId) : configurationError();
  });
  ipcMain.handle("services:create", (_event, input) => {
    if (!isServiceInput(input)) return invalidRequest("Los datos del servicio no son válidos.");
    return apiClient ? apiClient.createService(input) : configurationError();
  });
  ipcMain.handle("services:update", (_event, serviceId, input) => {
    if (!isEntityId(serviceId) || !isServiceInput(input)) {
      return invalidRequest("Los datos para actualizar el servicio no son válidos.");
    }
    return apiClient ? apiClient.updateService(serviceId, input) : configurationError();
  });
  ipcMain.handle("services:deactivate", (_event, serviceId) => {
    if (!isEntityId(serviceId)) return invalidRequest("El identificador del servicio no es válido.");
    return apiClient ? apiClient.deactivateService(serviceId) : configurationError();
  });
  ipcMain.handle("services:remove", (_event, serviceId) => {
    if (!isEntityId(serviceId)) return invalidRequest("El identificador del servicio no es válido.");
    return apiClient ? apiClient.deleteService(serviceId) : configurationError();
  });
  ipcMain.handle("reservations:list", (_event, filters) => {
    if (!isReservationFilters(filters)) return invalidRequest("Los filtros de reservas no son válidos.");
    return apiClient ? apiClient.listReservations(filters) : configurationError();
  });
  ipcMain.handle("reservations:get", (_event, reservationId) => {
    if (!isEntityId(reservationId)) return invalidRequest("El identificador de la reserva no es válido.");
    return apiClient ? apiClient.getReservation(reservationId) : configurationError();
  });
  ipcMain.handle("reservations:create", (_event, input) => {
    if (!isReservationInput(input)) return invalidRequest("Los datos de la reserva no son válidos.");
    return apiClient ? apiClient.createReservation(input) : configurationError();
  });
  ipcMain.handle("reservations:update", (_event, reservationId, input) => {
    if (!isEntityId(reservationId) || !isReservationInput(input)) {
      return invalidRequest("Los datos para actualizar la reserva no son válidos.");
    }
    return apiClient ? apiClient.updateReservation(reservationId, input) : configurationError();
  });
  ipcMain.handle("reservations:remove", (_event, reservationId) => {
    if (!isEntityId(reservationId)) return invalidRequest("El identificador de la reserva no es válido.");
    return apiClient ? apiClient.deleteReservation(reservationId) : configurationError();
  });
  ipcMain.handle("orders:list", () => apiClient ? apiClient.listOrders() : configurationError());
  ipcMain.handle("orders:get", (_event, orderId) => {
    if (!isEntityId(orderId)) return invalidRequest("El identificador del pedido no es válido.");
    return apiClient ? apiClient.getOrder(orderId) : configurationError();
  });
  ipcMain.handle("orders:fulfillment", (_event, orderId, status) => {
    if (!isEntityId(orderId) || !isFulfillmentTarget(status)) return invalidRequest("El cambio de preparación no es válido.");
    return apiClient ? apiClient.updateOrderFulfillment(orderId, status) : configurationError();
  });
  ipcMain.handle("orders:payment", (_event, orderId, status) => {
    if (!isEntityId(orderId) || !isPaymentTarget(status)) return invalidRequest("El cambio de pago no es válido.");
    return apiClient ? apiClient.updateOrderPayment(orderId, status) : configurationError();
  });
}
function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 1024,
    minWidth: 1024,
    minHeight: 720,
    useContentSize: true,
    backgroundColor: "#f4f6f9",
    icon: path.join(publicDirectory, "electron-vite.svg"),
    webPreferences: {
      preload: path.join(__dirname$1, "preload.mjs"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  if (VITE_DEV_SERVER_URL) {
    void win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    void win.loadFile(path.join(RENDERER_DIST, "index.html"));
  }
}
app.on("window-all-closed", () => {
  apiClient == null ? void 0 : apiClient.logout();
  if (process.platform !== "darwin") {
    app.quit();
    win = null;
  }
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
app.whenReady().then(() => {
  createApiClient();
  registerIpcHandlers();
  createWindow();
});
export {
  MAIN_DIST,
  RENDERER_DIST,
  VITE_DEV_SERVER_URL
=======
import { BrowserWindow, app, ipcMain } from "electron";
import { fileURLToPath } from "node:url";
import path from "node:path";
// src/contracts.ts
var reservationStatuses = [
	"PENDING",
	"CONFIRMED",
	"CANCELLED",
	"COMPLETED"
];
var fulfillmentStatuses = [
	"PENDING",
	"PREPARING",
	"READY",
	"DELIVERED",
	"CANCELLED"
];
var paymentStatuses = [
	"PENDING",
	"PAID",
	"REFUND_PENDING",
	"REFUNDED",
	"CANCELLED"
];
var deliveryMethods = ["PICKUP", "SHIPPING"];
var paymentMethods = ["IN_STORE", "ONLINE"];
// electron/config.ts
var environmentKeys = {
	clients: "VINYLLAB_DESKTOP_CLIENTS_API_URL",
	vinyls: "VINYLLAB_DESKTOP_VINYLS_API_URL",
	services: "VINYLLAB_DESKTOP_SERVICES_API_URL",
	reservations: "VINYLLAB_DESKTOP_RESERVATIONS_API_URL",
	orders: "VINYLLAB_DESKTOP_ORDERS_API_URL"
>>>>>>> c55b0d13fc9f8e3dfb8c9d8355b853935244740c
};
function parseBaseUrl(service, isPackaged) {
	const key = environmentKeys[service];
	const rawValue = process.env[key]?.trim();
	if (!rawValue) throw new Error(`Falta la variable de entorno ${key}.`);
	let url;
	try {
		url = new URL(rawValue);
	} catch {
		throw new Error(`${key} debe contener una URL absoluta válida.`);
	}
	if (!["http:", "https:"].includes(url.protocol)) throw new Error(`${key} debe usar HTTP o HTTPS.`);
	if (isPackaged && url.protocol !== "https:") throw new Error(`${key} debe usar HTTPS en una aplicación empaquetada.`);
	if (url.username || url.password) throw new Error(`${key} no puede incluir credenciales.`);
	if (url.search || url.hash) throw new Error(`${key} no puede incluir parámetros ni fragmentos.`);
	url.pathname = `${url.pathname.replace(/\/$/, "")}/`;
	return url;
}
function loadApiConfig(isPackaged) {
	return {
		clients: parseBaseUrl("clients", isPackaged),
		vinyls: parseBaseUrl("vinyls", isPackaged),
		services: parseBaseUrl("services", isPackaged),
		reservations: parseBaseUrl("reservations", isPackaged),
		orders: process.env[environmentKeys.orders]?.trim() ? parseBaseUrl("orders", isPackaged) : null
	};
}
// electron/api-client.ts
var isRecord$2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isString = (value) => typeof value === "string";
var isBoolean = (value) => typeof value === "boolean";
var isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
var isInteger = (value) => Number.isInteger(value);
var isNullableString$1 = (value) => value === null || isString(value);
var isNullableInteger = (value) => value === null || isInteger(value);
var isNullableNumber = (value) => value === null || isFiniteNumber(value);
function propertyOrDefault(record, key, fallback) {
	return key in record ? record[key] : fallback;
}
function isClient(value) {
	if (!isRecord$2(value)) return false;
	return isInteger(value.id) && isString(value.name) && isString(value.email) && isNullableString$1(propertyOrDefault(value, "phone", null)) && isNullableString$1(propertyOrDefault(value, "avatar", null)) && isBoolean(propertyOrDefault(value, "is_active", true));
}
function isClientDeleteResult(value) {
	return isRecord$2(value) && isString(value.message) && isClient(value.client);
}
function isVinyl(value) {
	if (!isRecord$2(value)) return false;
	return isInteger(value.id) && isString(value.name) && isString(value.author) && isFiniteNumber(value.price) && isInteger(propertyOrDefault(value, "stock", 0)) && isBoolean(propertyOrDefault(value, "is_active", true)) && isNullableString$1(propertyOrDefault(value, "genre", null)) && isNullableInteger(propertyOrDefault(value, "release_year", null)) && isNullableString$1(propertyOrDefault(value, "cover_url", null)) && isNullableString$1(propertyOrDefault(value, "description", null)) && isNullableString$1(propertyOrDefault(value, "label", null)) && isNullableNumber(propertyOrDefault(value, "rental_price", null)) && isInteger(propertyOrDefault(value, "rental_days", 7)) && isBoolean(propertyOrDefault(value, "rental_available", true));
}
function isService(value) {
	if (!isRecord$2(value)) return false;
	return isInteger(value.id) && isString(value.name) && isString(propertyOrDefault(value, "description", "")) && isFiniteNumber(value.price) && isInteger(value.duration_minutes) && isBoolean(propertyOrDefault(value, "is_active", true));
}
function normalizeVinyl(value) {
	const record = value;
	return {
		id: value.id,
		name: value.name,
		author: value.author,
		price: value.price,
		stock: propertyOrDefault(record, "stock", 0),
		is_active: propertyOrDefault(record, "is_active", true),
		genre: propertyOrDefault(record, "genre", null),
		release_year: propertyOrDefault(record, "release_year", null),
		cover_url: propertyOrDefault(record, "cover_url", null),
		description: propertyOrDefault(record, "description", null),
		label: propertyOrDefault(record, "label", null),
		rental_price: propertyOrDefault(record, "rental_price", null),
		rental_days: propertyOrDefault(record, "rental_days", 7),
		rental_available: propertyOrDefault(record, "rental_available", true)
	};
}
function normalizeService(value) {
	const record = value;
	return {
		id: value.id,
		name: value.name,
		description: propertyOrDefault(record, "description", ""),
		price: value.price,
		duration_minutes: value.duration_minutes,
		is_active: propertyOrDefault(record, "is_active", true)
	};
}
function isVinylDeleteResult(value) {
	return isRecord$2(value) && isString(value.message) && isVinyl(value.vinyl);
}
function isServiceDeleteResult(value) {
	return isRecord$2(value) && isString(value.message) && isService(value.service);
}
var datePattern = /^\d{4}-\d{2}-\d{2}$/;
var timePattern = /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
function isReservation(value) {
	if (!isRecord$2(value)) return false;
	const status = propertyOrDefault(value, "status", "PENDING");
	return isInteger(propertyOrDefault(value, "id", 0)) && isInteger(value.client_id) && isInteger(value.service_id) && isString(value.reservation_date) && datePattern.test(value.reservation_date) && isString(value.starts_at) && timePattern.test(value.starts_at) && isString(value.ends_at) && timePattern.test(value.ends_at) && isString(status) && reservationStatuses.includes(status) && isNullableString$1(propertyOrDefault(value, "notes", null));
}
function normalizeReservation(value) {
	const record = value;
	return {
		id: propertyOrDefault(record, "id", 0),
		client_id: value.client_id,
		service_id: value.service_id,
		reservation_date: value.reservation_date,
		starts_at: value.starts_at,
		ends_at: value.ends_at,
		status: propertyOrDefault(record, "status", "PENDING"),
		notes: propertyOrDefault(record, "notes", null)
	};
}
function isReservationDeleteResult(value) {
	return isRecord$2(value) && isString(value.message);
}
var isOneOf = (values, value) => isString(value) && values.includes(value);
var orderDateFields = [
	"payment_expires_at",
	"payment_expired_at",
	"paid_at",
	"refund_requested_at",
	"refunded_at",
	"refund_failed_at",
	"cancelled_at"
];
function isOrderLine(value) {
	return isRecord$2(value) && isInteger(value.id) && isInteger(value.vinyl_id) && isString(value.vinyl_name) && isInteger(value.quantity) && isFiniteNumber(value.unit_price) && isFiniteNumber(value.line_total);
}
function isShippingAddress(value) {
	return isRecord$2(value) && [
		"name",
		"address",
		"postal_code",
		"city",
		"province",
		"phone"
	].every((key) => isString(value[key])) && isString(propertyOrDefault(value, "country", "ES"));
}
function isOrder(value) {
	if (!isRecord$2(value)) return false;
	if (![
		"shipping_address",
		...orderDateFields,
		"refund_failure_reason"
	].every((key) => key in value)) return false;
	const address = value.shipping_address;
	return isInteger(value.id) && isInteger(value.client_id) && isOneOf(deliveryMethods, value.delivery_method) && isOneOf(paymentMethods, value.payment_method) && isOneOf(fulfillmentStatuses, value.fulfillment_status) && isOneOf(paymentStatuses, value.payment_status) && isFiniteNumber(value.subtotal) && isFiniteNumber(value.shipping_cost) && isFiniteNumber(value.total) && (address === null || isShippingAddress(address)) && orderDateFields.every((key) => isNullableString$1(value[key])) && isNullableString$1(value.refund_failure_reason) && isString(value.created_at) && isString(value.updated_at) && isArrayOf(value.lines, isOrderLine);
}
function normalizeOrder(value) {
	const record = value;
	const address = propertyOrDefault(record, "shipping_address", null);
	return {
		id: value.id,
		client_id: value.client_id,
		delivery_method: value.delivery_method,
		payment_method: value.payment_method,
		fulfillment_status: value.fulfillment_status,
		payment_status: value.payment_status,
		subtotal: value.subtotal,
		shipping_cost: value.shipping_cost,
		total: value.total,
		shipping_address: address && {
			name: address.name,
			address: address.address,
			postal_code: address.postal_code,
			city: address.city,
			province: address.province,
			phone: address.phone,
			country: propertyOrDefault(address, "country", "ES")
		},
		payment_expires_at: propertyOrDefault(record, "payment_expires_at", null),
		payment_expired_at: propertyOrDefault(record, "payment_expired_at", null),
		paid_at: propertyOrDefault(record, "paid_at", null),
		refund_requested_at: propertyOrDefault(record, "refund_requested_at", null),
		refunded_at: propertyOrDefault(record, "refunded_at", null),
		refund_failed_at: propertyOrDefault(record, "refund_failed_at", null),
		refund_failure_reason: propertyOrDefault(record, "refund_failure_reason", null),
		cancelled_at: propertyOrDefault(record, "cancelled_at", null),
		created_at: value.created_at,
		updated_at: value.updated_at,
		lines: value.lines.map((line) => ({
			id: line.id,
			vinyl_id: line.vinyl_id,
			vinyl_name: line.vinyl_name,
			quantity: line.quantity,
			unit_price: line.unit_price,
			line_total: line.line_total
		}))
	};
}
function isArrayOf(value, guard) {
	return Array.isArray(value) && value.every(guard);
}
function jsonBody(method, body) {
	return {
		method,
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body)
	};
}
function errorResult(error) {
	return {
		ok: false,
		error
	};
}
function detailFrom(value) {
	if (!isRecord$2(value)) return void 0;
	if (isString(value.detail)) return value.detail;
	if (Array.isArray(value.detail)) {
		const messages = value.detail.flatMap((item) => {
			if (!isRecord$2(item) || !isString(item.msg)) return [];
			const location = Array.isArray(item.loc) ? item.loc.filter((part) => typeof part === "string" || typeof part === "number").slice(1).join(".") : "";
			return [location ? `${location}: ${item.msg}` : item.msg];
		});
		return messages.length > 0 ? messages.join(" · ") : void 0;
	}
}
function httpErrorMessage(status, detail) {
	const suffix = detail ? ` ${detail}` : "";
	switch (status) {
		case 400: return `La API rechazó los datos enviados.${suffix}`;
		case 404: return `El recurso solicitado ya no existe.${suffix}`;
		case 409: return `La operación entra en conflicto con los datos actuales.${suffix}`;
		case 422: return `Revisa los campos enviados.${suffix}`;
		default: return detail ?? `La API respondió con el estado ${status}.`;
	}
}
var DesktopApiClient = class {
	config;
	onSessionEnded;
	session = null;
	expiryTimer = null;
	constructor(config, onSessionEnded) {
		this.config = config;
		this.onSessionEnded = onSessionEnded;
	}
	getPublicSession() {
		if (!this.session) return null;
		if (Date.now() >= this.session.expiresAt) {
			this.clearSession("expired");
			return null;
		}
		return {
			username: this.session.username,
			expiresAt: this.session.expiresAt
		};
	}
	logout() {
		this.clearTimer();
		this.session = null;
	}
	async login(credentials) {
		const result = await this.request("clients", "admin/login", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(credentials)
		}, false);
		if (!result.ok) return result;
		const value = result.data;
		if (!isRecord$2(value) || !isString(value.access_token) || value.access_token.length < 1 || propertyOrDefault(value, "token_type", "bearer") !== "bearer" || !isInteger(propertyOrDefault(value, "expires_in", 0)) || value.expires_in <= 0) return errorResult({
			kind: "invalid-response",
			message: "La API de acceso devolvió una respuesta inválida. Puedes intentarlo de nuevo."
		});
		const expiresAt = Date.now() + value.expires_in * 1e3;
		this.session = {
			token: value.access_token,
			username: credentials.username,
			expiresAt
		};
		this.scheduleExpiry(expiresAt);
		return {
			ok: true,
			data: {
				username: credentials.username,
				expiresAt
			}
		};
	}
	async listClients() {
		return this.list("clients", "clients", isClient, "clientes");
	}
	async getClient(clientId) {
		return this.item("clients", `clients/${clientId}`, { method: "GET" }, isClient, "cliente");
	}
	async createClient(input) {
		return this.item("clients", "clients", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input)
		}, isClient, "cliente creado");
	}
	async updateClient(clientId, input) {
		return this.item("clients", `clients/${clientId}`, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(input)
		}, isClient, "cliente actualizado");
	}
	async deleteClient(clientId) {
		return this.item("clients", `clients/${clientId}`, { method: "DELETE" }, isClientDeleteResult, "confirmación de baja");
	}
	async listVinyls() {
		const result = await this.list("vinyls", "vinyls", isVinyl, "discos");
		return result.ok ? {
			ok: true,
			data: result.data.map(normalizeVinyl)
		} : result;
	}
	async getVinyl(vinylId) {
		const result = await this.item("vinyls", `vinyls/${vinylId}`, { method: "GET" }, isVinyl, "disco");
		return result.ok ? {
			ok: true,
			data: normalizeVinyl(result.data)
		} : result;
	}
	async createVinyl(input) {
		const result = await this.item("vinyls", "vinyls", jsonBody("POST", input), isVinyl, "disco creado");
		return result.ok ? {
			ok: true,
			data: normalizeVinyl(result.data)
		} : result;
	}
	async updateVinyl(vinylId, input) {
		const result = await this.item("vinyls", `vinyls/${vinylId}`, jsonBody("PUT", input), isVinyl, "disco actualizado");
		return result.ok ? {
			ok: true,
			data: normalizeVinyl(result.data)
		} : result;
	}
	async deleteVinyl(vinylId) {
		const result = await this.item("vinyls", `vinyls/${vinylId}`, { method: "DELETE" }, isVinylDeleteResult, "confirmación de eliminación");
		return result.ok ? {
			ok: true,
			data: {
				message: result.data.message,
				vinyl: normalizeVinyl(result.data.vinyl)
			}
		} : result;
	}
	async listServices() {
		const result = await this.list("services", "services", isService, "servicios");
		return result.ok ? {
			ok: true,
			data: result.data.map(normalizeService)
		} : result;
	}
	async getService(serviceId) {
		const result = await this.item("services", `services/${serviceId}`, { method: "GET" }, isService, "servicio");
		return result.ok ? {
			ok: true,
			data: normalizeService(result.data)
		} : result;
	}
	async createService(input) {
		const result = await this.item("services", "services", jsonBody("POST", input), isService, "servicio creado");
		return result.ok ? {
			ok: true,
			data: normalizeService(result.data)
		} : result;
	}
	async updateService(serviceId, input) {
		const result = await this.item("services", `services/${serviceId}`, jsonBody("PUT", input), isService, "servicio actualizado");
		return result.ok ? {
			ok: true,
			data: normalizeService(result.data)
		} : result;
	}
	async deactivateService(serviceId) {
		const result = await this.item("services", `services/${serviceId}/deactivate`, { method: "PATCH" }, isService, "servicio desactivado");
		return result.ok ? {
			ok: true,
			data: normalizeService(result.data)
		} : result;
	}
	async deleteService(serviceId) {
		const result = await this.item("services", `services/${serviceId}`, { method: "DELETE" }, isServiceDeleteResult, "confirmación de eliminación");
		return result.ok ? {
			ok: true,
			data: {
				message: result.data.message,
				service: normalizeService(result.data.service)
			}
		} : result;
	}
	async listReservations(filters) {
		const parameters = new URLSearchParams();
		if (filters?.clientId !== void 0) parameters.set("client_id", String(filters.clientId));
		if (filters?.date) parameters.set("date", filters.date);
		const query = parameters.size > 0 ? `?${parameters.toString()}` : "";
		const result = await this.list("reservations", `getreservations${query}`, isReservation, "reservas");
		return result.ok ? {
			ok: true,
			data: result.data.map(normalizeReservation)
		} : result;
	}
	async getReservation(reservationId) {
		const result = await this.item("reservations", `getreservations/${reservationId}`, { method: "GET" }, isReservation, "reserva");
		return result.ok ? {
			ok: true,
			data: normalizeReservation(result.data)
		} : result;
	}
	async createReservation(input) {
		const result = await this.item("reservations", "postreservation", jsonBody("POST", input), isReservation, "reserva creada");
		return result.ok ? {
			ok: true,
			data: normalizeReservation(result.data)
		} : result;
	}
	async updateReservation(reservationId, input) {
		const result = await this.item("reservations", `putreservation/${reservationId}`, jsonBody("PUT", input), isReservation, "reserva actualizada");
		return result.ok ? {
			ok: true,
			data: normalizeReservation(result.data)
		} : result;
	}
	async deleteReservation(reservationId) {
		return this.item("reservations", `deletereservation/${reservationId}`, { method: "DELETE" }, isReservationDeleteResult, "confirmación de eliminación");
	}
	async listOrders() {
		const result = await this.list("orders", "orders", isOrder, "pedidos");
		return result.ok ? {
			ok: true,
			data: result.data.map(normalizeOrder)
		} : result;
	}
	async getOrder(orderId) {
		const result = await this.item("orders", `orders/${orderId}`, { method: "GET" }, isOrder, "pedido");
		return result.ok ? {
			ok: true,
			data: normalizeOrder(result.data)
		} : result;
	}
	async updateOrderFulfillment(orderId, status) {
		const result = await this.item("orders", `orders/${orderId}/fulfillment`, jsonBody("PUT", { status }), isOrder, "pedido actualizado");
		return result.ok ? {
			ok: true,
			data: normalizeOrder(result.data)
		} : result;
	}
	async updateOrderPayment(orderId, status) {
		const result = await this.item("orders", `orders/${orderId}/payment`, jsonBody("PUT", { status }), isOrder, "pedido actualizado");
		return result.ok ? {
			ok: true,
			data: normalizeOrder(result.data)
		} : result;
	}
	async item(service, path, init, guard, label) {
		const result = await this.request(service, path, init, true);
		if (!result.ok) return result;
		if (!guard(result.data)) return errorResult({
			kind: "invalid-response",
			message: `La API devolvió ${label} con un formato inesperado. Puedes volver a intentarlo.`
		});
		return {
			ok: true,
			data: result.data
		};
	}
	async list(service, path, guard, label) {
		const result = await this.request(service, path, { method: "GET" }, true);
		if (!result.ok) return result;
		if (!isArrayOf(result.data, guard)) return errorResult({
			kind: "invalid-response",
			message: `La API devolvió ${label} con un formato inesperado. Puedes volver a intentarlo.`
		});
		return {
			ok: true,
			data: result.data
		};
	}
	async request(service, path, init, authenticated) {
		const headers = new Headers(init.headers);
		if (authenticated) {
			if (!this.getPublicSession() || !this.session) return errorResult({
				kind: "unauthorized",
				message: "La sesión administrativa ha caducado."
			});
			headers.set("Authorization", `Bearer ${this.session.token}`);
		}
		let response;
		const baseUrl = this.config[service];
		if (!baseUrl) return errorResult({
			kind: "configuration",
			message: `La API de ${service === "orders" ? "pedidos" : service} no está configurada. Define ${environmentKeys[service]} y reinicia la aplicación.`
		});
		try {
			response = await fetch(new URL(path, baseUrl), {
				...init,
				headers
			});
		} catch {
			return errorResult({
				kind: "network",
				message: "No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo."
			});
		}
		if (response.status === 401) {
			if (authenticated) this.clearSession("unauthorized");
			return errorResult({
				kind: "unauthorized",
				status: 401,
				message: authenticated ? "La sesión ya no es válida. Inicia sesión de nuevo." : "El usuario o la contraseña no son válidos."
			});
		}
		let data = null;
		if (response.status !== 204) {
			if (!(response.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return errorResult({
				kind: "invalid-response",
				status: response.status,
				message: "La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo."
			});
			try {
				data = await response.json();
			} catch {
				return errorResult({
					kind: "invalid-response",
					status: response.status,
					message: "La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo."
				});
			}
		}
		if (!response.ok) {
			const detail = detailFrom(data);
			return errorResult({
				kind: "http",
				status: response.status,
				message: httpErrorMessage(response.status, detail)
			});
		}
		return {
			ok: true,
			data
		};
	}
	scheduleExpiry(expiresAt) {
		this.clearTimer();
		const delay = Math.max(0, expiresAt - Date.now());
		this.expiryTimer = setTimeout(() => this.clearSession("expired"), delay);
	}
	clearSession(reason) {
		const hadSession = this.session !== null;
		this.clearTimer();
		this.session = null;
		if (hadSession) this.onSessionEnded(reason);
	}
	clearTimer() {
		if (this.expiryTimer) clearTimeout(this.expiryTimer);
		this.expiryTimer = null;
	}
};
// electron/catalog-guards.ts
var vinylKeys = [
	"name",
	"author",
	"price",
	"stock",
	"is_active",
	"genre",
	"release_year",
	"cover_url",
	"description",
	"label",
	"rental_price",
	"rental_days",
	"rental_available"
];
var serviceKeys = [
	"name",
	"description",
	"price",
	"duration_minutes",
	"is_active"
];
var FIRST_LP_YEAR = 1948;
function isRecord$1(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function hasExactKeys(value, keys) {
	return Object.keys(value).length === keys.length && keys.every((key) => key in value);
}
var isNonEmptyText = (value, max) => typeof value === "string" && value.trim().length > 0 && value.length <= max;
var isOptionalText = (value, max) => value === null || typeof value === "string" && value.length <= max;
var isNonNegativeNumber = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0;
var isIntegerInRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
function isEntityId(value) {
	return Number.isInteger(value) && value > 0;
}
function isVinylInput(value, currentYear = (/* @__PURE__ */ new Date()).getFullYear()) {
	if (!isRecord$1(value) || !hasExactKeys(value, vinylKeys)) return false;
	return isNonEmptyText(value.name, 200) && isNonEmptyText(value.author, 200) && isNonNegativeNumber(value.price) && isIntegerInRange(value.stock, 0, Number.MAX_SAFE_INTEGER) && typeof value.is_active === "boolean" && isOptionalText(value.genre, 100) && (value.release_year === null || isIntegerInRange(value.release_year, FIRST_LP_YEAR, currentYear)) && (value.cover_url === null || typeof value.cover_url === "string" && /^https?:\/\//.test(value.cover_url)) && isOptionalText(value.description, 2e3) && isOptionalText(value.label, 100) && (value.rental_price === null || isNonNegativeNumber(value.rental_price)) && isIntegerInRange(value.rental_days, 1, 30) && typeof value.rental_available === "boolean";
}
function isServiceInput(value) {
	if (!isRecord$1(value) || !hasExactKeys(value, serviceKeys)) return false;
	return isNonEmptyText(value.name, 150) && typeof value.description === "string" && isNonNegativeNumber(value.price) && isIntegerInRange(value.duration_minutes, 1, 1440) && typeof value.is_active === "boolean";
}
var reservationKeys = [
	"client_id",
	"service_id",
	"reservation_date",
	"starts_at",
	"ends_at",
	"status",
	"notes"
];
function isIsoDate(value) {
	if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const parsed = /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}
var isTime = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(value);
function isReservationInput(value) {
	if (!isRecord$1(value) || !hasExactKeys(value, reservationKeys)) return false;
	return isEntityId(value.client_id) && isEntityId(value.service_id) && isIsoDate(value.reservation_date) && isTime(value.starts_at) && isTime(value.ends_at) && typeof value.status === "string" && reservationStatuses.includes(value.status) && (value.notes === null || typeof value.notes === "string");
}
function isReservationFilters(value) {
	if (value === void 0) return true;
	if (!isRecord$1(value)) return false;
	if (!Object.keys(value).every((key) => ["clientId", "date"].includes(key))) return false;
	if ("clientId" in value && !isEntityId(value.clientId)) return false;
	if ("date" in value && !isIsoDate(value.date)) return false;
	return true;
}
function isFulfillmentTarget(value) {
	return value === "PREPARING" || value === "READY" || value === "DELIVERED";
}
function isPaymentTarget(value) {
	return value === "PAID" || value === "REFUNDED";
}
// electron/main.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
process.env.APP_ROOT = path.join(__dirname, "..");
var VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
var MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron");
var RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");
var publicDirectory = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, "public") : RENDERER_DIST;
process.env.VITE_PUBLIC = publicDirectory;
var win = null;
var apiClient = null;
var configurationMessage = "";
function configurationError() {
	return {
		ok: false,
		error: {
			kind: "configuration",
			message: configurationMessage || "No se pudo cargar la configuración de las APIs."
		}
	};
}
function invalidRequest(message) {
	return {
		ok: false,
		error: {
			kind: "invalid-request",
			message
		}
	};
}
function createApiClient() {
	try {
		apiClient = new DesktopApiClient(loadApiConfig(app.isPackaged), (reason) => {
			win?.webContents.send("session:ended", reason);
		});
		configurationMessage = "";
	} catch (error) {
		apiClient = null;
		configurationMessage = error instanceof Error ? error.message : "La configuración de las APIs no es válida.";
	}
}
function isAdminCredentials(value) {
	if (typeof value !== "object" || value === null) return false;
	const credentials = value;
	return typeof credentials.username === "string" && credentials.username.trim().length > 0 && credentials.username.length <= 128 && typeof credentials.password === "string" && credentials.password.length > 0 && credentials.password.length <= 256;
}
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isClientId(value) {
	return Number.isInteger(value) && value > 0;
}
function isNullableString(value) {
	return value === null || typeof value === "string";
}
function isClientCreateInput(value) {
	if (!isRecord(value)) return false;
	const allowed = /* @__PURE__ */ new Set([
		"name",
		"email",
		"password",
		"phone",
		"avatar",
		"is_active"
	]);
	return Object.keys(value).every((key) => allowed.has(key)) && typeof value.name === "string" && value.name.trim().length > 0 && value.name.length <= 160 && typeof value.email === "string" && value.email.trim().length >= 3 && value.email.length <= 254 && typeof value.password === "string" && value.password.length >= 4 && value.password.length <= 256 && isNullableString(value.phone) && isNullableString(value.avatar) && typeof value.is_active === "boolean";
}
function isClientUpdateInput(value) {
	if (!isRecord(value)) return false;
	const keys = Object.keys(value);
	const allowed = /* @__PURE__ */ new Set([
		"name",
		"email",
		"phone",
		"avatar",
		"is_active"
	]);
	if (keys.length === 0 || !keys.every((key) => allowed.has(key))) return false;
	if ("name" in value && (typeof value.name !== "string" || value.name.trim().length === 0 || value.name.length > 160)) return false;
	if ("email" in value && (typeof value.email !== "string" || value.email.trim().length < 3 || value.email.length > 254)) return false;
	if ("phone" in value && !isNullableString(value.phone)) return false;
	if ("avatar" in value && !isNullableString(value.avatar)) return false;
	if ("is_active" in value && typeof value.is_active !== "boolean") return false;
	return true;
}
function registerIpcHandlers() {
	ipcMain.handle("session:get", () => apiClient?.getPublicSession() ?? null);
	ipcMain.handle("session:login", async (_event, credentials) => {
		if (!isAdminCredentials(credentials)) return {
			ok: false,
			error: {
				kind: "invalid-request",
				message: "Introduce un usuario y una contraseña válidos."
			}
		};
		return apiClient ? apiClient.login(credentials) : configurationError();
	});
	ipcMain.handle("session:logout", () => {
		apiClient?.logout();
	});
	ipcMain.handle("clients:list", () => apiClient ? apiClient.listClients() : configurationError());
	ipcMain.handle("clients:get", (_event, clientId) => {
		if (!isClientId(clientId)) return invalidRequest("El identificador del cliente no es válido.");
		return apiClient ? apiClient.getClient(clientId) : configurationError();
	});
	ipcMain.handle("clients:create", (_event, input) => {
		if (!isClientCreateInput(input)) return invalidRequest("Los datos del cliente no son válidos.");
		return apiClient ? apiClient.createClient(input) : configurationError();
	});
	ipcMain.handle("clients:update", (_event, clientId, input) => {
		if (!isClientId(clientId) || !isClientUpdateInput(input)) return invalidRequest("Los datos para actualizar el cliente no son válidos.");
		return apiClient ? apiClient.updateClient(clientId, input) : configurationError();
	});
	ipcMain.handle("clients:remove", (_event, clientId) => {
		if (!isClientId(clientId)) return invalidRequest("El identificador del cliente no es válido.");
		return apiClient ? apiClient.deleteClient(clientId) : configurationError();
	});
	ipcMain.handle("vinyls:list", () => apiClient ? apiClient.listVinyls() : configurationError());
	ipcMain.handle("vinyls:get", (_event, vinylId) => {
		if (!isEntityId(vinylId)) return invalidRequest("El identificador del disco no es válido.");
		return apiClient ? apiClient.getVinyl(vinylId) : configurationError();
	});
	ipcMain.handle("vinyls:create", (_event, input) => {
		if (!isVinylInput(input)) return invalidRequest("Los datos del disco no son válidos.");
		return apiClient ? apiClient.createVinyl(input) : configurationError();
	});
	ipcMain.handle("vinyls:update", (_event, vinylId, input) => {
		if (!isEntityId(vinylId) || !isVinylInput(input)) return invalidRequest("Los datos para actualizar el disco no son válidos.");
		return apiClient ? apiClient.updateVinyl(vinylId, input) : configurationError();
	});
	ipcMain.handle("vinyls:remove", (_event, vinylId) => {
		if (!isEntityId(vinylId)) return invalidRequest("El identificador del disco no es válido.");
		return apiClient ? apiClient.deleteVinyl(vinylId) : configurationError();
	});
	ipcMain.handle("services:list", () => apiClient ? apiClient.listServices() : configurationError());
	ipcMain.handle("services:get", (_event, serviceId) => {
		if (!isEntityId(serviceId)) return invalidRequest("El identificador del servicio no es válido.");
		return apiClient ? apiClient.getService(serviceId) : configurationError();
	});
	ipcMain.handle("services:create", (_event, input) => {
		if (!isServiceInput(input)) return invalidRequest("Los datos del servicio no son válidos.");
		return apiClient ? apiClient.createService(input) : configurationError();
	});
	ipcMain.handle("services:update", (_event, serviceId, input) => {
		if (!isEntityId(serviceId) || !isServiceInput(input)) return invalidRequest("Los datos para actualizar el servicio no son válidos.");
		return apiClient ? apiClient.updateService(serviceId, input) : configurationError();
	});
	ipcMain.handle("services:deactivate", (_event, serviceId) => {
		if (!isEntityId(serviceId)) return invalidRequest("El identificador del servicio no es válido.");
		return apiClient ? apiClient.deactivateService(serviceId) : configurationError();
	});
	ipcMain.handle("services:remove", (_event, serviceId) => {
		if (!isEntityId(serviceId)) return invalidRequest("El identificador del servicio no es válido.");
		return apiClient ? apiClient.deleteService(serviceId) : configurationError();
	});
	ipcMain.handle("reservations:list", (_event, filters) => {
		if (!isReservationFilters(filters)) return invalidRequest("Los filtros de reservas no son válidos.");
		return apiClient ? apiClient.listReservations(filters) : configurationError();
	});
	ipcMain.handle("reservations:get", (_event, reservationId) => {
		if (!isEntityId(reservationId)) return invalidRequest("El identificador de la reserva no es válido.");
		return apiClient ? apiClient.getReservation(reservationId) : configurationError();
	});
	ipcMain.handle("reservations:create", (_event, input) => {
		if (!isReservationInput(input)) return invalidRequest("Los datos de la reserva no son válidos.");
		return apiClient ? apiClient.createReservation(input) : configurationError();
	});
	ipcMain.handle("reservations:update", (_event, reservationId, input) => {
		if (!isEntityId(reservationId) || !isReservationInput(input)) return invalidRequest("Los datos para actualizar la reserva no son válidos.");
		return apiClient ? apiClient.updateReservation(reservationId, input) : configurationError();
	});
	ipcMain.handle("reservations:remove", (_event, reservationId) => {
		if (!isEntityId(reservationId)) return invalidRequest("El identificador de la reserva no es válido.");
		return apiClient ? apiClient.deleteReservation(reservationId) : configurationError();
	});
	ipcMain.handle("orders:list", () => apiClient ? apiClient.listOrders() : configurationError());
	ipcMain.handle("orders:get", (_event, orderId) => {
		if (!isEntityId(orderId)) return invalidRequest("El identificador del pedido no es válido.");
		return apiClient ? apiClient.getOrder(orderId) : configurationError();
	});
	ipcMain.handle("orders:fulfillment", (_event, orderId, status) => {
		if (!isEntityId(orderId) || !isFulfillmentTarget(status)) return invalidRequest("El cambio de preparación no es válido.");
		return apiClient ? apiClient.updateOrderFulfillment(orderId, status) : configurationError();
	});
	ipcMain.handle("orders:payment", (_event, orderId, status) => {
		if (!isEntityId(orderId) || !isPaymentTarget(status)) return invalidRequest("El cambio de pago no es válido.");
		return apiClient ? apiClient.updateOrderPayment(orderId, status) : configurationError();
	});
}
function createWindow() {
	win = new BrowserWindow({
		width: 1440,
		height: 1024,
		minWidth: 1024,
		minHeight: 720,
		useContentSize: true,
		backgroundColor: "#f4f6f9",
		icon: path.join(publicDirectory, "electron-vite.svg"),
		webPreferences: {
			preload: path.join(__dirname, "preload.mjs"),
			contextIsolation: true,
			nodeIntegration: false
		}
	});
	if (VITE_DEV_SERVER_URL) win.loadURL(VITE_DEV_SERVER_URL);
	else win.loadFile(path.join(RENDERER_DIST, "index.html"));
}
app.on("window-all-closed", () => {
	apiClient?.logout();
	if (process.platform !== "darwin") {
		app.quit();
		win = null;
	}
});
app.on("activate", () => {
	if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
app.whenReady().then(() => {
	createApiClient();
	registerIpcHandlers();
	createWindow();
});
export { MAIN_DIST, RENDERER_DIST, VITE_DEV_SERVER_URL };
