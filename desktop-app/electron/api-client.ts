import type {
  AdminCredentials,
  ApiError,
  ApiResult,
  Client,
  PublicSession,
  Reservation,
  Service,
  SessionEndReason,
  Vinyl,
} from '../src/contracts'
import type {ApiConfig, ApiService} from './config'

type PrivateSession = PublicSession & {token: string}
type JsonRecord = Record<string, unknown>

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === 'string'
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean'
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)
const isInteger = (value: unknown): value is number => Number.isInteger(value)
const isNullableString = (value: unknown): value is string | null => value === null || isString(value)
const isNullableInteger = (value: unknown): value is number | null => value === null || isInteger(value)
const isNullableNumber = (value: unknown): value is number | null => value === null || isFiniteNumber(value)

function propertyOrDefault(record: JsonRecord, key: string, fallback: unknown): unknown {
  return key in record ? record[key] : fallback
}

function isClient(value: unknown): value is Client {
  if (!isRecord(value)) return false
  return isInteger(value.id) && isString(value.name) && isString(value.email) &&
    isNullableString(propertyOrDefault(value, 'phone', null)) &&
    isNullableString(propertyOrDefault(value, 'avatar', null)) &&
    isBoolean(propertyOrDefault(value, 'is_active', true))
}

function isVinyl(value: unknown): value is Vinyl {
  if (!isRecord(value)) return false
  return isInteger(value.id) && isString(value.name) && isString(value.author) &&
    isFiniteNumber(value.price) && isInteger(propertyOrDefault(value, 'stock', 0)) &&
    isBoolean(propertyOrDefault(value, 'is_active', true)) &&
    isNullableString(propertyOrDefault(value, 'genre', null)) &&
    isNullableInteger(propertyOrDefault(value, 'release_year', null)) &&
    isNullableString(propertyOrDefault(value, 'cover_url', null)) &&
    isNullableString(propertyOrDefault(value, 'description', null)) &&
    isNullableString(propertyOrDefault(value, 'label', null)) &&
    isNullableNumber(propertyOrDefault(value, 'rental_price', null)) &&
    isNullableInteger(propertyOrDefault(value, 'rental_days', null)) &&
    isBoolean(propertyOrDefault(value, 'rental_available', false))
}

function isService(value: unknown): value is Service {
  if (!isRecord(value)) return false
  return isInteger(value.id) && isString(value.name) &&
    isNullableString(propertyOrDefault(value, 'description', null)) &&
    isFiniteNumber(value.price) && isInteger(value.duration_minutes) &&
    isBoolean(propertyOrDefault(value, 'is_active', true))
}

function isReservation(value: unknown): value is Reservation {
  if (!isRecord(value)) return false
  return isNullableInteger(propertyOrDefault(value, 'id', null)) &&
    isInteger(value.client_id) && isInteger(value.service_id) &&
    isString(value.reservation_date) && isString(value.starts_at) &&
    isString(value.ends_at) && isString(propertyOrDefault(value, 'status', 'pending')) &&
    isNullableString(propertyOrDefault(value, 'notes', null))
}

function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(guard)
}

function errorResult<T>(error: ApiError): ApiResult<T> {
  return {ok: false, error}
}

function detailFrom(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined
  if (isString(value.detail)) return value.detail
  return undefined
}

export class DesktopApiClient {
  private session: PrivateSession | null = null
  private expiryTimer: ReturnType<typeof setTimeout> | null = null

  constructor(
    private readonly config: ApiConfig,
    private readonly onSessionEnded: (reason: SessionEndReason) => void,
  ) {}

  getPublicSession(): PublicSession | null {
    if (!this.session) return null
    if (Date.now() >= this.session.expiresAt) {
      this.clearSession('expired')
      return null
    }
    return {username: this.session.username, expiresAt: this.session.expiresAt}
  }

  logout(): void {
    this.clearTimer()
    this.session = null
  }

  async login(credentials: AdminCredentials): Promise<ApiResult<PublicSession>> {
    const result = await this.request('clients', 'admin/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(credentials),
    }, false)

    if (!result.ok) return result
    const value = result.data
    if (!isRecord(value) || !isString(value.access_token) || value.access_token.length < 1 ||
      propertyOrDefault(value, 'token_type', 'bearer') !== 'bearer' ||
      !isInteger(propertyOrDefault(value, 'expires_in', 0)) ||
      (value.expires_in as number) <= 0) {
      return errorResult({
        kind: 'invalid-response',
        message: 'La API de acceso devolvió una respuesta inválida. Puedes intentarlo de nuevo.',
      })
    }

    const expiresAt = Date.now() + (value.expires_in as number) * 1000
    this.session = {token: value.access_token, username: credentials.username, expiresAt}
    this.scheduleExpiry(expiresAt)
    return {ok: true, data: {username: credentials.username, expiresAt}}
  }

  async listClients(): Promise<ApiResult<Client[]>> {
    return this.list('clients', 'clients', isClient, 'clientes')
  }

  async listVinyls(): Promise<ApiResult<Vinyl[]>> {
    return this.list('vinyls', 'vinyls', isVinyl, 'discos')
  }

  async listServices(): Promise<ApiResult<Service[]>> {
    return this.list('services', 'services', isService, 'servicios')
  }

  async listReservations(): Promise<ApiResult<Reservation[]>> {
    return this.list('reservations', 'getreservations', isReservation, 'reservas')
  }

  private async list<T>(
    service: ApiService,
    path: string,
    guard: (value: unknown) => value is T,
    label: string,
  ): Promise<ApiResult<T[]>> {
    const result = await this.request(service, path, {method: 'GET'}, true)
    if (!result.ok) return result
    if (!isArrayOf(result.data, guard)) {
      return errorResult({
        kind: 'invalid-response',
        message: `La API devolvió ${label} con un formato inesperado. Puedes volver a intentarlo.`,
      })
    }
    return {ok: true, data: result.data}
  }

  private async request(
    service: ApiService,
    path: string,
    init: RequestInit,
    authenticated: boolean,
  ): Promise<ApiResult<unknown>> {
    const headers = new Headers(init.headers)
    if (authenticated) {
      const session = this.getPublicSession()
      if (!session || !this.session) {
        return errorResult({kind: 'unauthorized', message: 'La sesión administrativa ha caducado.'})
      }
      headers.set('Authorization', `Bearer ${this.session.token}`)
    }

    let response: Response
    try {
      response = await fetch(new URL(path, this.config[service]), {...init, headers})
    } catch {
      return errorResult({
        kind: 'network',
        message: 'No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo.',
      })
    }

    if (response.status === 401) {
      if (authenticated) this.clearSession('unauthorized')
      return errorResult({
        kind: 'unauthorized',
        status: 401,
        message: authenticated
          ? 'La sesión ya no es válida. Inicia sesión de nuevo.'
          : 'El usuario o la contraseña no son válidos.',
      })
    }

    let data: unknown = null
    if (response.status !== 204) {
      const contentType = response.headers.get('content-type') ?? ''
      if (!contentType.toLowerCase().includes('application/json')) {
        return errorResult({
          kind: 'invalid-response',
          status: response.status,
          message: 'La API devolvió una respuesta que no es JSON. Puedes volver a intentarlo.',
        })
      }
      try {
        data = await response.json() as unknown
      } catch {
        return errorResult({
          kind: 'invalid-response',
          status: response.status,
          message: 'La respuesta de la API no contiene JSON válido. Puedes volver a intentarlo.',
        })
      }
    }

    if (!response.ok) {
      return errorResult({
        kind: 'http',
        status: response.status,
        message: detailFrom(data) ?? `La API respondió con el estado ${response.status}.`,
      })
    }

    return {ok: true, data}
  }

  private scheduleExpiry(expiresAt: number): void {
    this.clearTimer()
    const delay = Math.max(0, expiresAt - Date.now())
    this.expiryTimer = setTimeout(() => this.clearSession('expired'), delay)
  }

  private clearSession(reason: SessionEndReason): void {
    const hadSession = this.session !== null
    this.clearTimer()
    this.session = null
    if (hadSession) this.onSessionEnded(reason)
  }

  private clearTimer(): void {
    if (this.expiryTimer) clearTimeout(this.expiryTimer)
    this.expiryTimer = null
  }
}
