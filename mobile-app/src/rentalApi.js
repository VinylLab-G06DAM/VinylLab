const { apiUrl, fetchWithTimeout } = require("./apiTransport");

const orderUrl = process.env.EXPO_PUBLIC_ORDER_API_URL || "http://10.0.2.2:8004";

class RentalApiError extends Error {
  constructor(status, message, options = {}) {
    super(message);
    this.status = status;
    Object.assign(this, options);
  }
}

function messageFor(status, detail, sessionExpired) {
  if (sessionExpired) return "La sesión ha caducado. Inicia sesión de nuevo.";
  const message = typeof detail === "object" && detail ? detail.message : detail;
  if (message === "Insufficient stock") return "El ejemplar ya no está disponible para alquilar.";
  if (message === "Vinyl is not available for rental") return "Este disco ya no admite alquiler.";
  if (message === "Vinyl already reserved by this client") return "Ya tienes reservado este disco.";
  if (message === "Rental cannot be cancelled") return "Este alquiler ya no se puede cancelar.";
  if (message === "Rental not found") return "No se encontró el alquiler o no pertenece a tu cuenta.";
  if (status === 404) return "El disco o el alquiler ya no está disponible.";
  if (status === 409) return "El alquiler ha cambiado. Actualiza su estado e inténtalo de nuevo.";
  if (status === 422) return "Revisa los datos del alquiler e inténtalo de nuevo.";
  return `No se pudo completar el alquiler (error ${status}). Inténtalo de nuevo.`;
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
    throw new RentalApiError(response.status, messageFor(response.status, detail, sessionExpired), { sessionExpired });
  }
  try {
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("La API de alquileres ha devuelto una respuesta que no es JSON válido.");
  }
}

function validRental(rental, userId) {
  return rental && Number.isInteger(rental.id) && rental.client_id === userId &&
    Number.isInteger(rental.vinyl_id) && typeof rental.vinyl_name === "string" && rental.vinyl_name &&
    typeof rental.price === "number" && Number.isFinite(rental.price) && rental.price >= 0 &&
    Number.isInteger(rental.rental_days) && rental.rental_days > 0 &&
    ["RESERVED", "CANCELLED", "EXPIRED"].includes(rental.status) &&
    typeof rental.hold_expires_at === "string" && Number.isFinite(Date.parse(rental.hold_expires_at)) &&
    typeof rental.created_at === "string" && Number.isFinite(Date.parse(rental.created_at));
}

async function createRental(session, vinylId, idempotencyKey) {
  const data = await request("/rentals", {
    method: "POST", token: session.token, body: { vinyl_id: vinylId, idempotency_key: idempotencyKey },
  });
  if (!validRental(data, session.user.id) || data.vinyl_id !== vinylId || data.status !== "RESERVED") {
    throw new Error("La API no ha confirmado la reserva del alquiler. Consulta Mis alquileres antes de reintentar.");
  }
  return data;
}

async function listRentals(session, signal) {
  const data = await request("/rentals", { token: session.token, signal });
  if (!Array.isArray(data) || data.some((rental) => !validRental(rental, session.user.id))) {
    throw new Error("La API ha devuelto alquileres inesperados.");
  }
  return data;
}

async function cancelRental(session, rentalId) {
  const data = await request(`/rentals/${encodeURIComponent(rentalId)}/cancel`, { method: "POST", token: session.token });
  if (!validRental(data, session.user.id) || data.id !== rentalId || !["CANCELLED", "EXPIRED"].includes(data.status)) {
    throw new Error("La API no ha confirmado la cancelación del alquiler. Actualiza antes de reintentar.");
  }
  return data;
}

function createRentalKey() {
  return `rental-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

module.exports = { RentalApiError, createRental, listRentals, cancelRental, createRentalKey };
