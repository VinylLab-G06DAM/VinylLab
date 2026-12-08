var O = Object.defineProperty;
var V = (e, s, n) => s in e ? O(e, s, { enumerable: !0, configurable: !0, writable: !0, value: n }) : e[s] = n;
var A = (e, s, n) => V(e, typeof s != "symbol" ? s + "" : s, n);
import { app as _, BrowserWindow as L, ipcMain as f } from "electron";
import { fileURLToPath as D } from "node:url";
import h from "node:path";
const g = (e) => typeof e == "object" && e !== null && !Array.isArray(e), a = (e) => typeof e == "string", v = (e) => typeof e == "boolean", I = (e) => typeof e == "number" && Number.isFinite(e), u = (e) => Number.isInteger(e), p = (e) => e === null || a(e), P = (e) => e === null || u(e), j = (e) => e === null || I(e);
function r(e, s, n) {
  return s in e ? e[s] : n;
}
function U(e) {
  return g(e) ? u(e.id) && a(e.name) && a(e.email) && p(r(e, "phone", null)) && p(r(e, "avatar", null)) && v(r(e, "is_active", !0)) : !1;
}
function $(e) {
  return g(e) ? u(e.id) && a(e.name) && a(e.author) && I(e.price) && u(r(e, "stock", 0)) && v(r(e, "is_active", !0)) && p(r(e, "genre", null)) && P(r(e, "release_year", null)) && p(r(e, "cover_url", null)) && p(r(e, "description", null)) && p(r(e, "label", null)) && j(r(e, "rental_price", null)) && P(r(e, "rental_days", null)) && v(r(e, "rental_available", !1)) : !1;
}
function C(e) {
  return g(e) ? u(e.id) && a(e.name) && p(r(e, "description", null)) && I(e.price) && u(e.duration_minutes) && v(r(e, "is_active", !0)) : !1;
}
function B(e) {
  return g(e) ? P(r(e, "id", null)) && u(e.client_id) && u(e.service_id) && a(e.reservation_date) && a(e.starts_at) && a(e.ends_at) && a(r(e, "status", "pending")) && p(r(e, "notes", null)) : !1;
}
function q(e, s) {
  return Array.isArray(e) && e.every(s);
}
function d(e) {
  return { ok: !1, error: e };
}
function H(e) {
  if (g(e) && a(e.detail))
    return e.detail;
}
class z {
  constructor(s, n) {
    A(this, "session", null);
    A(this, "expiryTimer", null);
    this.config = s, this.onSessionEnded = n;
  }
  getPublicSession() {
    return this.session ? Date.now() >= this.session.expiresAt ? (this.clearSession("expired"), null) : { username: this.session.username, expiresAt: this.session.expiresAt } : null;
  }
  logout() {
    this.clearTimer(), this.session = null;
  }
  async login(s) {
    const n = await this.request("clients", "admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(s)
    }, !1);
    if (!n.ok) return n;
    const o = n.data;
    if (!g(o) || !a(o.access_token) || o.access_token.length < 1 || r(o, "token_type", "bearer") !== "bearer" || !u(r(o, "expires_in", 0)) || o.expires_in <= 0)
      return d({
        kind: "invalid-response",
        message: "La API de acceso devolvió una respuesta inválida. Puedes intentarlo de nuevo."
      });
    const i = Date.now() + o.expires_in * 1e3;
    return this.session = { token: o.access_token, username: s.username, expiresAt: i }, this.scheduleExpiry(i), { ok: !0, data: { username: s.username, expiresAt: i } };
  }
  async listClients() {
    return this.list("clients", "clients", U, "clientes");
  }
  async listVinyls() {
    return this.list("vinyls", "vinyls", $, "discos");
  }
  async listServices() {
    return this.list("services", "services", C, "servicios");
  }
  async listReservations() {
    return this.list("reservations", "getreservations", B, "reservas");
  }
  async list(s, n, o, i) {
    const l = await this.request(s, n, { method: "GET" }, !0);
    return l.ok ? q(l.data, o) ? { ok: !0, data: l.data } : d({
      kind: "invalid-response",
      message: `La API devolvió ${i} con un formato inesperado. Puedes volver a intentarlo.`
    }) : l;
  }
  async request(s, n, o, i) {
    const l = new Headers(o.headers);
    if (i) {
      if (!this.getPublicSession() || !this.session)
        return d({ kind: "unauthorized", message: "La sesión administrativa ha caducado." });
      l.set("Authorization", `Bearer ${this.session.token}`);
    }
    let c;
    try {
      c = await fetch(new URL(n, this.config[s]), { ...o, headers: l });
    } catch {
      return d({
        kind: "network",
        message: "No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo."
      });
    }
    if (c.status === 401)
      return i && this.clearSession("unauthorized"), d({
        kind: "unauthorized",
        status: 401,
        message: i ? "La sesión ya no es válida. Inicia sesión de nuevo." : "El usuario o la contraseña no son válidos."
      });
    let T = null;
    if (c.status !== 204) {
      if (!(c.headers.get("content-type") ?? "").toLowerCase().includes("application/json"))
        return d({
          kind: "invalid-response",
          status: c.status,
          message: "La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo."
        });
      try {
        T = await c.json();
      } catch {
        return d({
          kind: "invalid-response",
          status: c.status,
          message: "La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo."
        });
      }
    }
    return c.ok ? { ok: !0, data: T } : d({
      kind: "http",
      status: c.status,
      message: H(T) ?? `La API respondió con el estado ${c.status}.`
    });
  }
  scheduleExpiry(s) {
    this.clearTimer();
    const n = Math.max(0, s - Date.now());
    this.expiryTimer = setTimeout(() => this.clearSession("expired"), n);
  }
  clearSession(s) {
    const n = this.session !== null;
    this.clearTimer(), this.session = null, n && this.onSessionEnded(s);
  }
  clearTimer() {
    this.expiryTimer && clearTimeout(this.expiryTimer), this.expiryTimer = null;
  }
}
const F = {
  clients: "VINYLLAB_DESKTOP_CLIENTS_API_URL",
  vinyls: "VINYLLAB_DESKTOP_VINYLS_API_URL",
  services: "VINYLLAB_DESKTOP_SERVICES_API_URL",
  reservations: "VINYLLAB_DESKTOP_RESERVATIONS_API_URL"
};
function w(e, s) {
  var l;
  const n = F[e], o = (l = process.env[n]) == null ? void 0 : l.trim();
  if (!o)
    throw new Error(`Falta la variable de entorno ${n}.`);
  let i;
  try {
    i = new URL(o);
  } catch {
    throw new Error(`${n} debe contener una URL absoluta válida.`);
  }
  if (!["http:", "https:"].includes(i.protocol))
    throw new Error(`${n} debe usar HTTP o HTTPS.`);
  if (s && i.protocol !== "https:")
    throw new Error(`${n} debe usar HTTPS en una aplicación empaquetada.`);
  if (i.username || i.password)
    throw new Error(`${n} no puede incluir credenciales.`);
  if (i.search || i.hash)
    throw new Error(`${n} no puede incluir parámetros ni fragmentos.`);
  return i.pathname = `${i.pathname.replace(/\/$/, "")}/`, i;
}
function K(e) {
  return {
    clients: w("clients", e),
    vinyls: w("vinyls", e),
    services: w("services", e),
    reservations: w("reservations", e)
  };
}
const R = h.dirname(D(import.meta.url));
process.env.APP_ROOT = h.join(R, "..");
const S = process.env.VITE_DEV_SERVER_URL, Z = h.join(process.env.APP_ROOT, "dist-electron"), b = h.join(process.env.APP_ROOT, "dist"), k = S ? h.join(process.env.APP_ROOT, "public") : b;
process.env.VITE_PUBLIC = k;
let m = null, t = null, E = "";
function y() {
  return {
    ok: !1,
    error: {
      kind: "configuration",
      message: E || "No se pudo cargar la configuración de las APIs."
    }
  };
}
function Y() {
  try {
    const e = K(_.isPackaged);
    t = new z(e, (s) => {
      m == null || m.webContents.send("session:ended", s);
    }), E = "";
  } catch (e) {
    t = null, E = e instanceof Error ? e.message : "La configuración de las APIs no es válida.";
  }
}
function M(e) {
  if (typeof e != "object" || e === null) return !1;
  const s = e;
  return typeof s.username == "string" && s.username.trim().length > 0 && s.username.length <= 128 && typeof s.password == "string" && s.password.length > 0 && s.password.length <= 256;
}
function W() {
  f.handle("session:get", () => (t == null ? void 0 : t.getPublicSession()) ?? null), f.handle("session:login", async (e, s) => M(s) ? t ? t.login(s) : y() : {
    ok: !1,
    error: { kind: "invalid-request", message: "Introduce un usuario y una contraseña válidos." }
  }), f.handle("session:logout", () => {
    t == null || t.logout();
  }), f.handle("clients:list", () => t ? t.listClients() : y()), f.handle("vinyls:list", () => t ? t.listVinyls() : y()), f.handle("services:list", () => t ? t.listServices() : y()), f.handle("reservations:list", () => t ? t.listReservations() : y());
}
function N() {
  m = new L({
    width: 1440,
    height: 1024,
    minWidth: 1024,
    minHeight: 720,
    useContentSize: !0,
    backgroundColor: "#f4f6f9",
    icon: h.join(k, "electron-vite.svg"),
    webPreferences: {
      preload: h.join(R, "preload.mjs"),
      contextIsolation: !0,
      nodeIntegration: !1
    }
  }), S ? m.loadURL(S) : m.loadFile(h.join(b, "index.html"));
}
_.on("window-all-closed", () => {
  t == null || t.logout(), process.platform !== "darwin" && (_.quit(), m = null);
});
_.on("activate", () => {
  L.getAllWindows().length === 0 && N();
});
_.whenReady().then(() => {
  Y(), W(), N();
});
export {
  Z as MAIN_DIST,
  b as RENDERER_DIST,
  S as VITE_DEV_SERVER_URL
};
