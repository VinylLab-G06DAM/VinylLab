var se = Object.defineProperty;
var ie = (e, t, n) => t in e ? se(e, t, { enumerable: !0, configurable: !0, writable: !0, value: n }) : e[t] = n;
var V = (e, t, n) => ie(e, typeof t != "symbol" ? t + "" : t, n);
import { app as R, BrowserWindow as W, ipcMain as a } from "electron";
import { fileURLToPath as oe } from "node:url";
import _ from "node:path";
const X = ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"], h = (e) => typeof e == "object" && e !== null && !Array.isArray(e), d = (e) => typeof e == "string", N = (e) => typeof e == "boolean", B = (e) => typeof e == "number" && Number.isFinite(e), m = (e) => Number.isInteger(e), g = (e) => e === null || d(e), ae = (e) => e === null || m(e), ce = (e) => e === null || B(e);
function i(e, t, n) {
  return t in e ? e[t] : n;
}
function T(e) {
  return h(e) ? m(e.id) && d(e.name) && d(e.email) && g(i(e, "phone", null)) && g(i(e, "avatar", null)) && N(i(e, "is_active", !0)) : !1;
}
function le(e) {
  return h(e) && d(e.message) && T(e.client);
}
function b(e) {
  return h(e) ? m(e.id) && d(e.name) && d(e.author) && B(e.price) && m(i(e, "stock", 0)) && N(i(e, "is_active", !0)) && g(i(e, "genre", null)) && ae(i(e, "release_year", null)) && g(i(e, "cover_url", null)) && g(i(e, "description", null)) && g(i(e, "label", null)) && ce(i(e, "rental_price", null)) && m(i(e, "rental_days", 7)) && N(i(e, "rental_available", !0)) : !1;
}
function w(e) {
  return h(e) ? m(e.id) && d(e.name) && d(i(e, "description", "")) && B(e.price) && m(e.duration_minutes) && N(i(e, "is_active", !0)) : !1;
}
function S(e) {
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
function E(e) {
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
function de(e) {
  return h(e) && d(e.message) && b(e.vinyl);
}
function ue(e) {
  return h(e) && d(e.message) && w(e.service);
}
const fe = /^\d{4}-\d{2}-\d{2}$/, K = /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
function P(e) {
  if (!h(e)) return !1;
  const t = i(e, "status", "PENDING");
  return m(i(e, "id", 0)) && m(e.client_id) && m(e.service_id) && d(e.reservation_date) && fe.test(e.reservation_date) && d(e.starts_at) && K.test(e.starts_at) && d(e.ends_at) && K.test(e.ends_at) && d(t) && X.includes(t) && g(i(e, "notes", null));
}
function A(e) {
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
function pe(e) {
  return h(e) && d(e.message);
}
function me(e, t) {
  return Array.isArray(e) && e.every(t);
}
function k(e, t) {
  return { method: e, headers: { "Content-Type": "application/json" }, body: JSON.stringify(t) };
}
function y(e) {
  return { ok: !1, error: e };
}
function he(e) {
  if (h(e)) {
    if (d(e.detail)) return e.detail;
    if (Array.isArray(e.detail)) {
      const t = e.detail.flatMap((n) => {
        if (!h(n) || !d(n.msg)) return [];
        const s = Array.isArray(n.loc) ? n.loc.filter((o) => typeof o == "string" || typeof o == "number").slice(1).join(".") : "";
        return [s ? `${s}: ${n.msg}` : n.msg];
      });
      return t.length > 0 ? t.join(" · ") : void 0;
    }
  }
}
function ye(e, t) {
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
class _e {
  constructor(t, n) {
    V(this, "session", null);
    V(this, "expiryTimer", null);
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
    if (!h(s) || !d(s.access_token) || s.access_token.length < 1 || i(s, "token_type", "bearer") !== "bearer" || !m(i(s, "expires_in", 0)) || s.expires_in <= 0)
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
      le,
      "confirmación de baja"
    );
  }
  async listVinyls() {
    const t = await this.list("vinyls", "vinyls", b, "discos");
    return t.ok ? { ok: !0, data: t.data.map(S) } : t;
  }
  async getVinyl(t) {
    const n = await this.item("vinyls", `vinyls/${t}`, { method: "GET" }, b, "disco");
    return n.ok ? { ok: !0, data: S(n.data) } : n;
  }
  async createVinyl(t) {
    const n = await this.item("vinyls", "vinyls", k("POST", t), b, "disco creado");
    return n.ok ? { ok: !0, data: S(n.data) } : n;
  }
  async updateVinyl(t, n) {
    const s = await this.item("vinyls", `vinyls/${t}`, k("PUT", n), b, "disco actualizado");
    return s.ok ? { ok: !0, data: S(s.data) } : s;
  }
  async deleteVinyl(t) {
    const n = await this.item("vinyls", `vinyls/${t}`, { method: "DELETE" }, de, "confirmación de eliminación");
    return n.ok ? { ok: !0, data: { message: n.data.message, vinyl: S(n.data.vinyl) } } : n;
  }
  async listServices() {
    const t = await this.list("services", "services", w, "servicios");
    return t.ok ? { ok: !0, data: t.data.map(E) } : t;
  }
  async getService(t) {
    const n = await this.item("services", `services/${t}`, { method: "GET" }, w, "servicio");
    return n.ok ? { ok: !0, data: E(n.data) } : n;
  }
  async createService(t) {
    const n = await this.item("services", "services", k("POST", t), w, "servicio creado");
    return n.ok ? { ok: !0, data: E(n.data) } : n;
  }
  async updateService(t, n) {
    const s = await this.item("services", `services/${t}`, k("PUT", n), w, "servicio actualizado");
    return s.ok ? { ok: !0, data: E(s.data) } : s;
  }
  async deactivateService(t) {
    const n = await this.item("services", `services/${t}/deactivate`, { method: "PATCH" }, w, "servicio desactivado");
    return n.ok ? { ok: !0, data: E(n.data) } : n;
  }
  async deleteService(t) {
    const n = await this.item("services", `services/${t}`, { method: "DELETE" }, ue, "confirmación de eliminación");
    return n.ok ? { ok: !0, data: { message: n.data.message, service: E(n.data.service) } } : n;
  }
  async listReservations(t) {
    const n = new URLSearchParams();
    (t == null ? void 0 : t.clientId) !== void 0 && n.set("client_id", String(t.clientId)), t != null && t.date && n.set("date", t.date);
    const s = n.size > 0 ? `?${n.toString()}` : "", o = await this.list("reservations", `getreservations${s}`, P, "reservas");
    return o.ok ? { ok: !0, data: o.data.map(A) } : o;
  }
  async getReservation(t) {
    const n = await this.item("reservations", `getreservations/${t}`, { method: "GET" }, P, "reserva");
    return n.ok ? { ok: !0, data: A(n.data) } : n;
  }
  async createReservation(t) {
    const n = await this.item("reservations", "postreservation", k("POST", t), P, "reserva creada");
    return n.ok ? { ok: !0, data: A(n.data) } : n;
  }
  async updateReservation(t, n) {
    const s = await this.item("reservations", `putreservation/${t}`, k("PUT", n), P, "reserva actualizada");
    return s.ok ? { ok: !0, data: A(s.data) } : s;
  }
  async deleteReservation(t) {
    return this.item("reservations", `deletereservation/${t}`, { method: "DELETE" }, pe, "confirmación de eliminación");
  }
  async item(t, n, s, o, p) {
    const u = await this.request(t, n, s, !0);
    return u.ok ? o(u.data) ? { ok: !0, data: u.data } : y({
      kind: "invalid-response",
      message: `La API devolvió ${p} con un formato inesperado. Puedes volver a intentarlo.`
    }) : u;
  }
  async list(t, n, s, o) {
    const p = await this.request(t, n, { method: "GET" }, !0);
    return p.ok ? me(p.data, s) ? { ok: !0, data: p.data } : y({
      kind: "invalid-response",
      message: `La API devolvió ${o} con un formato inesperado. Puedes volver a intentarlo.`
    }) : p;
  }
  async request(t, n, s, o) {
    const p = new Headers(s.headers);
    if (o) {
      if (!this.getPublicSession() || !this.session)
        return y({ kind: "unauthorized", message: "La sesión administrativa ha caducado." });
      p.set("Authorization", `Bearer ${this.session.token}`);
    }
    let u;
    try {
      u = await fetch(new URL(n, this.config[t]), { ...s, headers: p });
    } catch {
      return y({
        kind: "network",
        message: "No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo."
      });
    }
    if (u.status === 401)
      return o && this.clearSession("unauthorized"), y({
        kind: "unauthorized",
        status: 401,
        message: o ? "La sesión ya no es válida. Inicia sesión de nuevo." : "El usuario o la contraseña no son válidos."
      });
    let C = null;
    if (u.status !== 204) {
      if (!(u.headers.get("content-type") ?? "").toLowerCase().includes("application/json"))
        return y({
          kind: "invalid-response",
          status: u.status,
          message: "La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo."
        });
      try {
        C = await u.json();
      } catch {
        return y({
          kind: "invalid-response",
          status: u.status,
          message: "La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo."
        });
      }
    }
    if (!u.ok) {
      const D = he(C);
      return y({
        kind: "http",
        status: u.status,
        message: ye(u.status, D)
      });
    }
    return { ok: !0, data: C };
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
const ge = [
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
], ve = ["name", "description", "price", "duration_minutes", "is_active"], Ee = 1948;
function O(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function G(e, t) {
  return Object.keys(e).length === t.length && t.every((s) => s in e);
}
const U = (e, t) => typeof e == "string" && e.trim().length > 0 && e.length <= t, j = (e, t) => e === null || typeof e == "string" && e.length <= t, z = (e) => typeof e == "number" && Number.isFinite(e) && e >= 0, I = (e, t, n) => Number.isInteger(e) && e >= t && e <= n;
function f(e) {
  return Number.isInteger(e) && e > 0;
}
function M(e, t = (/* @__PURE__ */ new Date()).getFullYear()) {
  return !O(e) || !G(e, ge) ? !1 : U(e.name, 200) && U(e.author, 200) && z(e.price) && I(e.stock, 0, Number.MAX_SAFE_INTEGER) && typeof e.is_active == "boolean" && j(e.genre, 100) && (e.release_year === null || I(e.release_year, Ee, t)) && (e.cover_url === null || typeof e.cover_url == "string" && /^https?:\/\//.test(e.cover_url)) && j(e.description, 2e3) && j(e.label, 100) && (e.rental_price === null || z(e.rental_price)) && I(e.rental_days, 1, 30) && typeof e.rental_available == "boolean";
}
function H(e) {
  return !O(e) || !G(e, ve) ? !1 : U(e.name, 150) && typeof e.description == "string" && z(e.price) && I(e.duration_minutes, 1, 1440) && typeof e.is_active == "boolean";
}
const ke = ["client_id", "service_id", "reservation_date", "starts_at", "ends_at", "status", "notes"];
function Z(e) {
  if (typeof e != "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e)) return !1;
  const t = /* @__PURE__ */ new Date(`${e}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(e);
}
const Y = (e) => typeof e == "string" && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(e);
function J(e) {
  return !O(e) || !G(e, ke) ? !1 : f(e.client_id) && f(e.service_id) && Z(e.reservation_date) && Y(e.starts_at) && Y(e.ends_at) && typeof e.status == "string" && X.includes(e.status) && (e.notes === null || typeof e.notes == "string");
}
function we(e) {
  return e === void 0 ? !0 : !(!O(e) || !Object.keys(e).every((t) => ["clientId", "date"].includes(t)) || "clientId" in e && !f(e.clientId) || "date" in e && !Z(e.date));
}
const Se = {
  clients: "VINYLLAB_DESKTOP_CLIENTS_API_URL",
  vinyls: "VINYLLAB_DESKTOP_VINYLS_API_URL",
  services: "VINYLLAB_DESKTOP_SERVICES_API_URL",
  reservations: "VINYLLAB_DESKTOP_RESERVATIONS_API_URL"
};
function L(e, t) {
  var p;
  const n = Se[e], s = (p = process.env[n]) == null ? void 0 : p.trim();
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
function Te(e) {
  return {
    clients: L("clients", e),
    vinyls: L("vinyls", e),
    services: L("services", e),
    reservations: L("reservations", e)
  };
}
const Q = _.dirname(oe(import.meta.url));
process.env.APP_ROOT = _.join(Q, "..");
const q = process.env.VITE_DEV_SERVER_URL, Ce = _.join(process.env.APP_ROOT, "dist-electron"), ee = _.join(process.env.APP_ROOT, "dist"), te = q ? _.join(process.env.APP_ROOT, "public") : ee;
process.env.VITE_PUBLIC = te;
let v = null, r = null, F = "";
function c() {
  return {
    ok: !1,
    error: {
      kind: "configuration",
      message: F || "No se pudo cargar la configuración de las APIs."
    }
  };
}
function l(e) {
  return { ok: !1, error: { kind: "invalid-request", message: e } };
}
function be() {
  try {
    const e = Te(R.isPackaged);
    r = new _e(e, (t) => {
      v == null || v.webContents.send("session:ended", t);
    }), F = "";
  } catch (e) {
    r = null, F = e instanceof Error ? e.message : "La configuración de las APIs no es válida.";
  }
}
function Re(e) {
  if (typeof e != "object" || e === null) return !1;
  const t = e;
  return typeof t.username == "string" && t.username.trim().length > 0 && t.username.length <= 128 && typeof t.password == "string" && t.password.length > 0 && t.password.length <= 256;
}
function ne(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function x(e) {
  return Number.isInteger(e) && e > 0;
}
function $(e) {
  return e === null || typeof e == "string";
}
function Pe(e) {
  if (!ne(e)) return !1;
  const t = /* @__PURE__ */ new Set(["name", "email", "password", "phone", "avatar", "is_active"]);
  return Object.keys(e).every((n) => t.has(n)) && typeof e.name == "string" && e.name.trim().length > 0 && e.name.length <= 160 && typeof e.email == "string" && e.email.trim().length >= 3 && e.email.length <= 254 && typeof e.password == "string" && e.password.length >= 4 && e.password.length <= 256 && $(e.phone) && $(e.avatar) && typeof e.is_active == "boolean";
}
function Ae(e) {
  if (!ne(e)) return !1;
  const t = Object.keys(e), n = /* @__PURE__ */ new Set(["name", "email", "phone", "avatar", "is_active"]);
  return !(t.length === 0 || !t.every((s) => n.has(s)) || "name" in e && (typeof e.name != "string" || e.name.trim().length === 0 || e.name.length > 160) || "email" in e && (typeof e.email != "string" || e.email.trim().length < 3 || e.email.length > 254) || "phone" in e && !$(e.phone) || "avatar" in e && !$(e.avatar) || "is_active" in e && typeof e.is_active != "boolean");
}
function Le() {
  a.handle("session:get", () => (r == null ? void 0 : r.getPublicSession()) ?? null), a.handle("session:login", async (e, t) => Re(t) ? r ? r.login(t) : c() : {
    ok: !1,
    error: { kind: "invalid-request", message: "Introduce un usuario y una contraseña válidos." }
  }), a.handle("session:logout", () => {
    r == null || r.logout();
  }), a.handle("clients:list", () => r ? r.listClients() : c()), a.handle("clients:get", (e, t) => x(t) ? r ? r.getClient(t) : c() : l("El identificador del cliente no es válido.")), a.handle("clients:create", (e, t) => Pe(t) ? r ? r.createClient(t) : c() : l("Los datos del cliente no son válidos.")), a.handle("clients:update", (e, t, n) => !x(t) || !Ae(n) ? l("Los datos para actualizar el cliente no son válidos.") : r ? r.updateClient(t, n) : c()), a.handle("clients:remove", (e, t) => x(t) ? r ? r.deleteClient(t) : c() : l("El identificador del cliente no es válido.")), a.handle("vinyls:list", () => r ? r.listVinyls() : c()), a.handle("vinyls:get", (e, t) => f(t) ? r ? r.getVinyl(t) : c() : l("El identificador del disco no es válido.")), a.handle("vinyls:create", (e, t) => M(t) ? r ? r.createVinyl(t) : c() : l("Los datos del disco no son válidos.")), a.handle("vinyls:update", (e, t, n) => !f(t) || !M(n) ? l("Los datos para actualizar el disco no son válidos.") : r ? r.updateVinyl(t, n) : c()), a.handle("vinyls:remove", (e, t) => f(t) ? r ? r.deleteVinyl(t) : c() : l("El identificador del disco no es válido.")), a.handle("services:list", () => r ? r.listServices() : c()), a.handle("services:get", (e, t) => f(t) ? r ? r.getService(t) : c() : l("El identificador del servicio no es válido.")), a.handle("services:create", (e, t) => H(t) ? r ? r.createService(t) : c() : l("Los datos del servicio no son válidos.")), a.handle("services:update", (e, t, n) => !f(t) || !H(n) ? l("Los datos para actualizar el servicio no son válidos.") : r ? r.updateService(t, n) : c()), a.handle("services:deactivate", (e, t) => f(t) ? r ? r.deactivateService(t) : c() : l("El identificador del servicio no es válido.")), a.handle("services:remove", (e, t) => f(t) ? r ? r.deleteService(t) : c() : l("El identificador del servicio no es válido.")), a.handle("reservations:list", (e, t) => we(t) ? r ? r.listReservations(t) : c() : l("Los filtros de reservas no son válidos.")), a.handle("reservations:get", (e, t) => f(t) ? r ? r.getReservation(t) : c() : l("El identificador de la reserva no es válido.")), a.handle("reservations:create", (e, t) => J(t) ? r ? r.createReservation(t) : c() : l("Los datos de la reserva no son válidos.")), a.handle("reservations:update", (e, t, n) => !f(t) || !J(n) ? l("Los datos para actualizar la reserva no son válidos.") : r ? r.updateReservation(t, n) : c()), a.handle("reservations:remove", (e, t) => f(t) ? r ? r.deleteReservation(t) : c() : l("El identificador de la reserva no es válido."));
}
function re() {
  v = new W({
    width: 1440,
    height: 1024,
    minWidth: 1024,
    minHeight: 720,
    useContentSize: !0,
    backgroundColor: "#f4f6f9",
    icon: _.join(te, "electron-vite.svg"),
    webPreferences: {
      preload: _.join(Q, "preload.mjs"),
      contextIsolation: !0,
      nodeIntegration: !1
    }
  }), q ? v.loadURL(q) : v.loadFile(_.join(ee, "index.html"));
}
R.on("window-all-closed", () => {
  r == null || r.logout(), process.platform !== "darwin" && (R.quit(), v = null);
});
R.on("activate", () => {
  W.getAllWindows().length === 0 && re();
});
R.whenReady().then(() => {
  be(), Le(), re();
});
export {
  Ce as MAIN_DIST,
  ee as RENDERER_DIST,
  q as VITE_DEV_SERVER_URL
};
