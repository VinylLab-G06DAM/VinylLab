import type {
  AdminCredentials,
  ApiError,
  ApiResult,
  Client,
  ClientCreateInput,
  ClientDeleteResult,
  ClientUpdateInput,
  FulfillmentTarget,
  Order,
  OrderLine,
  PaymentTarget,
  PublicSession,
  Reservation,
  ReservationDeleteResult,
  ReservationFilters,
  ReservationInput,
  Service,
  ServiceDeleteResult,
  ServiceInput,
  SessionEndReason,
  ShippingAddress,
  Vinyl,
  VinylDeleteResult,
  VinylInput,
  VinylUpdateInput,
} from '../src/contracts'
import {deliveryMethods, fulfillmentStatuses, paymentMethods, paymentStatuses, reservationStatuses} from '../src/contracts'
import {environmentKeys, type ApiConfig, type ApiService} from './config'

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

function isClientDeleteResult(value: unknown): value is ClientDeleteResult {
  return isRecord(value) && isString(value.message) && isClient(value.client)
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
    isInteger(propertyOrDefault(value, 'rental_days', 7)) &&
    isBoolean(propertyOrDefault(value, 'rental_available', true))
}

function isService(value: unknown): value is Service {
  if (!isRecord(value)) return false
  return isInteger(value.id) && isString(value.name) &&
    isString(propertyOrDefault(value, 'description', '')) &&
    isFiniteNumber(value.price) && isInteger(value.duration_minutes) &&
    isBoolean(propertyOrDefault(value, 'is_active', true))
}

// Optional OpenAPI fields may be omitted by the server; fill them with the schema defaults.
function normalizeVinyl(value: Vinyl): Vinyl {
  const record = value as unknown as JsonRecord
  return {
    id: value.id,
    name: value.name,
    author: value.author,
    price: value.price,
    stock: propertyOrDefault(record, 'stock', 0) as number,
    is_active: propertyOrDefault(record, 'is_active', true) as boolean,
    genre: propertyOrDefault(record, 'genre', null) as string | null,
    release_year: propertyOrDefault(record, 'release_year', null) as number | null,
    cover_url: propertyOrDefault(record, 'cover_url', null) as string | null,
    description: propertyOrDefault(record, 'description', null) as string | null,
    label: propertyOrDefault(record, 'label', null) as string | null,
    rental_price: propertyOrDefault(record, 'rental_price', null) as number | null,
    rental_days: propertyOrDefault(record, 'rental_days', 7) as number,
    rental_available: propertyOrDefault(record, 'rental_available', true) as boolean,
  }
}

function normalizeService(value: Service): Service {
  const record = value as unknown as JsonRecord
  return {
    id: value.id,
    name: value.name,
    description: propertyOrDefault(record, 'description', '') as string,
    price: value.price,
    duration_minutes: value.duration_minutes,
    is_active: propertyOrDefault(record, 'is_active', true) as boolean,
  }
}

function isVinylDeleteResult(value: unknown): value is VinylDeleteResult {
  return isRecord(value) && isString(value.message) && isVinyl(value.vinyl)
}

function isServiceDeleteResult(value: unknown): value is ServiceDeleteResult {
  return isRecord(value) && isString(value.message) && isService(value.service)
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/
const timePattern = /^\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/

function isReservation(value: unknown): value is Reservation {
  if (!isRecord(value)) return false
  const status = propertyOrDefault(value, 'status', 'PENDING')
  return isInteger(propertyOrDefault(value, 'id', 0)) &&
    isInteger(value.client_id) && isInteger(value.service_id) &&
    isString(value.reservation_date) && datePattern.test(value.reservation_date) &&
    isString(value.starts_at) && timePattern.test(value.starts_at) &&
    isString(value.ends_at) && timePattern.test(value.ends_at) &&
    isString(status) && (reservationStatuses as readonly string[]).includes(status) &&
    isNullableString(propertyOrDefault(value, 'notes', null))
}

function normalizeReservation(value: Reservation): Reservation {
  const record = value as unknown as JsonRecord
  return {
    id: propertyOrDefault(record, 'id', 0) as number,
    client_id: value.client_id,
    service_id: value.service_id,
    reservation_date: value.reservation_date,
    starts_at: value.starts_at,
    ends_at: value.ends_at,
    status: propertyOrDefault(record, 'status', 'PENDING') as Reservation['status'],
    notes: propertyOrDefault(record, 'notes', null) as string | null,
  }
}

function isReservationDeleteResult(value: unknown): value is ReservationDeleteResult {
  return isRecord(value) && isString(value.message)
}

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  isString(value) && (values as readonly string[]).includes(value)

const orderDateFields = [
  'payment_expires_at', 'payment_expired_at', 'paid_at', 'refund_requested_at', 'refunded_at',
  'refund_failed_at', 'cancelled_at',
] as const

function isOrderLine(value: unknown): value is OrderLine {
  return isRecord(value) && isInteger(value.id) && isInteger(value.vinyl_id) && isString(value.vinyl_name) &&
    isInteger(value.quantity) && isFiniteNumber(value.unit_price) && isFiniteNumber(value.line_total)
}

function isShippingAddress(value: unknown): value is ShippingAddress {
  return isRecord(value) && ['name', 'address', 'postal_code', 'city', 'province', 'phone'].every((key) => isString(value[key])) &&
    isString(propertyOrDefault(value, 'country', 'ES'))
}

function isOrder(value: unknown): value is Order {
  if (!isRecord(value)) return false
  // These fields are nullable but required by the OpenAPI Order schema, so they must be present.
  const nullableRequired = ['shipping_address', ...orderDateFields, 'refund_failure_reason']
  if (!nullableRequired.every((key) => key in value)) return false
  const address = value.shipping_address
  return isInteger(value.id) && isInteger(value.client_id) &&
    isOneOf(deliveryMethods, value.delivery_method) && isOneOf(paymentMethods, value.payment_method) &&
    isOneOf(fulfillmentStatuses, value.fulfillment_status) && isOneOf(paymentStatuses, value.payment_status) &&
    isFiniteNumber(value.subtotal) && isFiniteNumber(value.shipping_cost) && isFiniteNumber(value.total) &&
    (address === null || isShippingAddress(address)) &&
    orderDateFields.every((key) => isNullableString(value[key])) &&
    isNullableString(value.refund_failure_reason) &&
    isString(value.created_at) && isString(value.updated_at) &&
    isArrayOf(value.lines, isOrderLine)
}

// The renderer only receives the operational fields; idempotency keys and Stripe identifiers stay in the main process.
function normalizeOrder(value: Order): Order {
  const record = value as unknown as JsonRecord
  const address = propertyOrDefault(record, 'shipping_address', null) as ShippingAddress | null
  return {
    id: value.id,
    client_id: value.client_id,
    delivery_method: value.delivery_method,
    payment_method: value.payment_method,
    fulfillment_status: value.fulfillment_status,
    payment_status: value.payment_status,
    subtotal: value.subtotal,
    shipping_cost: value.shipping_cost,
    total: value.total,
    shipping_address: address && {
      name: address.name, address: address.address, postal_code: address.postal_code, city: address.city,
      province: address.province, phone: address.phone, country: propertyOrDefault(address as unknown as JsonRecord, 'country', 'ES') as string,
    },
    payment_expires_at: propertyOrDefault(record, 'payment_expires_at', null) as string | null,
    payment_expired_at: propertyOrDefault(record, 'payment_expired_at', null) as string | null,
    paid_at: propertyOrDefault(record, 'paid_at', null) as string | null,
    refund_requested_at: propertyOrDefault(record, 'refund_requested_at', null) as string | null,
    refunded_at: propertyOrDefault(record, 'refunded_at', null) as string | null,
    refund_failed_at: propertyOrDefault(record, 'refund_failed_at', null) as string | null,
    refund_failure_reason: propertyOrDefault(record, 'refund_failure_reason', null) as string | null,
    cancelled_at: propertyOrDefault(record, 'cancelled_at', null) as string | null,
    created_at: value.created_at,
    updated_at: value.updated_at,
    lines: value.lines.map((line) => ({
      id: line.id, vinyl_id: line.vinyl_id, vinyl_name: line.vinyl_name, quantity: line.quantity,
      unit_price: line.unit_price, line_total: line.line_total,
    })),
  }
}

function isArrayOf<T>(value: unknown, guard: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(guard)
}

function jsonBody(method: 'POST' | 'PUT', body: unknown): RequestInit {
  return {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}
}

function errorResult<T>(error: ApiError): ApiResult<T> {
  return {ok: false, error}
}

function detailFrom(value: unknown): string | undefined {
  if (!isRecord(value)) return undefined
  if (isString(value.detail)) return value.detail
  if (Array.isArray(value.detail)) {
    const messages = value.detail.flatMap((item) => {
      if (!isRecord(item) || !isString(item.msg)) return []
      const location = Array.isArray(item.loc)
        ? item.loc.filter((part) => typeof part === 'string' || typeof part === 'number').slice(1).join('.')
        : ''
      return [location ? `${location}: ${item.msg}` : item.msg]
    })
    return messages.length > 0 ? messages.join(' · ') : undefined
  }
  return undefined
}

function httpErrorMessage(status: number, detail?: string): string {
  const suffix = detail ? ` ${detail}` : ''
  switch (status) {
    case 400:
      return `La API rechazó los datos enviados.${suffix}`
    case 404:
      return `El recurso solicitado ya no existe.${suffix}`
    case 409:
      return `La operación entra en conflicto con los datos actuales.${suffix}`
    case 422:
      return `Revisa los campos enviados.${suffix}`
    default:
      return detail ?? `La API respondió con el estado ${status}.`
  }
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

  async getClient(clientId: number): Promise<ApiResult<Client>> {
    return this.item('clients', `clients/${clientId}`, {method: 'GET'}, isClient, 'cliente')
  }

  async createClient(input: ClientCreateInput): Promise<ApiResult<Client>> {
    return this.item('clients', 'clients', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(input),
    }, isClient, 'cliente creado')
  }

  async updateClient(clientId: number, input: ClientUpdateInput): Promise<ApiResult<Client>> {
    return this.item('clients', `clients/${clientId}`, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(input),
    }, isClient, 'cliente actualizado')
  }

  async deleteClient(clientId: number): Promise<ApiResult<ClientDeleteResult>> {
    return this.item(
      'clients',
      `clients/${clientId}`,
      {method: 'DELETE'},
      isClientDeleteResult,
      'confirmación de baja',
    )
  }

  async listVinyls(): Promise<ApiResult<Vinyl[]>> {
    const result = await this.list('vinyls', 'vinyls', isVinyl, 'discos')
    return result.ok ? {ok: true, data: result.data.map(normalizeVinyl)} : result
  }

  async getVinyl(vinylId: number): Promise<ApiResult<Vinyl>> {
    const result = await this.item('vinyls', `vinyls/${vinylId}`, {method: 'GET'}, isVinyl, 'disco')
    return result.ok ? {ok: true, data: normalizeVinyl(result.data)} : result
  }

  async createVinyl(input: VinylInput): Promise<ApiResult<Vinyl>> {
    const result = await this.item('vinyls', 'vinyls', jsonBody('POST', input), isVinyl, 'disco creado')
    return result.ok ? {ok: true, data: normalizeVinyl(result.data)} : result
  }

  async updateVinyl(vinylId: number, input: VinylUpdateInput): Promise<ApiResult<Vinyl>> {
    const result = await this.item('vinyls', `vinyls/${vinylId}`, jsonBody('PUT', input), isVinyl, 'disco actualizado')
    return result.ok ? {ok: true, data: normalizeVinyl(result.data)} : result
  }

  async deleteVinyl(vinylId: number): Promise<ApiResult<VinylDeleteResult>> {
    const result = await this.item('vinyls', `vinyls/${vinylId}`, {method: 'DELETE'}, isVinylDeleteResult, 'confirmación de eliminación')
    return result.ok ? {ok: true, data: {message: result.data.message, vinyl: normalizeVinyl(result.data.vinyl)}} : result
  }

  async listServices(): Promise<ApiResult<Service[]>> {
    const result = await this.list('services', 'services', isService, 'servicios')
    return result.ok ? {ok: true, data: result.data.map(normalizeService)} : result
  }

  async getService(serviceId: number): Promise<ApiResult<Service>> {
    const result = await this.item('services', `services/${serviceId}`, {method: 'GET'}, isService, 'servicio')
    return result.ok ? {ok: true, data: normalizeService(result.data)} : result
  }

  async createService(input: ServiceInput): Promise<ApiResult<Service>> {
    const result = await this.item('services', 'services', jsonBody('POST', input), isService, 'servicio creado')
    return result.ok ? {ok: true, data: normalizeService(result.data)} : result
  }

  async updateService(serviceId: number, input: ServiceInput): Promise<ApiResult<Service>> {
    const result = await this.item('services', `services/${serviceId}`, jsonBody('PUT', input), isService, 'servicio actualizado')
    return result.ok ? {ok: true, data: normalizeService(result.data)} : result
  }

  async deactivateService(serviceId: number): Promise<ApiResult<Service>> {
    const result = await this.item('services', `services/${serviceId}/deactivate`, {method: 'PATCH'}, isService, 'servicio desactivado')
    return result.ok ? {ok: true, data: normalizeService(result.data)} : result
  }

  async deleteService(serviceId: number): Promise<ApiResult<ServiceDeleteResult>> {
    const result = await this.item('services', `services/${serviceId}`, {method: 'DELETE'}, isServiceDeleteResult, 'confirmación de eliminación')
    return result.ok ? {ok: true, data: {message: result.data.message, service: normalizeService(result.data.service)}} : result
  }

  async listReservations(filters?: ReservationFilters): Promise<ApiResult<Reservation[]>> {
    const parameters = new URLSearchParams()
    if (filters?.clientId !== undefined) parameters.set('client_id', String(filters.clientId))
    if (filters?.date) parameters.set('date', filters.date)
    const query = parameters.size > 0 ? `?${parameters.toString()}` : ''
    const result = await this.list('reservations', `getreservations${query}`, isReservation, 'reservas')
    return result.ok ? {ok: true, data: result.data.map(normalizeReservation)} : result
  }

  async getReservation(reservationId: number): Promise<ApiResult<Reservation>> {
    const result = await this.item('reservations', `getreservations/${reservationId}`, {method: 'GET'}, isReservation, 'reserva')
    return result.ok ? {ok: true, data: normalizeReservation(result.data)} : result
  }

  async createReservation(input: ReservationInput): Promise<ApiResult<Reservation>> {
    const result = await this.item('reservations', 'postreservation', jsonBody('POST', input), isReservation, 'reserva creada')
    return result.ok ? {ok: true, data: normalizeReservation(result.data)} : result
  }

  async updateReservation(reservationId: number, input: ReservationInput): Promise<ApiResult<Reservation>> {
    const result = await this.item('reservations', `putreservation/${reservationId}`, jsonBody('PUT', input), isReservation, 'reserva actualizada')
    return result.ok ? {ok: true, data: normalizeReservation(result.data)} : result
  }

  async deleteReservation(reservationId: number): Promise<ApiResult<ReservationDeleteResult>> {
    return this.item('reservations', `deletereservation/${reservationId}`, {method: 'DELETE'}, isReservationDeleteResult, 'confirmación de eliminación')
  }

  async listOrders(): Promise<ApiResult<Order[]>> {
    const result = await this.list('orders', 'orders', isOrder, 'pedidos')
    return result.ok ? {ok: true, data: result.data.map(normalizeOrder)} : result
  }

  async getOrder(orderId: number): Promise<ApiResult<Order>> {
    const result = await this.item('orders', `orders/${orderId}`, {method: 'GET'}, isOrder, 'pedido')
    return result.ok ? {ok: true, data: normalizeOrder(result.data)} : result
  }

  async updateOrderFulfillment(orderId: number, status: FulfillmentTarget): Promise<ApiResult<Order>> {
    const result = await this.item('orders', `orders/${orderId}/fulfillment`, jsonBody('PUT', {status}), isOrder, 'pedido actualizado')
    return result.ok ? {ok: true, data: normalizeOrder(result.data)} : result
  }

  async updateOrderPayment(orderId: number, status: PaymentTarget): Promise<ApiResult<Order>> {
    const result = await this.item('orders', `orders/${orderId}/payment`, jsonBody('PUT', {status}), isOrder, 'pedido actualizado')
    return result.ok ? {ok: true, data: normalizeOrder(result.data)} : result
  }

  private async item<T>(
    service: ApiService,
    path: string,
    init: RequestInit,
    guard: (value: unknown) => value is T,
    label: string,
  ): Promise<ApiResult<T>> {
    const result = await this.request(service, path, init, true)
    if (!result.ok) return result
    if (!guard(result.data)) {
      return errorResult({
        kind: 'invalid-response',
        message: `La API devolvió ${label} con un formato inesperado. Puedes volver a intentarlo.`,
      })
    }
    return {ok: true, data: result.data}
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
    const baseUrl = this.config[service]
    if (!baseUrl) {
      return errorResult({
        kind: 'configuration',
        message: `La API de ${service === 'orders' ? 'pedidos' : service} no está configurada. Define ${environmentKeys[service]} y reinicia la aplicación.`,
      })
    }
    try {
      response = await fetch(new URL(path, baseUrl), {...init, headers})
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
      const detail = detailFrom(data)
      return errorResult({
        kind: 'http',
        status: response.status,
        message: httpErrorMessage(response.status, detail),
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
