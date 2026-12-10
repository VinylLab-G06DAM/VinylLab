const { apiUrl, fetchWithTimeout } = require("./apiTransport");

const vinylUrl = process.env.EXPO_PUBLIC_VINYL_API_URL || "http://10.0.2.2:8000";
const serviceUrl = process.env.EXPO_PUBLIC_SERVICE_API_URL || "http://10.0.2.2:8001";

const catalogs = {
  vinyls: { baseUrl: vinylUrl, path: "/vinyls" },
  services: { baseUrl: serviceUrl, path: "/services" },
};

function validItem(item, kind) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  if (!Number.isInteger(item.id) || typeof item.name !== "string" ||
      typeof item.price !== "number" || !Number.isFinite(item.price)) return false;
  return kind === "vinyls"
    ? typeof item.author === "string" && Number.isInteger(item.stock) &&
      (item.rental_price == null || (typeof item.rental_price === "number" && Number.isFinite(item.rental_price) && item.rental_price >= 0)) &&
      (item.rental_days == null || (Number.isInteger(item.rental_days) && item.rental_days > 0)) &&
      (item.rental_available == null || typeof item.rental_available === "boolean")
    : Number.isInteger(item.duration_minutes);
}

async function fetchCatalog(kind, id, signal) {
  const catalog = catalogs[kind];
  if (!catalog) {
    throw new Error("Catálogo desconocido.");
  }
  const suffix = id == null ? "" : `/${encodeURIComponent(id)}`;
  const response = await fetchWithTimeout(apiUrl(catalog.baseUrl, `${catalog.path}${suffix}`), { signal });
  if (!response.ok) {
    throw new Error(`La API ha respondido con el error ${response.status}.`);
  }
  let data;
  try {
    data = await response.json();
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("La API ha devuelto una respuesta que no es JSON válido.");
  }
  if (id == null ? !Array.isArray(data) || !data.every((item) => validItem(item, kind)) : !validItem(data, kind)) {
    throw new Error("La API ha devuelto una respuesta inesperada.");
  }
  return data;
}

module.exports = { fetchCatalog };
