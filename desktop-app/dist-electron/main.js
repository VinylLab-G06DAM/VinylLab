var D = Object.defineProperty;
var U = (e, n, t) => n in e ? D(e, n, { enumerable: !0, configurable: !0, writable: !0, value: t }) : e[n] = t;
var L = (e, n, t) => U(e, typeof n != "symbol" ? n + "" : n, t);
import { app as A, BrowserWindow as N, ipcMain as d } from "electron";
import { fileURLToPath as q } from "node:url";
import m from "node:path";
const y = (e) => typeof e == "object" && e !== null && !Array.isArray(e), l = (e) => typeof e == "string", E = (e) => typeof e == "boolean", $ = (e) => typeof e == "number" && Number.isFinite(e), p = (e) => Number.isInteger(e), h = (e) => e === null || l(e), k = (e) => e === null || p(e), z = (e) => e === null || $(e);
function o(e, n, t) {
  return n in e ? e[n] : t;
}
function w(e) {
  return y(e) ? p(e.id) && l(e.name) && l(e.email) && h(o(e, "phone", null)) && h(o(e, "avatar", null)) && E(o(e, "is_active", !0)) : !1;
}
function B(e) {
  return y(e) && l(e.message) && w(e.client);
}
function F(e) {
  return y(e) ? p(e.id) && l(e.name) && l(e.author) && $(e.price) && p(o(e, "stock", 0)) && E(o(e, "is_active", !0)) && h(o(e, "genre", null)) && k(o(e, "release_year", null)) && h(o(e, "cover_url", null)) && h(o(e, "description", null)) && h(o(e, "label", null)) && z(o(e, "rental_price", null)) && k(o(e, "rental_days", null)) && E(o(e, "rental_available", !1)) : !1;
}
function H(e) {
  return y(e) ? p(e.id) && l(e.name) && h(o(e, "description", null)) && $(e.price) && p(e.duration_minutes) && E(o(e, "is_active", !0)) : !1;
}
function M(e) {
  return y(e) ? k(o(e, "id", null)) && p(e.client_id) && p(e.service_id) && l(e.reservation_date) && l(e.starts_at) && l(e.ends_at) && l(o(e, "status", "pending")) && h(o(e, "notes", null)) : !1;
}
function J(e, n) {
  return Array.isArray(e) && e.every(n);
}
function u(e) {
  return { ok: !1, error: e };
}
function K(e) {
  if (y(e)) {
    if (l(e.detail)) return e.detail;
    if (Array.isArray(e.detail)) {
      const n = e.detail.flatMap((t) => {
        if (!y(t) || !l(t.msg)) return [];
        const i = Array.isArray(t.loc) ? t.loc.filter((r) => typeof r == "string" || typeof r == "number").slice(1).join(".") : "";
        return [i ? `${i}: ${t.msg}` : t.msg];
      });
      return n.length > 0 ? n.join(" · ") : void 0;
    }
  }
}
function Y(e, n) {
  const t = n ? ` ${n}` : "";
  switch (e) {
    case 400:
      return `La API rechazó los datos enviados.${t}`;
    case 404:
      return `El recurso solicitado ya no existe.${t}`;
    case 409:
      return `La operación entra en conflicto con los datos actuales.${t}`;
    case 422:
      return `Revisa los campos enviados.${t}`;
    default:
      return n ?? `La API respondió con el estado ${e}.`;
  }
}
class W {
  constructor(n, t) {
    L(this, "session", null);
    L(this, "expiryTimer", null);
    this.config = n, this.onSessionEnded = t;
  }
  getPublicSession() {
    return this.session ? Date.now() >= this.session.expiresAt ? (this.clearSession("expired"), null) : { username: this.session.username, expiresAt: this.session.expiresAt } : null;
  }
  logout() {
    this.clearTimer(), this.session = null;
  }
  async login(n) {
    const t = await this.request("clients", "admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(n)
    }, !1);
    if (!t.ok) return t;
    const i = t.data;
    if (!y(i) || !l(i.access_token) || i.access_token.length < 1 || o(i, "token_type", "bearer") !== "bearer" || !p(o(i, "expires_in", 0)) || i.expires_in <= 0)
      return u({
        kind: "invalid-response",
        message: "La API de acceso devolvió una respuesta inválida. Puedes intentarlo de nuevo."
      });
    const r = Date.now() + i.expires_in * 1e3;
    return this.session = { token: i.access_token, username: n.username, expiresAt: r }, this.scheduleExpiry(r), { ok: !0, data: { username: n.username, expiresAt: r } };
  }
  async listClients() {
    return this.list("clients", "clients", w, "clientes");
  }
  async getClient(n) {
    return this.item("clients", `clients/${n}`, { method: "GET" }, w, "cliente");
  }
  async createClient(n) {
    return this.item("clients", "clients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(n)
    }, w, "cliente creado");
  }
  async updateClient(n, t) {
    return this.item("clients", `clients/${n}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(t)
    }, w, "cliente actualizado");
  }
  async deleteClient(n) {
    return this.item(
      "clients",
      `clients/${n}`,
      { method: "DELETE" },
      B,
      "confirmación de baja"
    );
  }
  async listVinyls() {
    return this.list("vinyls", "vinyls", F, "discos");
  }
  async listServices() {
    return this.list("services", "services", H, "servicios");
  }
  async listReservations(n) {
    const t = new URLSearchParams();
    (n == null ? void 0 : n.clientId) !== void 0 && t.set("client_id", String(n.clientId)), n != null && n.date && t.set("date", n.date);
    const i = t.size > 0 ? `?${t.toString()}` : "";
    return this.list("reservations", `getreservations${i}`, M, "reservas");
  }
  async item(n, t, i, r, c) {
    const a = await this.request(n, t, i, !0);
    return a.ok ? r(a.data) ? { ok: !0, data: a.data } : u({
      kind: "invalid-response",
      message: `La API devolvió ${c} con un formato inesperado. Puedes volver a intentarlo.`
    }) : a;
  }
  async list(n, t, i, r) {
    const c = await this.request(n, t, { method: "GET" }, !0);
    return c.ok ? J(c.data, i) ? { ok: !0, data: c.data } : u({
      kind: "invalid-response",
      message: `La API devolvió ${r} con un formato inesperado. Puedes volver a intentarlo.`
    }) : c;
  }
  async request(n, t, i, r) {
    const c = new Headers(i.headers);
    if (r) {
      if (!this.getPublicSession() || !this.session)
        return u({ kind: "unauthorized", message: "La sesión administrativa ha caducado." });
      c.set("Authorization", `Bearer ${this.session.token}`);
    }
    let a;
    try {
      a = await fetch(new URL(t, this.config[n]), { ...i, headers: c });
    } catch {
      return u({
        kind: "network",
        message: "No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo."
      });
    }
    if (a.status === 401)
      return r && this.clearSession("unauthorized"), u({
        kind: "unauthorized",
        status: 401,
        message: r ? "La sesión ya no es válida. Inicia sesión de nuevo." : "El usuario o la contraseña no son válidos."
      });
    let b = null;
    if (a.status !== 204) {
      if (!(a.headers.get("content-type") ?? "").toLowerCase().includes("application/json"))
        return u({
          kind: "invalid-response",
          status: a.status,
          message: "La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo."
        });
      try {
        b = await a.json();
      } catch {
        return u({
          kind: "invalid-response",
          status: a.status,
          message: "La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo."
        });
      }
    }
    if (!a.ok) {
      const P = K(b);
      return u({
        kind: "http",
        status: a.status,
        message: Y(a.status, P)
      });
    }
    return { ok: !0, data: b };
  }
  scheduleExpiry(n) {
    this.clearTimer();
    const t = Math.max(0, n - Date.now());
    this.expiryTimer = setTimeout(() => this.clearSession("expired"), t);
  }
  clearSession(n) {
    const t = this.session !== null;
    this.clearTimer(), this.session = null, t && this.onSessionEnded(n);
  }
  clearTimer() {
    this.expiryTimer && clearTimeout(this.expiryTimer), this.expiryTimer = null;
  }
}
const G = {
  clients: "VINYLLAB_DESKTOP_CLIENTS_API_URL",
  vinyls: "VINYLLAB_DESKTOP_VINYLS_API_URL",
  services: "VINYLLAB_DESKTOP_SERVICES_API_URL",
  reservations: "VINYLLAB_DESKTOP_RESERVATIONS_API_URL"
};
function S(e, n) {
  var c;
  const t = G[e], i = (c = process.env[t]) == null ? void 0 : c.trim();
  if (!i)
    throw new Error(`Falta la variable de entorno ${t}.`);
  let r;
  try {
    r = new URL(i);
  } catch {
    throw new Error(`${t} debe contener una URL absoluta válida.`);
  }
  if (!["http:", "https:"].includes(r.protocol))
    throw new Error(`${t} debe usar HTTP o HTTPS.`);
  if (n && r.protocol !== "https:")
    throw new Error(`${t} debe usar HTTPS en una aplicación empaquetada.`);
  if (r.username || r.password)
    throw new Error(`${t} no puede incluir credenciales.`);
  if (r.search || r.hash)
    throw new Error(`${t} no puede incluir parámetros ni fragmentos.`);
  return r.pathname = `${r.pathname.replace(/\/$/, "")}/`, r;
}
function Q(e) {
  return {
    clients: S("clients", e),
    vinyls: S("vinyls", e),
    services: S("services", e),
    reservations: S("reservations", e)
  };
}
const O = m.dirname(q(import.meta.url));
process.env.APP_ROOT = m.join(O, "..");
const R = process.env.VITE_DEV_SERVER_URL, le = m.join(process.env.APP_ROOT, "dist-electron"), j = m.join(process.env.APP_ROOT, "dist"), x = R ? m.join(process.env.APP_ROOT, "public") : j;
process.env.VITE_PUBLIC = x;
let g = null, s = null, v = "";
function f() {
  return {
    ok: !1,
    error: {
      kind: "configuration",
      message: v || "No se pudo cargar la configuración de las APIs."
    }
  };
}
function _(e) {
  return { ok: !1, error: { kind: "invalid-request", message: e } };
}
function X() {
  try {
    const e = Q(A.isPackaged);
    s = new W(e, (n) => {
      g == null || g.webContents.send("session:ended", n);
    }), v = "";
  } catch (e) {
    s = null, v = e instanceof Error ? e.message : "La configuración de las APIs no es válida.";
  }
}
function Z(e) {
  if (typeof e != "object" || e === null) return !1;
  const n = e;
  return typeof n.username == "string" && n.username.trim().length > 0 && n.username.length <= 128 && typeof n.password == "string" && n.password.length > 0 && n.password.length <= 256;
}
function C(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
function T(e) {
  return Number.isInteger(e) && e > 0;
}
function I(e) {
  return e === null || typeof e == "string";
}
function ee(e) {
  if (!C(e)) return !1;
  const n = /* @__PURE__ */ new Set(["name", "email", "password", "phone", "avatar", "is_active"]);
  return Object.keys(e).every((t) => n.has(t)) && typeof e.name == "string" && e.name.trim().length > 0 && e.name.length <= 160 && typeof e.email == "string" && e.email.trim().length >= 3 && e.email.length <= 254 && typeof e.password == "string" && e.password.length >= 4 && e.password.length <= 256 && I(e.phone) && I(e.avatar) && typeof e.is_active == "boolean";
}
function ne(e) {
  if (!C(e)) return !1;
  const n = Object.keys(e), t = /* @__PURE__ */ new Set(["name", "email", "phone", "avatar", "is_active"]);
  return !(n.length === 0 || !n.every((i) => t.has(i)) || "name" in e && (typeof e.name != "string" || e.name.trim().length === 0 || e.name.length > 160) || "email" in e && (typeof e.email != "string" || e.email.trim().length < 3 || e.email.length > 254) || "phone" in e && !I(e.phone) || "avatar" in e && !I(e.avatar) || "is_active" in e && typeof e.is_active != "boolean");
}
function te(e) {
  return e === void 0 ? !0 : !(!C(e) || !Object.keys(e).every((t) => ["clientId", "date"].includes(t)) || "clientId" in e && !T(e.clientId) || "date" in e && (typeof e.date != "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)));
}
function se() {
  d.handle("session:get", () => (s == null ? void 0 : s.getPublicSession()) ?? null), d.handle("session:login", async (e, n) => Z(n) ? s ? s.login(n) : f() : {
    ok: !1,
    error: { kind: "invalid-request", message: "Introduce un usuario y una contraseña válidos." }
  }), d.handle("session:logout", () => {
    s == null || s.logout();
  }), d.handle("clients:list", () => s ? s.listClients() : f()), d.handle("clients:get", (e, n) => T(n) ? s ? s.getClient(n) : f() : _("El identificador del cliente no es válido.")), d.handle("clients:create", (e, n) => ee(n) ? s ? s.createClient(n) : f() : _("Los datos del cliente no son válidos.")), d.handle("clients:update", (e, n, t) => !T(n) || !ne(t) ? _("Los datos para actualizar el cliente no son válidos.") : s ? s.updateClient(n, t) : f()), d.handle("clients:remove", (e, n) => T(n) ? s ? s.deleteClient(n) : f() : _("El identificador del cliente no es válido.")), d.handle("vinyls:list", () => s ? s.listVinyls() : f()), d.handle("services:list", () => s ? s.listServices() : f()), d.handle("reservations:list", (e, n) => te(n) ? s ? s.listReservations(n) : f() : _("Los filtros de reservas no son válidos."));
}
function V() {
  g = new N({
    width: 1440,
    height: 1024,
    minWidth: 1024,
    minHeight: 720,
    useContentSize: !0,
    backgroundColor: "#f4f6f9",
    icon: m.join(x, "electron-vite.svg"),
    webPreferences: {
      preload: m.join(O, "preload.mjs"),
      contextIsolation: !0,
      nodeIntegration: !1
    }
  }), R ? g.loadURL(R) : g.loadFile(m.join(j, "index.html"));
}
A.on("window-all-closed", () => {
  s == null || s.logout(), process.platform !== "darwin" && (A.quit(), g = null);
});
A.on("activate", () => {
  N.getAllWindows().length === 0 && V();
});
A.whenReady().then(() => {
  X(), se(), V();
});
export {
  le as MAIN_DIST,
  j as RENDERER_DIST,
  R as VITE_DEV_SERVER_URL
};
