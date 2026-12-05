const { apiUrl, fetchWithTimeout } = require("./apiTransport");

const orderUrl = process.env.EXPO_PUBLIC_ORDER_API_URL || "http://10.0.2.2:8004";

class OrderApiError extends Error {
  constructor(status, message, options = {}) {
    super(message);
    this.status = status;
    Object.assign(this, options);
  }
}

const fieldLabels = {
  idempotency_key: "confirmación", items: "artículos", quantity: "cantidad",
  delivery_method: "entrega", payment_method: "pago", shipping_address: "dirección de envío",
  name: "nombre", address: "dirección", postal_code: "código postal", city: "población",
  province: "provincia", phone: "teléfono", country: "país",
};

function messageFor(status, detail, sessionExpired) {
  if (sessionExpired) return "La sesión ha caducado. Inicia sesión para continuar con la cesta.";
  const message = typeof detail === "object" && detail ? detail.message : detail;
  if (message === "Insufficient stock") {
    return detail.available > 0
      ? `El stock ha cambiado: quedan ${detail.available} unidades. Revisa la cesta.`
      : "El disco se ha agotado. Revisa la cesta.";
  }
  if (message === "Vinyl is inactive") return "El disco ya no está disponible. Quítalo de la cesta.";
  if (message === "Idempotency key was already used with a different payload") {
    return "La cesta cambió durante la confirmación. Revisa el pedido y vuelve a intentarlo.";
  }
  if (status === 422 && Array.isArray(detail)) {
    const fields = detail.flatMap((issue) => (Array.isArray(issue?.loc) ? issue.loc : []))
      .filter((name) => typeof name === "string" && Object.hasOwn(fieldLabels, name))
      .map((name) => fieldLabels[name]);
    if (fields.length) return `Revisa estos campos: ${[...new Set(fields)].join(", ")}.`;
  }
  if (status === 400 || status === 422) return "Revisa los datos del pedido e inténtalo de nuevo.";
  if (status === 403) return "No tienes permiso para confirmar este pedido.";
  if (status === 404) return "El pedido ya no está disponible. Actualiza la pantalla.";
  if (status === 409) return "El pedido ha cambiado. Revisa la cesta e inténtalo de nuevo.";
  if (status === 503) return "El pago online no está disponible ahora. El pedido se conserva para reintentar.";
  return `No se pudo completar la operación (error ${status}). Inténtalo de nuevo.`;
}

async function request(path, { method = "GET", token, body, signal } = {}) {
  const response = await fetchWithTimeout(apiUrl(orderUrl, path), {
    method,
    signal,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    let detail;
    try {
      detail = (await response.json())?.detail;
    } catch (error) {
      if (error.name === "AbortError") throw error;
    }
    const sessionExpired = Boolean(token && response.status === 401 &&
      (detail === "Invalid or expired authentication" || response.headers?.get("WWW-Authenticate")?.startsWith("Bearer")));
    const stockConflict = response.status === 409 && detail?.message === "Insufficient stock";
    throw new OrderApiError(response.status, messageFor(response.status, detail, sessionExpired), {
      sessionExpired,
      stockConflict,
      vinylId: stockConflict && Number.isInteger(detail.vinyl_id) ? detail.vinyl_id : null,
      available: stockConflict && Number.isInteger(detail.available) ? detail.available : null,
    });
  }
  try {
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("La API de pedidos ha devuelto una respuesta que no es JSON válido.");
  }
}

function validMoney(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validOrder(order, userId) {
  return order && Number.isInteger(order.id) && order.client_id === userId &&
    ["PICKUP", "SHIPPING"].includes(order.delivery_method) &&
    ["IN_STORE", "ONLINE"].includes(order.payment_method) &&
    validMoney(order.subtotal) && validMoney(order.shipping_cost) && validMoney(order.total) &&
    Array.isArray(order.lines) && order.lines.every((line) => Number.isInteger(line.vinyl_id) &&
      Number.isInteger(line.quantity) && line.quantity > 0 && validMoney(line.unit_price) && validMoney(line.line_total));
}

async function createOrder(session, body) {
  const data = await request("/orders", { method: "POST", token: session.token, body });
  if (!validOrder(data, session.user.id)) {
    throw new Error("La API ha devuelto un pedido inesperado. Consulta tus pedidos antes de reintentar.");
  }
  return data;
}

async function createPaymentSession(session, orderId) {
  const data = await request(`/orders/${encodeURIComponent(orderId)}/payment-session`, {
    method: "POST", token: session.token,
  });
  if (!data || data.order_id !== orderId || typeof data.publishable_key !== "string" ||
      !data.publishable_key.startsWith("pk_test_") || typeof data.client_secret !== "string" ||
      !data.client_secret || typeof data.expires_at !== "string") {
    throw new Error("La API ha devuelto una sesión de pago inesperada.");
  }
  return data;
}

function createCheckoutKey() {
  return `android-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

module.exports = { OrderApiError, createOrder, createPaymentSession, createCheckoutKey };
