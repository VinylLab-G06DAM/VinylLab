type RequiredApiService = 'clients' | 'vinyls' | 'services' | 'reservations'

export type ApiService = RequiredApiService | 'orders'

/** `orders` is optional: without it the desktop still works and only the disc reservations screen is unavailable. */
export type ApiConfig = Record<RequiredApiService, URL> & {orders: URL | null}

export const environmentKeys: Record<ApiService, string> = {
  clients: 'VINYLLAB_DESKTOP_CLIENTS_API_URL',
  vinyls: 'VINYLLAB_DESKTOP_VINYLS_API_URL',
  services: 'VINYLLAB_DESKTOP_SERVICES_API_URL',
  reservations: 'VINYLLAB_DESKTOP_RESERVATIONS_API_URL',
  orders: 'VINYLLAB_DESKTOP_ORDERS_API_URL',
}

function parseBaseUrl(service: ApiService, isPackaged: boolean): URL {
  const key = environmentKeys[service]
  const rawValue = process.env[key]?.trim()

  if (!rawValue) {
    throw new Error(`Falta la variable de entorno ${key}.`)
  }

  let url: URL
  try {
    url = new URL(rawValue)
  } catch {
    throw new Error(`${key} debe contener una URL absoluta válida.`)
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`${key} debe usar HTTP o HTTPS.`)
  }

  if (isPackaged && url.protocol !== 'https:') {
    throw new Error(`${key} debe usar HTTPS en una aplicación empaquetada.`)
  }

  if (url.username || url.password) {
    throw new Error(`${key} no puede incluir credenciales.`)
  }

  if (url.search || url.hash) {
    throw new Error(`${key} no puede incluir parámetros ni fragmentos.`)
  }

  url.pathname = `${url.pathname.replace(/\/$/, '')}/`
  return url
}

export function loadApiConfig(isPackaged: boolean): ApiConfig {
  return {
    clients: parseBaseUrl('clients', isPackaged),
    vinyls: parseBaseUrl('vinyls', isPackaged),
    services: parseBaseUrl('services', isPackaged),
    reservations: parseBaseUrl('reservations', isPackaged),
    orders: process.env[environmentKeys.orders]?.trim() ? parseBaseUrl('orders', isPackaged) : null,
  }
}
