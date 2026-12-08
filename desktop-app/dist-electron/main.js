var Q = Object.defineProperty;
var Z = (e, t, n) => t in e ? Q(e, t, { enumerable: !0, configurable: !0, writable: !0, value: n }) : e[t] = n;
var V = (e, t, n) => Z(e, typeof t != "symbol" ? t + "" : t, n);
import { app as T, BrowserWindow as K, ipcMain as a } from "electron";
import { fileURLToPath as ee } from "node:url";
import y from "node:path";
const m = (e) => typeof e == "object" && e !== null && !Array.isArray(e), l = (e) => typeof e == "string", R = (e) => typeof e == "boolean", z = (e) => typeof e == "number" && Number.isFinite(e), p = (e) => Number.isInteger(e), _ = (e) => e === null || l(e), H = (e) => e === null || p(e), te = (e) => e === null || z(e);
function s(e, t, n) {
  return t in e ? e[t] : n;
}
function S(e) {
  return m(e) ? p(e.id) && l(e.name) && l(e.email) && _(s(e, "phone", null)) && _(s(e, "avatar", null)) && R(s(e, "is_active", !0)) : !1;
}
function ne(e) {
  return m(e) && l(e.message) && S(e.client);
}
function b(e) {
  return m(e) ? p(e.id) && l(e.name) && l(e.author) && z(e.price) && p(s(e, "stock", 0)) && R(s(e, "is_active", !0)) && _(s(e, "genre", null)) && H(s(e, "release_year", null)) && _(s(e, "cover_url", null)) && _(s(e, "description", null)) && _(s(e, "label", null)) && te(s(e, "rental_price", null)) && p(s(e, "rental_days", 7)) && R(s(e, "rental_available", !0)) : !1;
}
function w(e) {
  return m(e) ? p(e.id) && l(e.name) && l(s(e, "description", "")) && z(e.price) && p(e.duration_minutes) && R(s(e, "is_active", !0)) : !1;
}
function E(e) {
  const t = e;
  return {
    id: e.id,
    name: e.name,
    author: e.author,
    price: e.price,
    stock: s(t, "stock", 0),
    is_active: s(t, "is_active", !0),
    genre: s(t, "genre", null),
    release_year: s(t, "release_year", null),
    cover_url: s(t, "cover_url", null),
    description: s(t, "description", null),
    label: s(t, "label", null),
    rental_price: s(t, "rental_price", null),
    rental_days: s(t, "rental_days", 7),
    rental_available: s(t, "rental_available", !0)
  };
}
function k(e) {
  const t = e;
  return {
    id: e.id,
    name: e.name,
    description: s(t, "description", ""),
    price: e.price,
    duration_minutes: e.duration_minutes,
    is_active: s(t, "is_active", !0)
  };
}
function ie(e) {
  return m(e) && l(e.message) && b(e.vinyl);
}
function re(e) {
  return m(e) && l(e.message) && w(e.service);
}
function se(e) {
  return m(e) ? H(s(e, "id", null)) && p(e.client_id) && p(e.service_id) && l(e.reservation_date) && l(e.starts_at) && l(e.ends_at) && l(s(e, "status", "pending")) && _(s(e, "notes", null)) : !1;
}
function oe(e, t) {
  return Array.isArray(e) && e.every(t);
}
function A(e, t) {
  return { method: e, headers: { "Content-Type": "application/json" }, body: JSON.stringify(t) };
}
function h(e) {
  return { ok: !1, error: e };
}
function ae(e) {
  if (m(e)) {
    if (l(e.detail)) return e.detail;
    if (Array.isArray(e.detail)) {
      const t = e.detail.flatMap((n) => {
        if (!m(n) || !l(n.msg)) return [];
        const r = Array.isArray(n.loc) ? n.loc.filter((o) => typeof o == "string" || typeof o == "number").slice(1).join(".") : "";
        return [r ? `${r}: ${n.msg}` : n.msg];
      });
      return t.length > 0 ? t.join(" · ") : void 0;
    }
  }
}
function ce(e, t) {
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
class le {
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
    const r = n.data;
    if (!m(r) || !l(r.access_token) || r.access_token.length < 1 || s(r, "token_type", "bearer") !== "bearer" || !p(s(r, "expires_in", 0)) || r.expires_in <= 0)
      return h({
        kind: "invalid-response",
        message: "La API de acceso devolvió una respuesta inválida. Puedes intentarlo de nuevo."
      });
    const o = Date.now() + r.expires_in * 1e3;
    return this.session = { token: r.access_token, username: t.username, expiresAt: o }, this.scheduleExpiry(o), { ok: !0, data: { username: t.username, expiresAt: o } };
  }
  async listClients() {
    return this.list("clients", "clients", S, "clientes");
  }
  async getClient(t) {
    return this.item("clients", `clients/${t}`, { method: "GET" }, S, "cliente");
  }
  async createClient(t) {
    return this.item("clients", "clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(t)
    }, S, "cliente creado");
  }
  async updateClient(t, n) {
    return this.item("clients", `clients/${t}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(n)
    }, S, "cliente actualizado");
  }
  async deleteClient(t) {
    return this.item(
      "clients",
      `clients/${t}`,
      { method: "DELETE" },
      ne,
      "confirmación de baja"
    );
  }
  async listVinyls() {
    const t = await this.list("vinyls", "vinyls", b, "discos");
    return t.ok ? { ok: !0, data: t.data.map(E) } : t;
  }
  async getVinyl(t) {
    const n = await this.item("vinyls", `vinyls/${t}`, { method: "GET" }, b, "disco");
    return n.ok ? { ok: !0, data: E(n.data) } : n;
  }
  async createVinyl(t) {
    const n = await this.item("vinyls", "vinyls", A("POST", t), b, "disco creado");
    return n.ok ? { ok: !0, data: E(n.data) } : n;
  }
  async updateVinyl(t, n) {
    const r = await this.item("vinyls", `vinyls/${t}`, A("PUT", n), b, "disco actualizado");
    return r.ok ? { ok: !0, data: E(r.data) } : r;
  }
  async deleteVinyl(t) {
    const n = await this.item("vinyls", `vinyls/${t}`, { method: "DELETE" }, ie, "confirmación de eliminación");
    return n.ok ? { ok: !0, data: { message: n.data.message, vinyl: E(n.data.vinyl) } } : n;
  }
  async listServices() {
    const t = await this.list("services", "services", w, "servicios");
    return t.ok ? { ok: !0, data: t.data.map(k) } : t;
  }
  async getService(t) {
    const n = await this.item("services", `services/${t}`, { method: "GET" }, w, "servicio");
    return n.ok ? { ok: !0, data: k(n.data) } : n;
  }
  async createService(t) {
    const n = await this.item("services", "services", A("POST", t), w, "servicio creado");
    return n.ok ? { ok: !0, data: k(n.data) } : n;
  }
  async updateService(t, n) {
    const r = await this.item("services", `services/${t}`, A("PUT", n), w, "servicio actualizado");
    return r.ok ? { ok: !0, data: k(r.data) } : r;
  }
  async deactivateService(t) {
    const n = await this.item("services", `services/${t}/deactivate`, { method: "PATCH" }, w, "servicio desactivado");
    return n.ok ? { ok: !0, data: k(n.data) } : n;
  }
  async deleteService(t) {
    const n = await this.item("services", `services/${t}`, { method: "DELETE" }, re, "confirmación de eliminación");
    return n.ok ? { ok: !0, data: { message: n.data.message, service: k(n.data.service) } } : n;
  }
  async listReservations(t) {
    const n = new URLSearchParams();
    (t == null ? void 0 : t.clientId) !== void 0 && n.set("client_id", String(t.clientId)), t != null && t.date && n.set("date", t.date);
    const r = n.size > 0 ? `?${n.toString()}` : "";
    return this.list("reservations", `getreservations${r}`, se, "reservas");
  }
  async item(t, n, r, o, f) {
    const d = await this.request(t, n, r, !0);
    return d.ok ? o(d.data) ? { ok: !0, data: d.data } : h({
      kind: "invalid-response",
      message: `La API devolvió ${f} con un formato inesperado. Puedes volver a intentarlo.`
    }) : d;
  }
  async list(t, n, r, o) {
    const f = await this.request(t, n, { method: "GET" }, !0);
    return f.ok ? oe(f.data, r) ? { ok: !0, data: f.data } : h({
      kind: "invalid-response",
      message: `La API devolvió ${o} con un formato inesperado. Puedes volver a intentarlo.`
    }) : f;
  }
  async request(t, n, r, o) {
    const f = new Headers(r.headers);
    if (o) {
      if (!this.getPublicSession() || !this.session)
        return h({ kind: "unauthorized", message: "La sesión administrativa ha caducado." });
      f.set("Authorization", `Bearer ${this.session.token}`);
    }
    let d;
    try {
      d = await fetch(new URL(n, this.config[t]), { ...r, headers: f });
    } catch {
      return h({
        kind: "network",
        message: "No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo."
      });
    }
    if (d.status === 401)
      return o && this.clearSession("unauthorized"), h({
        kind: "unauthorized",
        status: 401,
        message: o ? "La sesión ya no es válida. Inicia sesión de nuevo." : "El usuario o la contraseña no son válidos."
      });
    let N = null;
    if (d.status !== 204) {
      if (!(d.headers.get("content-type") ?? "").toLowerCase().includes("application/json"))
        return h({
          kind: "invalid-response",
          status: d.status,
          message: "La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo."
        });
      try {
        N = await d.json();
      } catch {
        return h({
          kind: "invalid-response",
          status: d.status,
          message: "La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo."
        });
      }
    }
    if (!d.ok) {
      const O = ae(N);
      return h({
        kind: "http",
        status: d.status,
        message: ce(d.status, O)
      });
    }
    return { ok: !0, data: N };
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
const de = [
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
], ue = ["name", "description", "price", "duration_minutes", "is_active"], fe = 1948;
function M(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function Y(e, t) {
  return Object.keys(e).length === t.length && t.every((r) => r in e);
}
const j = (e, t) => typeof e == "string" && e.trim().length > 0 && e.length <= t, C = (e, t) => e === null || typeof e == "string" && e.length <= t, x = (e) => typeof e == "number" && Number.isFinite(e) && e >= 0, L = (e, t, n) => Number.isInteger(e) && e >= t && e <= n;
function g(e) {
  return Number.isInteger(e) && e > 0;
}
function B(e, t = (/* @__PURE__ */ new Date()).getFullYear()) {
  return !M(e) || !Y(e, de) ? !1 : j(e.name, 200) && j(e.author, 200) && x(e.price) && L(e.stock, 0, Number.MAX_SAFE_INTEGER) && typeof e.is_active == "boolean" && C(e.genre, 100) && (e.release_year === null || L(e.release_year, fe, t)) && (e.cover_url === null || typeof e.cover_url == "string" && /^https?:\/\//.test(e.cover_url)) && C(e.description, 2e3) && C(e.label, 100) && (e.rental_price === null || x(e.rental_price)) && L(e.rental_days, 1, 30) && typeof e.rental_available == "boolean";
}
function F(e) {
  return !M(e) || !Y(e, ue) ? !1 : j(e.name, 150) && typeof e.description == "string" && x(e.price) && L(e.duration_minutes, 1, 1440) && typeof e.is_active == "boolean";
}
const pe = {
  clients: "VINYLLAB_DESKTOP_CLIENTS_API_URL",
  vinyls: "VINYLLAB_DESKTOP_VINYLS_API_URL",
  services: "VINYLLAB_DESKTOP_SERVICES_API_URL",
  reservations: "VINYLLAB_DESKTOP_RESERVATIONS_API_URL"
};
function P(e, t) {
  var f;
  const n = pe[e], r = (f = process.env[n]) == null ? void 0 : f.trim();
  if (!r)
    throw new Error(`Falta la variable de entorno ${n}.`);
  let o;
  try {
    o = new URL(r);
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
function me(e) {
  return {
    clients: P("clients", e),
    vinyls: P("vinyls", e),
    services: P("services", e),
    reservations: P("reservations", e)
  };
}
const J = y.dirname(ee(import.meta.url));
process.env.APP_ROOT = y.join(J, "..");
const D = process.env.VITE_DEV_SERVER_URL, Te = y.join(process.env.APP_ROOT, "dist-electron"), G = y.join(process.env.APP_ROOT, "dist"), W = D ? y.join(process.env.APP_ROOT, "public") : G;
process.env.VITE_PUBLIC = W;
let v = null, i = null, U = "";
function c() {
  return {
    ok: !1,
    error: {
      kind: "configuration",
      message: U || "No se pudo cargar la configuración de las APIs."
    }
  };
}
function u(e) {
  return { ok: !1, error: { kind: "invalid-request", message: e } };
}
function he() {
  try {
    const e = me(T.isPackaged);
    i = new le(e, (t) => {
      v == null || v.webContents.send("session:ended", t);
    }), U = "";
  } catch (e) {
    i = null, U = e instanceof Error ? e.message : "La configuración de las APIs no es válida.";
  }
}
function ye(e) {
  if (typeof e != "object" || e === null) return !1;
  const t = e;
  return typeof t.username == "string" && t.username.trim().length > 0 && t.username.length <= 128 && typeof t.password == "string" && t.password.length > 0 && t.password.length <= 256;
}
function q(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function I(e) {
  return Number.isInteger(e) && e > 0;
}
function $(e) {
  return e === null || typeof e == "string";
}
function ge(e) {
  if (!q(e)) return !1;
  const t = /* @__PURE__ */ new Set(["name", "email", "password", "phone", "avatar", "is_active"]);
  return Object.keys(e).every((n) => t.has(n)) && typeof e.name == "string" && e.name.trim().length > 0 && e.name.length <= 160 && typeof e.email == "string" && e.email.trim().length >= 3 && e.email.length <= 254 && typeof e.password == "string" && e.password.length >= 4 && e.password.length <= 256 && $(e.phone) && $(e.avatar) && typeof e.is_active == "boolean";
}
function _e(e) {
  if (!q(e)) return !1;
  const t = Object.keys(e), n = /* @__PURE__ */ new Set(["name", "email", "phone", "avatar", "is_active"]);
  return !(t.length === 0 || !t.every((r) => n.has(r)) || "name" in e && (typeof e.name != "string" || e.name.trim().length === 0 || e.name.length > 160) || "email" in e && (typeof e.email != "string" || e.email.trim().length < 3 || e.email.length > 254) || "phone" in e && !$(e.phone) || "avatar" in e && !$(e.avatar) || "is_active" in e && typeof e.is_active != "boolean");
}
function ve(e) {
  return e === void 0 ? !0 : !(!q(e) || !Object.keys(e).every((n) => ["clientId", "date"].includes(n)) || "clientId" in e && !I(e.clientId) || "date" in e && (typeof e.date != "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)));
}
function ke() {
  a.handle("session:get", () => (i == null ? void 0 : i.getPublicSession()) ?? null), a.handle("session:login", async (e, t) => ye(t) ? i ? i.login(t) : c() : {
    ok: !1,
    error: { kind: "invalid-request", message: "Introduce un usuario y una contraseña válidos." }
  }), a.handle("session:logout", () => {
    i == null || i.logout();
  }), a.handle("clients:list", () => i ? i.listClients() : c()), a.handle("clients:get", (e, t) => I(t) ? i ? i.getClient(t) : c() : u("El identificador del cliente no es válido.")), a.handle("clients:create", (e, t) => ge(t) ? i ? i.createClient(t) : c() : u("Los datos del cliente no son válidos.")), a.handle("clients:update", (e, t, n) => !I(t) || !_e(n) ? u("Los datos para actualizar el cliente no son válidos.") : i ? i.updateClient(t, n) : c()), a.handle("clients:remove", (e, t) => I(t) ? i ? i.deleteClient(t) : c() : u("El identificador del cliente no es válido.")), a.handle("vinyls:list", () => i ? i.listVinyls() : c()), a.handle("vinyls:get", (e, t) => g(t) ? i ? i.getVinyl(t) : c() : u("El identificador del disco no es válido.")), a.handle("vinyls:create", (e, t) => B(t) ? i ? i.createVinyl(t) : c() : u("Los datos del disco no son válidos.")), a.handle("vinyls:update", (e, t, n) => !g(t) || !B(n) ? u("Los datos para actualizar el disco no son válidos.") : i ? i.updateVinyl(t, n) : c()), a.handle("vinyls:remove", (e, t) => g(t) ? i ? i.deleteVinyl(t) : c() : u("El identificador del disco no es válido.")), a.handle("services:list", () => i ? i.listServices() : c()), a.handle("services:get", (e, t) => g(t) ? i ? i.getService(t) : c() : u("El identificador del servicio no es válido.")), a.handle("services:create", (e, t) => F(t) ? i ? i.createService(t) : c() : u("Los datos del servicio no son válidos.")), a.handle("services:update", (e, t, n) => !g(t) || !F(n) ? u("Los datos para actualizar el servicio no son válidos.") : i ? i.updateService(t, n) : c()), a.handle("services:deactivate", (e, t) => g(t) ? i ? i.deactivateService(t) : c() : u("El identificador del servicio no es válido.")), a.handle("services:remove", (e, t) => g(t) ? i ? i.deleteService(t) : c() : u("El identificador del servicio no es válido.")), a.handle("reservations:list", (e, t) => ve(t) ? i ? i.listReservations(t) : c() : u("Los filtros de reservas no son válidos."));
}
function X() {
  v = new K({
    width: 1440,
    height: 1024,
    minWidth: 1024,
    minHeight: 720,
    useContentSize: !0,
    backgroundColor: "#f4f6f9",
    icon: y.join(W, "electron-vite.svg"),
    webPreferences: {
      preload: y.join(J, "preload.mjs"),
      contextIsolation: !0,
      nodeIntegration: !1
    }
  }), D ? v.loadURL(D) : v.loadFile(y.join(G, "index.html"));
}
T.on("window-all-closed", () => {
  i == null || i.logout(), process.platform !== "darwin" && (T.quit(), v = null);
});
T.on("activate", () => {
  K.getAllWindows().length === 0 && X();
});
T.whenReady().then(() => {
  he(), ke(), X();
});
export {
  Te as MAIN_DIST,
  G as RENDERER_DIST,
  D as VITE_DEV_SERVER_URL
};
