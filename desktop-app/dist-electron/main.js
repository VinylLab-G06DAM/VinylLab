var ue = Object.defineProperty;
var fe = (e, t, n) => t in e ? ue(e, t, { enumerable: !0, configurable: !0, writable: !0, value: n }) : e[t] = n;
var z = (e, t, n) => fe(e, typeof t != "symbol" ? t + "" : t, n);
import { app as A, BrowserWindow as ne, ipcMain as a } from "electron";
import { fileURLToPath as pe } from "node:url";
import E from "node:path";
const re = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"], _e = ["PENDING", "PREPARING", "READY", "DELIVERED", "CANCELLED"], me = ["PENDING", "PAID", "REFUND_PENDING", "REFUNDED", "CANCELLED"], ye = ["PICKUP", "SHIPPING"], he = ["IN_STORE", "ONLINE"], Y = {
  clients: "VINYLLAB_DESKTOP_CLIENTS_API_URL",
  vinyls: "VINYLLAB_DESKTOP_VINYLS_API_URL",
  services: "VINYLLAB_DESKTOP_SERVICES_API_URL",
  reservations: "VINYLLAB_DESKTOP_RESERVATIONS_API_URL",
  orders: "VINYLLAB_DESKTOP_ORDERS_API_URL"
};
function R(e, t) {
  var m;
  const n = Y[e], s = (m = process.env[n]) == null ? void 0 : m.trim();
  if (!s)
    throw new Error(`Falta la variable de entorno ${n}.`);
  let o;
  try {
    o = new URL(s);
  } catch {
    throw new Error(`${n} debe contener una URL absoluta válida.`);
  }
  if (!["http:", "https:"].includes(o.protocol))
    throw new Error(`${n} debe usar HTTP o HTTPS.`);
  if (t && o.protocol !== "https:")
    throw new Error(`${n} debe usar HTTPS en una aplicación empaquetada.`);
  if (o.username || o.password)
    throw new Error(`${n} no puede incluir credenciales.`);
  if (o.search || o.hash)
    throw new Error(`${n} no puede incluir parámetros ni fragmentos.`);
  return o.pathname = `${o.pathname.replace(/\/$/, "")}/`, o;
}
function ge(e) {
  var t;
  return {
    clients: R("clients", e),
    vinyls: R("vinyls", e),
    services: R("services", e),
    reservations: R("reservations", e),
    orders: (t = process.env[Y.orders]) != null && t.trim() ? R("orders", e) : null
  };
}
const _ = (e) => typeof e == "object" && e !== null && !Array.isArray(e), c = (e) => typeof e == "string", C = (e) => typeof e == "boolean", v = (e) => typeof e == "number" && Number.isFinite(e), f = (e) => Number.isInteger(e), h = (e) => e === null || c(e), Ee = (e) => e === null || f(e), ve = (e) => e === null || v(e);
function i(e, t, n) {
  return t in e ? e[t] : n;
}
function T(e) {
  return _(e) ? f(e.id) && c(e.name) && c(e.email) && h(i(e, "phone", null)) && h(i(e, "avatar", null)) && C(i(e, "is_active", !0)) : !1;
}
function ke(e) {
  return _(e) && c(e.message) && T(e.client);
}
function b(e) {
  return _(e) ? f(e.id) && c(e.name) && c(e.author) && v(e.price) && f(i(e, "stock", 0)) && C(i(e, "is_active", !0)) && h(i(e, "genre", null)) && Ee(i(e, "release_year", null)) && h(i(e, "cover_url", null)) && h(i(e, "description", null)) && h(i(e, "label", null)) && ve(i(e, "rental_price", null)) && f(i(e, "rental_days", 7)) && C(i(e, "rental_available", !0)) : !1;
}
function S(e) {
  return _(e) ? f(e.id) && c(e.name) && c(i(e, "description", "")) && v(e.price) && f(e.duration_minutes) && C(i(e, "is_active", !0)) : !1;
}
function w(e) {
  const t = e;
  return {
    id: e.id,
    name: e.name,
    author: e.author,
    price: e.price,
    stock: i(t, "stock", 0),
    is_active: i(t, "is_active", !0),
    genre: i(t, "genre", null),
    release_year: i(t, "release_year", null),
    cover_url: i(t, "cover_url", null),
    description: i(t, "description", null),
    label: i(t, "label", null),
    rental_price: i(t, "rental_price", null),
    rental_days: i(t, "rental_days", 7),
    rental_available: i(t, "rental_available", !0)
  };
}
function P(e) {
  const t = e;
  return {
    id: e.id,
    name: e.name,
    description: i(t, "description", ""),
    price: e.price,
    duration_minutes: e.duration_minutes,
    is_active: i(t, "is_active", !0)
  };
}
function Pe(e) {
  return _(e) && c(e.message) && b(e.vinyl);
}
function Se(e) {
  return _(e) && c(e.message) && S(e.service);
}
const Re = /^\d{4}-\d{2}-\d{2}$/, W = /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
function L(e) {
  if (!_(e)) return !1;
  const t = i(e, "status", "PENDING");
  return f(i(e, "id", 0)) && f(e.client_id) && f(e.service_id) && c(e.reservation_date) && Re.test(e.reservation_date) && c(e.starts_at) && W.test(e.starts_at) && c(e.ends_at) && W.test(e.ends_at) && c(t) && re.includes(t) && h(i(e, "notes", null));
}
function N(e) {
  const t = e;
  return {
    id: i(t, "id", 0),
    client_id: e.client_id,
    service_id: e.service_id,
    reservation_date: e.reservation_date,
    starts_at: e.starts_at,
    ends_at: e.ends_at,
    status: i(t, "status", "PENDING"),
    notes: i(t, "notes", null)
  };
}
function we(e) {
  return _(e) && c(e.message);
}
const I = (e, t) => c(t) && e.includes(t), X = [
  "payment_expires_at",
  "payment_expired_at",
  "paid_at",
  "refund_requested_at",
  "refunded_at",
  "refund_failed_at",
  "cancelled_at"
];
function Te(e) {
  return _(e) && f(e.id) && f(e.vinyl_id) && c(e.vinyl_name) && f(e.quantity) && v(e.unit_price) && v(e.line_total);
}
function be(e) {
  return _(e) && ["name", "address", "postal_code", "city", "province", "phone"].every((t) => c(e[t])) && c(i(e, "country", "ES"));
}
function D(e) {
  if (!_(e) || !["shipping_address", ...X, "refund_failure_reason"].every((s) => s in e)) return !1;
  const n = e.shipping_address;
  return f(e.id) && f(e.client_id) && I(ye, e.delivery_method) && I(he, e.payment_method) && I(_e, e.fulfillment_status) && I(me, e.payment_status) && v(e.subtotal) && v(e.shipping_cost) && v(e.total) && (n === null || be(n)) && X.every((s) => h(e[s])) && h(e.refund_failure_reason) && c(e.created_at) && c(e.updated_at) && se(e.lines, Te);
}
function O(e) {
  const t = e, n = i(t, "shipping_address", null);
  return {
    id: e.id,
    client_id: e.client_id,
    delivery_method: e.delivery_method,
    payment_method: e.payment_method,
    fulfillment_status: e.fulfillment_status,
    payment_status: e.payment_status,
    subtotal: e.subtotal,
    shipping_cost: e.shipping_cost,
    total: e.total,
    shipping_address: n && {
      name: n.name,
      address: n.address,
      postal_code: n.postal_code,
      city: n.city,
      province: n.province,
      phone: n.phone,
      country: i(n, "country", "ES")
    },
    payment_expires_at: i(t, "payment_expires_at", null),
    payment_expired_at: i(t, "payment_expired_at", null),
    paid_at: i(t, "paid_at", null),
    refund_requested_at: i(t, "refund_requested_at", null),
    refunded_at: i(t, "refunded_at", null),
    refund_failed_at: i(t, "refund_failed_at", null),
    refund_failure_reason: i(t, "refund_failure_reason", null),
    cancelled_at: i(t, "cancelled_at", null),
    created_at: e.created_at,
    updated_at: e.updated_at,
    lines: e.lines.map((s) => ({
      id: s.id,
      vinyl_id: s.vinyl_id,
      vinyl_name: s.vinyl_name,
      quantity: s.quantity,
      unit_price: s.unit_price,
      line_total: s.line_total
    }))
  };
}
function se(e, t) {
  return Array.isArray(e) && e.every(t);
}
function g(e, t) {
  return { method: e, headers: { "Content-Type": "application/json" }, body: JSON.stringify(t) };
}
function y(e) {
  return { ok: !1, error: e };
}
function Ae(e) {
  if (_(e)) {
    if (c(e.detail)) return e.detail;
    if (Array.isArray(e.detail)) {
      const t = e.detail.flatMap((n) => {
        if (!_(n) || !c(n.msg)) return [];
        const s = Array.isArray(n.loc) ? n.loc.filter((o) => typeof o == "string" || typeof o == "number").slice(1).join(".") : "";
        return [s ? `${s}: ${n.msg}` : n.msg];
      });
      return t.length > 0 ? t.join(" · ") : void 0;
    }
  }
}
function Le(e, t) {
  const n = t ? ` ${t}` : "";
  switch (e) {
    case 400:
      return `La API rechazó los datos enviados.${n}`;
    case 404:
      return `El recurso solicitado ya no existe.${n}`;
    case 409:
      return `La operación entra en conflicto con los datos actuales.${n}`;
    case 422:
      return `Revisa los campos enviados.${n}`;
    default:
      return t ?? `La API respondió con el estado ${e}.`;
  }
}
class Ne {
  constructor(t, n) {
    z(this, "session", null);
    z(this, "expiryTimer", null);
    this.config = t, this.onSessionEnded = n;
  }
  getPublicSession() {
    return this.session ? Date.now() >= this.session.expiresAt ? (this.clearSession("expired"), null) : { username: this.session.username, expiresAt: this.session.expiresAt } : null;
  }
  logout() {
    this.clearTimer(), this.session = null;
  }
  async login(t) {
    const n = await this.request("clients", "admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(t)
    }, !1);
    if (!n.ok) return n;
    const s = n.data;
    if (!_(s) || !c(s.access_token) || s.access_token.length < 1 || i(s, "token_type", "bearer") !== "bearer" || !f(i(s, "expires_in", 0)) || s.expires_in <= 0)
      return y({
        kind: "invalid-response",
        message: "La API de acceso devolvió una respuesta inválida. Puedes intentarlo de nuevo."
      });
    const o = Date.now() + s.expires_in * 1e3;
    return this.session = { token: s.access_token, username: t.username, expiresAt: o }, this.scheduleExpiry(o), { ok: !0, data: { username: t.username, expiresAt: o } };
  }
  async listClients() {
    return this.list("clients", "clients", T, "clientes");
  }
  async getClient(t) {
    return this.item("clients", `clients/${t}`, { method: "GET" }, T, "cliente");
  }
  async createClient(t) {
    return this.item("clients", "clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(t)
    }, T, "cliente creado");
  }
  async updateClient(t, n) {
    return this.item("clients", `clients/${t}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(n)
    }, T, "cliente actualizado");
  }
  async deleteClient(t) {
    return this.item(
      "clients",
      `clients/${t}`,
      { method: "DELETE" },
      ke,
      "confirmación de baja"
    );
  }
  async listVinyls() {
    const t = await this.list("vinyls", "vinyls", b, "discos");
    return t.ok ? { ok: !0, data: t.data.map(w) } : t;
  }
  async getVinyl(t) {
    const n = await this.item("vinyls", `vinyls/${t}`, { method: "GET" }, b, "disco");
    return n.ok ? { ok: !0, data: w(n.data) } : n;
  }
  async createVinyl(t) {
    const n = await this.item("vinyls", "vinyls", g("POST", t), b, "disco creado");
    return n.ok ? { ok: !0, data: w(n.data) } : n;
  }
  async updateVinyl(t, n) {
    const s = await this.item("vinyls", `vinyls/${t}`, g("PUT", n), b, "disco actualizado");
    return s.ok ? { ok: !0, data: w(s.data) } : s;
  }
  async deleteVinyl(t) {
    const n = await this.item("vinyls", `vinyls/${t}`, { method: "DELETE" }, Pe, "confirmación de eliminación");
    return n.ok ? { ok: !0, data: { message: n.data.message, vinyl: w(n.data.vinyl) } } : n;
  }
  async listServices() {
    const t = await this.list("services", "services", S, "servicios");
    return t.ok ? { ok: !0, data: t.data.map(P) } : t;
  }
  async getService(t) {
    const n = await this.item("services", `services/${t}`, { method: "GET" }, S, "servicio");
    return n.ok ? { ok: !0, data: P(n.data) } : n;
  }
  async createService(t) {
    const n = await this.item("services", "services", g("POST", t), S, "servicio creado");
    return n.ok ? { ok: !0, data: P(n.data) } : n;
  }
  async updateService(t, n) {
    const s = await this.item("services", `services/${t}`, g("PUT", n), S, "servicio actualizado");
    return s.ok ? { ok: !0, data: P(s.data) } : s;
  }
  async deactivateService(t) {
    const n = await this.item("services", `services/${t}/deactivate`, { method: "PATCH" }, S, "servicio desactivado");
    return n.ok ? { ok: !0, data: P(n.data) } : n;
  }
  async deleteService(t) {
    const n = await this.item("services", `services/${t}`, { method: "DELETE" }, Se, "confirmación de eliminación");
    return n.ok ? { ok: !0, data: { message: n.data.message, service: P(n.data.service) } } : n;
  }
  async listReservations(t) {
    const n = new URLSearchParams();
    (t == null ? void 0 : t.clientId) !== void 0 && n.set("client_id", String(t.clientId)), t != null && t.date && n.set("date", t.date);
    const s = n.size > 0 ? `?${n.toString()}` : "", o = await this.list("reservations", `getreservations${s}`, L, "reservas");
    return o.ok ? { ok: !0, data: o.data.map(N) } : o;
  }
  async getReservation(t) {
    const n = await this.item("reservations", `getreservations/${t}`, { method: "GET" }, L, "reserva");
    return n.ok ? { ok: !0, data: N(n.data) } : n;
  }
  async createReservation(t) {
    const n = await this.item("reservations", "postreservation", g("POST", t), L, "reserva creada");
    return n.ok ? { ok: !0, data: N(n.data) } : n;
  }
  async updateReservation(t, n) {
    const s = await this.item("reservations", `putreservation/${t}`, g("PUT", n), L, "reserva actualizada");
    return s.ok ? { ok: !0, data: N(s.data) } : s;
  }
  async deleteReservation(t) {
    return this.item("reservations", `deletereservation/${t}`, { method: "DELETE" }, we, "confirmación de eliminación");
  }
  async listOrders() {
    const t = await this.list("orders", "orders", D, "pedidos");
    return t.ok ? { ok: !0, data: t.data.map(O) } : t;
  }
  async getOrder(t) {
    const n = await this.item("orders", `orders/${t}`, { method: "GET" }, D, "pedido");
    return n.ok ? { ok: !0, data: O(n.data) } : n;
  }
  async updateOrderFulfillment(t, n) {
    const s = await this.item("orders", `orders/${t}/fulfillment`, g("PUT", { status: n }), D, "pedido actualizado");
    return s.ok ? { ok: !0, data: O(s.data) } : s;
  }
  async updateOrderPayment(t, n) {
    const s = await this.item("orders", `orders/${t}/payment`, g("PUT", { status: n }), D, "pedido actualizado");
    return s.ok ? { ok: !0, data: O(s.data) } : s;
  }
  async item(t, n, s, o, m) {
    const p = await this.request(t, n, s, !0);
    return p.ok ? o(p.data) ? { ok: !0, data: p.data } : y({
      kind: "invalid-response",
      message: `La API devolvió ${m} con un formato inesperado. Puedes volver a intentarlo.`
    }) : p;
  }
  async list(t, n, s, o) {
    const m = await this.request(t, n, { method: "GET" }, !0);
    return m.ok ? se(m.data, s) ? { ok: !0, data: m.data } : y({
      kind: "invalid-response",
      message: `La API devolvió ${o} con un formato inesperado. Puedes volver a intentarlo.`
    }) : m;
  }
  async request(t, n, s, o) {
    const m = new Headers(s.headers);
    if (o) {
      if (!this.getPublicSession() || !this.session)
        return y({ kind: "unauthorized", message: "La sesión administrativa ha caducado." });
      m.set("Authorization", `Bearer ${this.session.token}`);
    }
    let p;
    const J = this.config[t];
    if (!J)
      return y({
        kind: "configuration",
        message: `La API de ${t === "orders" ? "pedidos" : t} no está configurada. Define ${Y[t]} y reinicia la aplicación.`
      });
    try {
      p = await fetch(new URL(n, J), { ...s, headers: m });
    } catch {
      return y({
        kind: "network",
        message: "No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo."
      });
    }
    if (p.status === 401)
      return o && this.clearSession("unauthorized"), y({
        kind: "unauthorized",
        status: 401,
        message: o ? "La sesión ya no es válida. Inicia sesión de nuevo." : "El usuario o la contraseña no son válidos."
      });
    let U = null;
    if (p.status !== 204) {
      if (!(p.headers.get("content-type") ?? "").toLowerCase().includes("application/json"))
        return y({
          kind: "invalid-response",
          status: p.status,
          message: "La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo."
        });
      try {
        U = await p.json();
      } catch {
        return y({
          kind: "invalid-response",
          status: p.status,
          message: "La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo."
        });
      }
    }
    if (!p.ok) {
      const j = Ae(U);
      return y({
        kind: "http",
        status: p.status,
        message: Le(p.status, j)
      });
    }
    return { ok: !0, data: U };
  }
  scheduleExpiry(t) {
    this.clearTimer();
    const n = Math.max(0, t - Date.now());
    this.expiryTimer = setTimeout(() => this.clearSession("expired"), n);
  }
  clearSession(t) {
    const n = this.session !== null;
    this.clearTimer(), this.session = null, n && this.onSessionEnded(t);
  }
  clearTimer() {
    this.expiryTimer && clearTimeout(this.expiryTimer), this.expiryTimer = null;
  }
}
const Ie = [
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
], De = ["name", "description", "price", "duration_minutes", "is_active"], Oe = 1948;
function x(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function H(e, t) {
  return Object.keys(e).length === t.length && t.every((s) => s in e);
}
const G = (e, t) => typeof e == "string" && e.trim().length > 0 && e.length <= t, q = (e, t) => e === null || typeof e == "string" && e.length <= t, B = (e) => typeof e == "number" && Number.isFinite(e) && e >= 0, $ = (e, t, n) => Number.isInteger(e) && e >= t && e <= n;
function u(e) {
  return Number.isInteger(e) && e > 0;
}
function Z(e, t = (/* @__PURE__ */ new Date()).getFullYear()) {
  return !x(e) || !H(e, Ie) ? !1 : G(e.name, 200) && G(e.author, 200) && B(e.price) && $(e.stock, 0, Number.MAX_SAFE_INTEGER) && typeof e.is_active == "boolean" && q(e.genre, 100) && (e.release_year === null || $(e.release_year, Oe, t)) && (e.cover_url === null || typeof e.cover_url == "string" && /^https?:\/\//.test(e.cover_url)) && q(e.description, 2e3) && q(e.label, 100) && (e.rental_price === null || B(e.rental_price)) && $(e.rental_days, 1, 30) && typeof e.rental_available == "boolean";
}
function Q(e) {
  return !x(e) || !H(e, De) ? !1 : G(e.name, 150) && typeof e.description == "string" && B(e.price) && $(e.duration_minutes, 1, 1440) && typeof e.is_active == "boolean";
}
const $e = ["client_id", "service_id", "reservation_date", "starts_at", "ends_at", "status", "notes"];
function ie(e) {
  if (typeof e != "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e)) return !1;
  const t = /* @__PURE__ */ new Date(`${e}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(e);
}
const ee = (e) => typeof e == "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(e);
function te(e) {
  return !x(e) || !H(e, $e) ? !1 : u(e.client_id) && u(e.service_id) && ie(e.reservation_date) && ee(e.starts_at) && ee(e.ends_at) && typeof e.status == "string" && re.includes(e.status) && (e.notes === null || typeof e.notes == "string");
}
function Ce(e) {
  return e === void 0 ? !0 : !(!x(e) || !Object.keys(e).every((t) => ["clientId", "date"].includes(t)) || "clientId" in e && !u(e.clientId) || "date" in e && !ie(e.date));
}
function Ve(e) {
  return e === "PREPARING" || e === "READY" || e === "DELIVERED";
}
function xe(e) {
  return e === "PAID" || e === "REFUNDED";
}
const oe = E.dirname(pe(import.meta.url));
process.env.APP_ROOT = E.join(oe, "..");
const K = process.env.VITE_DEV_SERVER_URL, Ye = E.join(process.env.APP_ROOT, "dist-electron"), ae = E.join(process.env.APP_ROOT, "dist"), de = K ? E.join(process.env.APP_ROOT, "public") : ae;
process.env.VITE_PUBLIC = de;
let k = null, r = null, M = "";
function d() {
  return {
    ok: !1,
    error: {
      kind: "configuration",
      message: M || "No se pudo cargar la configuración de las APIs."
    }
  };
}
function l(e) {
  return { ok: !1, error: { kind: "invalid-request", message: e } };
}
function Ue() {
  try {
    const e = ge(A.isPackaged);
    r = new Ne(e, (t) => {
      k == null || k.webContents.send("session:ended", t);
    }), M = "";
  } catch (e) {
    r = null, M = e instanceof Error ? e.message : "La configuración de las APIs no es válida.";
  }
}
function je(e) {
  if (typeof e != "object" || e === null) return !1;
  const t = e;
  return typeof t.username == "string" && t.username.trim().length > 0 && t.username.length <= 128 && typeof t.password == "string" && t.password.length > 0 && t.password.length <= 256;
}
function ce(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function F(e) {
  return Number.isInteger(e) && e > 0;
}
function V(e) {
  return e === null || typeof e == "string";
}
function ze(e) {
  if (!ce(e)) return !1;
  const t = /* @__PURE__ */ new Set(["name", "email", "password", "phone", "avatar", "is_active"]);
  return Object.keys(e).every((n) => t.has(n)) && typeof e.name == "string" && e.name.trim().length > 0 && e.name.length <= 160 && typeof e.email == "string" && e.email.trim().length >= 3 && e.email.length <= 254 && typeof e.password == "string" && e.password.length >= 4 && e.password.length <= 256 && V(e.phone) && V(e.avatar) && typeof e.is_active == "boolean";
}
function qe(e) {
  if (!ce(e)) return !1;
  const t = Object.keys(e), n = /* @__PURE__ */ new Set(["name", "email", "phone", "avatar", "is_active"]);
  return !(t.length === 0 || !t.every((s) => n.has(s)) || "name" in e && (typeof e.name != "string" || e.name.trim().length === 0 || e.name.length > 160) || "email" in e && (typeof e.email != "string" || e.email.trim().length < 3 || e.email.length > 254) || "phone" in e && !V(e.phone) || "avatar" in e && !V(e.avatar) || "is_active" in e && typeof e.is_active != "boolean");
}
function Fe() {
  a.handle("session:get", () => (r == null ? void 0 : r.getPublicSession()) ?? null), a.handle("session:login", async (e, t) => je(t) ? r ? r.login(t) : d() : {
    ok: !1,
    error: { kind: "invalid-request", message: "Introduce un usuario y una contraseña válidos." }
  }), a.handle("session:logout", () => {
    r == null || r.logout();
  }), a.handle("clients:list", () => r ? r.listClients() : d()), a.handle("clients:get", (e, t) => F(t) ? r ? r.getClient(t) : d() : l("El identificador del cliente no es válido.")), a.handle("clients:create", (e, t) => ze(t) ? r ? r.createClient(t) : d() : l("Los datos del cliente no son válidos.")), a.handle("clients:update", (e, t, n) => !F(t) || !qe(n) ? l("Los datos para actualizar el cliente no son válidos.") : r ? r.updateClient(t, n) : d()), a.handle("clients:remove", (e, t) => F(t) ? r ? r.deleteClient(t) : d() : l("El identificador del cliente no es válido.")), a.handle("vinyls:list", () => r ? r.listVinyls() : d()), a.handle("vinyls:get", (e, t) => u(t) ? r ? r.getVinyl(t) : d() : l("El identificador del disco no es válido.")), a.handle("vinyls:create", (e, t) => Z(t) ? r ? r.createVinyl(t) : d() : l("Los datos del disco no son válidos.")), a.handle("vinyls:update", (e, t, n) => !u(t) || !Z(n) ? l("Los datos para actualizar el disco no son válidos.") : r ? r.updateVinyl(t, n) : d()), a.handle("vinyls:remove", (e, t) => u(t) ? r ? r.deleteVinyl(t) : d() : l("El identificador del disco no es válido.")), a.handle("services:list", () => r ? r.listServices() : d()), a.handle("services:get", (e, t) => u(t) ? r ? r.getService(t) : d() : l("El identificador del servicio no es válido.")), a.handle("services:create", (e, t) => Q(t) ? r ? r.createService(t) : d() : l("Los datos del servicio no son válidos.")), a.handle("services:update", (e, t, n) => !u(t) || !Q(n) ? l("Los datos para actualizar el servicio no son válidos.") : r ? r.updateService(t, n) : d()), a.handle("services:deactivate", (e, t) => u(t) ? r ? r.deactivateService(t) : d() : l("El identificador del servicio no es válido.")), a.handle("services:remove", (e, t) => u(t) ? r ? r.deleteService(t) : d() : l("El identificador del servicio no es válido.")), a.handle("reservations:list", (e, t) => Ce(t) ? r ? r.listReservations(t) : d() : l("Los filtros de reservas no son válidos.")), a.handle("reservations:get", (e, t) => u(t) ? r ? r.getReservation(t) : d() : l("El identificador de la reserva no es válido.")), a.handle("reservations:create", (e, t) => te(t) ? r ? r.createReservation(t) : d() : l("Los datos de la reserva no son válidos.")), a.handle("reservations:update", (e, t, n) => !u(t) || !te(n) ? l("Los datos para actualizar la reserva no son válidos.") : r ? r.updateReservation(t, n) : d()), a.handle("reservations:remove", (e, t) => u(t) ? r ? r.deleteReservation(t) : d() : l("El identificador de la reserva no es válido.")), a.handle("orders:list", () => r ? r.listOrders() : d()), a.handle("orders:get", (e, t) => u(t) ? r ? r.getOrder(t) : d() : l("El identificador del pedido no es válido.")), a.handle("orders:fulfillment", (e, t, n) => !u(t) || !Ve(n) ? l("El cambio de preparación no es válido.") : r ? r.updateOrderFulfillment(t, n) : d()), a.handle("orders:payment", (e, t, n) => !u(t) || !xe(n) ? l("El cambio de pago no es válido.") : r ? r.updateOrderPayment(t, n) : d());
}
function le() {
  k = new ne({
    width: 1440,
    height: 1024,
    minWidth: 1024,
    minHeight: 720,
    useContentSize: !0,
    backgroundColor: "#f4f6f9",
    icon: E.join(de, "electron-vite.svg"),
    webPreferences: {
      preload: E.join(oe, "preload.mjs"),
      contextIsolation: !0,
      nodeIntegration: !1
    }
  }), K ? k.loadURL(K) : k.loadFile(E.join(ae, "index.html"));
}
A.on("window-all-closed", () => {
  r == null || r.logout(), process.platform !== "darwin" && (A.quit(), k = null);
});
A.on("activate", () => {
  ne.getAllWindows().length === 0 && le();
});
A.whenReady().then(() => {
  Ue(), Fe(), le();
});
export {
  Ye as MAIN_DIST,
  ae as RENDERER_DIST,
  K as VITE_DEV_SERVER_URL
};
