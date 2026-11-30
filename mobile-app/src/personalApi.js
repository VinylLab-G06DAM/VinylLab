const userUrl = process.env.EXPO_PUBLIC_USER_API_URL || "http://10.0.2.2:8002";
const reservationUrl = process.env.EXPO_PUBLIC_RESERVATION_API_URL || "http://10.0.2.2:8003";

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(base, path, { method = "GET", token, body, signal } = {}) {
  let url;
  try {
    url = new URL(base);
  } catch {
    throw new Error("La dirección de la API no es válida.");
  }
  if (url.protocol !== "https:" && !(typeof __DEV__ !== "undefined" && __DEV__ && url.protocol === "http:")) {
    throw new Error("La API de datos personales debe usar HTTPS fuera del entorno de desarrollo.");
  }
  let response;
  try {
    response = await fetch(`${base.replace(/\/+$/, "")}${path}`, {
      method,
      signal,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    detail = " No se pudo leer el detalle del error.";
    throw new Error("No se pudo conectar con la API. Comprueba la red y la dirección configurada.");
  }
  if (!response.ok) {
    let detail = "";
    try {
      const data = await response.json();
      if (typeof data.detail === "string") detail = ` ${data.detail}`;
    } catch (error) {
      if (error.name === "AbortError") throw error;
    }
    throw new ApiError(response.status, `Error ${response.status}.${detail}`);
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

function validReservation(reservation, userId) {
  return reservation && Number.isInteger(reservation.id) && reservation.client_id === userId &&
    Number.isInteger(reservation.service_id) && typeof reservation.reservation_date === "string" &&
    typeof reservation.starts_at === "string" && typeof reservation.ends_at === "string" &&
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
