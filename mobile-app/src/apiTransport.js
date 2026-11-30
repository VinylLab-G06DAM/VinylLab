function apiUrl(base, path) {
  let url;
  try {
    url = new URL(base);
  } catch {
    throw new Error("La dirección de la API no es válida.");
  }
  const development = typeof __DEV__ !== "undefined" && __DEV__;
  if (url.protocol !== "https:" && !(development && url.protocol === "http:")) {
    throw new Error("La API debe usar HTTPS fuera del entorno de desarrollo.");
  }
  return `${base.replace(/\/+$/, "")}${path}`;
}

async function fetchWithTimeout(url, { signal, ...options } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort);
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    abort();
  }, 12000);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (timedOut) throw new Error("La API tarda demasiado en responder. Comprueba la conexión e inténtalo de nuevo.");
    if (signal?.aborted || error.name === "AbortError") throw error;
    throw new Error("No se pudo conectar con la API. Comprueba la conexión y la dirección configurada.");
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}

module.exports = { apiUrl, fetchWithTimeout };
