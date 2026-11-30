const { apiUrl, fetchWithTimeout } = require("./apiTransport");

const userUrl = process.env.EXPO_PUBLIC_USER_API_URL || "http://10.0.2.2:8002";
const reservationUrl = process.env.EXPO_PUBLIC_RESERVATION_API_URL || "http://10.0.2.2:8003";

class ApiError extends Error {
  constructor(status, message, sessionExpired) {
    super(message);
    this.status = status;
    this.sessionExpired = sessionExpired;
  }
}

const messages = new Map([
  ["Invalid email or password", "El correo o la contraseña no son correctos."],
  ["User account is inactive", "Esta cuenta está desactivada."],
  ["Invalid or expired authentication", "La sesión ha caducado. Vuelve a iniciar sesión."],
  ["Current password is incorrect", "La contraseña actual no es correcta."],
  ["New password must be different from the current password", "Elige una contraseña distinta de la actual."],
  ["Email already registered", "Ya existe una cuenta con ese correo."],
  ["Slot not available", "La franja ya está ocupada. Elige otra hora."],
  ["Service is not active", "El servicio ya no está disponible. Elige otro."],
  ["VinylLab is closed on Sundays", "VinylLab cierra los domingos. Elige otra fecha."],
  ["Reservation cannot start in the past", "Elige una fecha y una hora futuras."],
  ["Reservation must be between 10:00 and 20:00", "Elige una franja entre las 10:00 y las 20:00."],
  ["Invalid time range", "La hora de fin debe ser posterior a la de inicio."],
  ["Reservation can no longer be changed", "La reserva ya no se puede cancelar. Actualiza la lista para ver su estado."],
]);
const fieldLabels = {
  name: "nombre", email: "correo electrónico", phone: "teléfono", avatar: "URL del avatar",
  password: "contraseña", current_password: "contraseña actual", new_password: "contraseña nueva",
  service_id: "servicio", reservation_date: "fecha", starts_at: "hora de inicio", ends_at: "hora de fin",
};

function errorMessage(status, detail, sessionExpired) {
  if (sessionExpired) return messages.get("Invalid or expired authentication");
  if (messages.has(detail)) return messages.get(detail);
  if (typeof detail === "string" && /^Reservation must last \d+ minutes$/.test(detail)) {
    return "La duración del servicio ha cambiado. Actualiza los servicios y vuelve a elegir la franja.";
  }
  if (status === 422 && Array.isArray(detail)) {
    const fields = detail.flatMap((issue) => (Array.isArray(issue?.loc) ? issue.loc : [])
      .filter((name) => typeof name === "string" && Object.hasOwn(fieldLabels, name))
      .map((name) => fieldLabels[name]));
    if (fields.length) return `Revisa estos campos: ${[...new Set(fields)].join(", ")}.`;
  }
  if (status === 400 || status === 422) return "Revisa los datos e inténtalo de nuevo.";
  if (status === 403) return "No tienes permiso para realizar esta operación.";
  if (status === 404) return "No se encontró el recurso solicitado. Actualiza la pantalla.";
  if (status === 409) return "Los datos han cambiado. Actualiza la pantalla e inténtalo de nuevo.";
  return `No se pudo completar la operación (error ${status}). Inténtalo de nuevo.`;
}

async function request(base, path, { method = "GET", token, body, signal } = {}) {
  const response = await fetchWithTimeout(apiUrl(base, path), {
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
      const data = await response.json();
      detail = data?.detail;
    } catch (error) {
      if (error.name === "AbortError") throw error;
    }
    const sessionExpired = Boolean(token && response.status === 401 &&
      (detail === "Invalid or expired authentication" || response.headers?.get("WWW-Authenticate")?.startsWith("Bearer")));
    throw new ApiError(response.status, errorMessage(response.status, detail, sessionExpired), sessionExpired);
  }
  try {
    return await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("La API ha devuelto una respuesta que no es JSON válido.");
  }
}

function validUser(user) {
  return user && Number.isInteger(user.id) && typeof user.name === "string" && typeof user.email === "string";
}

function validDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

function validTime(time) {
  return typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?$/.test(time);
}

function validReservation(reservation, userId) {
  return reservation && Number.isInteger(reservation.id) && reservation.client_id === userId &&
    Number.isInteger(reservation.service_id) && validDate(reservation.reservation_date) &&
    validTime(reservation.starts_at) && validTime(reservation.ends_at) &&
    ["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"].includes(reservation.status);
}

async function login(email, password) {
  const data = await request(userUrl, "/users/login", { method: "POST", body: { email, password } });
  if (!data || typeof data.access_token !== "string" || !data.access_token ||
      data.token_type !== "bearer" || !validUser(data.user)) {
    throw new Error("La API ha devuelto una sesión inesperada.");
  }
  return { token: data.access_token, user: data.user };
}

async function register(body) {
  const data = await request(userUrl, "/users/register", { method: "POST", body });
  if (!validUser(data)) throw new Error("La API ha devuelto un usuario inesperado.");
  return data;
}

async function getProfile(session, signal) {
  const data = await request(userUrl, `/users/${session.user.id}`, { token: session.token, signal });
  if (!validUser(data) || data.id !== session.user.id) throw new Error("La API ha devuelto un perfil inesperado.");
  return data;
}

async function updateProfile(session, body) {
  const data = await request(userUrl, `/users/${session.user.id}`, { method: "PUT", token: session.token, body });
  if (!validUser(data) || data.id !== session.user.id) throw new Error("La API ha devuelto un perfil inesperado.");
  return data;
}

function changePassword(session, body) {
  return request(userUrl, `/users/${session.user.id}/password`, { method: "PUT", token: session.token, body });
}

async function listReservations(session, signal) {
  const data = await request(reservationUrl, `/getreservations?client_id=${session.user.id}`, { token: session.token, signal });
  if (!Array.isArray(data) || data.some((r) => !validReservation(r, session.user.id))) {
    throw new Error("La API ha devuelto reservas inesperadas.");
  }
  return data;
}

async function createReservation(session, body) {
  const data = await request(reservationUrl, "/postreservation", {
    method: "POST", token: session.token, body: { ...body, client_id: session.user.id },
  });
  if (!validReservation(data, session.user.id) || data.status !== "PENDING") {
    throw new Error("La API ha devuelto una reserva inesperada. Comprueba tus reservas antes de reintentar.");
  }
  return data;
}

async function cancelReservation(session, reservation) {
  const data = await request(reservationUrl, `/putreservation/${reservation.id}`, {
    method: "PUT", token: session.token, body: { ...reservation, status: "CANCELLED" },
  });
  if (!validReservation(data, session.user.id) || data.id !== reservation.id || data.status !== "CANCELLED") {
    throw new Error("La API ha devuelto una reserva inesperada. Comprueba tus reservas antes de reintentar.");
  }
  return data;
}

module.exports = {
  ApiError, login, register, getProfile, updateProfile, changePassword,
  listReservations, createReservation, cancelReservation,
};
