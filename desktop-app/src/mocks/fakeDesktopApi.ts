import type {
  AdminCredentials,
  ApiError,
  ApiResult,
  Client,
  ClientCreateInput,
  ClientUpdateInput,
  DesktopApi,
  FulfillmentTarget,
  Order,
  PaymentTarget,
  PublicSession,
  Reservation,
  ReservationFilters,
  ReservationInput,
  Service,
  ServiceInput,
  SessionEndReason,
  Vinyl,
  VinylInput,
} from '../contracts'

/*
 * In-memory implementation of window.desktopApi with fictitious data.
 * It mirrors the server rules documented in SDD 002–004 and docs/orders-api.md closely enough for
 * integration tests and for `npm run dev:mock` (browser preview without Electron or APIs).
 * It is never bundled in the Electron build: main.tsx only imports it in the `mock` Vite mode.
 */

export const FAKE_ADMIN = {username: 'recepcion', password: 'demo-recepcion-2026'} as const

export type FakeOperation =
  | 'session.login'
  | `${'clients' | 'vinyls' | 'services' | 'reservations' | 'orders'}.${string}`

export type FakeScenario = {
  /** Start without any record (Empty states). */
  empty?: boolean
  /** Start with an authenticated session. */
  authenticated?: boolean
  /** Artificial latency in milliseconds (Loading states). */
  latencyMs?: number
  /** Next responses for an operation, e.g. `{'clients.list': [{kind: 'http', status: 500, ...}]}`. */
  failures?: Partial<Record<FakeOperation, ApiError[]>>
  /** Leaves the orders API unconfigured, like a missing VINYLLAB_DESKTOP_ORDERS_API_URL. */
  ordersUnconfigured?: boolean
  now?: () => Date
}

export type FakeDesktopApi = DesktopApi & {
  /** Simulates the main process ending the session (expiry or 401). */
  endSession: (reason: SessionEndReason) => void
  /** Queues a failure for the next call of an operation. */
  failNext: (operation: FakeOperation, error: ApiError) => void
  state: FakeState
}

type FakeState = {
  clients: Client[]
  vinyls: Vinyl[]
  services: Service[]
  reservations: Reservation[]
  orders: Order[]
  session: PublicSession | null
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function nextOpenDay(from: Date): string {
  const date = new Date(from)
  if (date.getDay() === 0) date.setDate(date.getDate() + 1)
  return isoDate(date)
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function http(status: number, detail: string): ApiError {
  const prefix: Record<number, string> = {
    400: 'La API rechazó los datos enviados.',
    404: 'El recurso solicitado ya no existe.',
    409: 'La operación entra en conflicto con los datos actuales.',
    422: 'Revisa los campos enviados.',
  }
  return {kind: 'http', status, message: prefix[status] ? `${prefix[status]} ${detail}` : detail}
}

export function seedData(now: Date): Omit<FakeState, 'session'> {
  const day = nextOpenDay(now)
  const created = new Date(now.getTime() - 26 * 3600_000).toISOString()
  const recent = new Date(now.getTime() - 3600_000).toISOString()
  const orderBase = {
    shipping_address: null, payment_expires_at: null, payment_expired_at: null, paid_at: null, refund_requested_at: null,
    refunded_at: null, refund_failed_at: null, refund_failure_reason: null, cancelled_at: null,
  }
  return {
    clients: [
      {id: 1, name: 'Ana Ruiz', email: 'ana.ruiz@ejemplo.test', phone: '+34 600 000 001', avatar: null, is_active: true},
      {id: 2, name: 'Luis Gil', email: 'luis.gil@ejemplo.test', phone: null, avatar: null, is_active: true},
      {id: 3, name: 'Marta Sanz', email: 'marta.sanz@ejemplo.test', phone: '+34 600 000 003', avatar: null, is_active: false},
    ],
    vinyls: [
      {id: 1, name: 'Kind of Blue', author: 'Miles Davis', price: 25, stock: 0, is_active: true, genre: 'Jazz', release_year: 1959, cover_url: null, description: 'Edición de 180 g.', label: 'Columbia', rental_price: 3, rental_days: 7, rental_available: true},
      {id: 2, name: 'Abbey Road', author: 'The Beatles', price: 30, stock: 4, is_active: true, genre: 'Rock', release_year: 1969, cover_url: null, description: null, label: 'Apple', rental_price: null, rental_days: 7, rental_available: false},
      {id: 3, name: 'Blue Train', author: 'John Coltrane', price: 22, stock: 2, is_active: false, genre: 'Jazz', release_year: 1957, cover_url: null, description: null, label: 'Blue Note', rental_price: 2.5, rental_days: 7, rental_available: true},
    ],
    services: [
      {id: 1, name: 'Limpieza de vinilos', description: 'Lavado ultrasónico y secado.', price: 12, duration_minutes: 45, is_active: true},
      {id: 2, name: 'Sesión de escucha', description: 'Cabina privada con asesoramiento.', price: 0, duration_minutes: 60, is_active: true},
      {id: 3, name: 'Digitalización', description: '', price: 15, duration_minutes: 30, is_active: false},
    ],
    reservations: [
      {id: 1, client_id: 1, service_id: 1, reservation_date: day, starts_at: '10:00:00', ends_at: '10:45:00', status: 'PENDING', notes: 'Trae cinco discos.'},
      {id: 2, client_id: 2, service_id: 2, reservation_date: day, starts_at: '12:00:00', ends_at: '13:00:00', status: 'CONFIRMED', notes: null},
      {id: 3, client_id: 1, service_id: 2, reservation_date: day, starts_at: '16:00:00', ends_at: '17:00:00', status: 'CANCELLED', notes: null},
    ],
    orders: [
      {...orderBase, id: 11, client_id: 1, delivery_method: 'PICKUP', payment_method: 'IN_STORE', fulfillment_status: 'READY', payment_status: 'PENDING', subtotal: 55, shipping_cost: 0, total: 55, created_at: created, updated_at: recent,
        lines: [{id: 1, vinyl_id: 1, vinyl_name: 'Kind of Blue', quantity: 1, unit_price: 25, line_total: 25}, {id: 2, vinyl_id: 2, vinyl_name: 'Abbey Road', quantity: 1, unit_price: 30, line_total: 30}]},
      {...orderBase, id: 12, client_id: 2, delivery_method: 'SHIPPING', payment_method: 'ONLINE', fulfillment_status: 'PENDING', payment_status: 'PAID', paid_at: recent, subtotal: 30, shipping_cost: 5, total: 35, created_at: recent, updated_at: recent,
        shipping_address: {name: 'Luis Gil', address: 'Calle Ficticia 1', postal_code: '28001', city: 'Madrid', province: 'Madrid', phone: '600000002', country: 'ES'},
        lines: [{id: 3, vinyl_id: 2, vinyl_name: 'Abbey Road', quantity: 1, unit_price: 30, line_total: 30}]},
    ],
  }
}

export function createFakeDesktopApi(scenario: FakeScenario = {}): FakeDesktopApi {
  const now = scenario.now ?? (() => new Date())
  const seeded = scenario.empty ? {clients: [], vinyls: [], services: [], reservations: [], orders: []} : seedData(now())
  const state: FakeState = {
    ...seeded,
    session: scenario.authenticated ? {username: FAKE_ADMIN.username, expiresAt: now().getTime() + 3600_000} : null,
  }
  const failures = new Map<FakeOperation, ApiError[]>(
    Object.entries(scenario.failures ?? {}) as Array<[FakeOperation, ApiError[]]>,
  )
  const listeners = new Set<(reason: SessionEndReason) => void>()

  async function respond<T>(operation: FakeOperation, run: () => ApiResult<T>, authenticated = true): Promise<ApiResult<T>> {
    if (scenario.latencyMs) await new Promise((resolve) => setTimeout(resolve, scenario.latencyMs))
    const queued = failures.get(operation)
    if (queued?.length) {
      const error = queued.shift() as ApiError
      if (error.kind === 'unauthorized' && state.session) endSession('unauthorized')
      return {ok: false, error}
    }
    if (authenticated && !state.session) {
      return {ok: false, error: {kind: 'unauthorized', status: 401, message: 'La sesión administrativa ha caducado.'}}
    }
    if (operation.startsWith('orders.') && scenario.ordersUnconfigured) {
      return {ok: false, error: {kind: 'configuration', message: 'La API de pedidos no está configurada. Define VINYLLAB_DESKTOP_ORDERS_API_URL y reinicia la aplicación.'}}
    }
    const result = run()
    return result.ok ? {ok: true, data: clone(result.data)} : result
  }

  function endSession(reason: SessionEndReason) {
    state.session = null
    listeners.forEach((listener) => listener(reason))
  }

  const ok = <T>(data: T): ApiResult<T> => ({ok: true, data})
  const fail = <T>(error: ApiError): ApiResult<T> => ({ok: false, error})
  const nextId = (items: Array<{id: number}>) => items.reduce((max, item) => Math.max(max, item.id), 0) + 1

  function find<T extends {id: number}>(items: T[], id: number, detail: string): ApiResult<T> {
    const item = items.find((candidate) => candidate.id === id)
    return item ? ok(item) : fail(http(404, detail))
  }

  function checkReservation(input: ReservationInput, id: number, previous?: Reservation): ApiError | null {
    if (!state.clients.some((client) => client.id === input.client_id) && previous?.client_id !== input.client_id) return http(404, 'User not found')
    const service = state.services.find((item) => item.id === input.service_id)
    if (!service) return http(404, 'Service not found')
    if (!service.is_active && previous?.service_id !== input.service_id) return http(400, 'Service is not active')
    const start = toMinutes(input.starts_at)
    const end = toMinutes(input.ends_at)
    if (start >= end) return http(400, 'Invalid time range')
    const rescheduled = !previous || previous.reservation_date !== input.reservation_date ||
      previous.starts_at.slice(0, 5) !== input.starts_at.slice(0, 5) || previous.ends_at.slice(0, 5) !== input.ends_at.slice(0, 5) ||
      previous.service_id !== input.service_id
    if (rescheduled) {
      const [year, month, day] = input.reservation_date.split('-').map(Number)
      const date = new Date(year, month - 1, day, Math.floor(start / 60), start % 60)
      if (date.getDay() === 0) return http(400, 'VinylLab is closed on Sundays')
      if (start < 600 || end > 1200) return http(400, 'Reservation must be between 10:00 and 20:00')
      if (date < now()) return http(400, 'Reservation cannot start in the past')
      if (end - start !== service.duration_minutes) return http(400, `Reservation must last ${service.duration_minutes} minutes`)
    }
    const active = ['PENDING', 'CONFIRMED']
    if (active.includes(input.status) && state.reservations.some((other) => other.id !== id && active.includes(other.status) &&
      other.reservation_date === input.reservation_date && start < toMinutes(other.ends_at) && toMinutes(other.starts_at) < end)) {
      return http(409, 'Slot not available')
    }
    return null
  }

  const api: FakeDesktopApi = {
    state,
    endSession,
    failNext: (operation, error) => failures.set(operation, [...(failures.get(operation) ?? []), error]),
    session: {
      get: async () => clone(state.session),
      login: (credentials: AdminCredentials) => respond('session.login', () => {
        if (credentials.username !== FAKE_ADMIN.username || credentials.password !== FAKE_ADMIN.password) {
          return fail({kind: 'unauthorized', status: 401, message: 'El usuario o la contraseña no son válidos.'})
        }
        state.session = {username: credentials.username, expiresAt: now().getTime() + 3600_000}
        return ok(state.session)
      }, false),
      logout: async () => {
        state.session = null
      },
      onEnded: (listener) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    },
    clients: {
      list: () => respond('clients.list', () => ok(state.clients)),
      get: (id) => respond('clients.get', () => find(state.clients, id, 'Client not found')),
      create: (input: ClientCreateInput) => respond('clients.create', () => {
        if (state.clients.some((client) => client.email === input.email)) return fail(http(409, 'Email already registered'))
        const client: Client = {id: nextId(state.clients), name: input.name, email: input.email, phone: input.phone, avatar: input.avatar, is_active: input.is_active}
        state.clients.push(client)
        return ok(client)
      }),
      update: (id, input: ClientUpdateInput) => respond('clients.update', () => {
        const found = find(state.clients, id, 'Client not found')
        if (!found.ok) return found
        if (input.email && state.clients.some((client) => client.id !== id && client.email === input.email)) return fail(http(409, 'Email already registered'))
        Object.assign(found.data, input)
        return ok(found.data)
      }),
      remove: (id) => respond('clients.remove', () => {
        const found = find(state.clients, id, 'Client not found')
        if (!found.ok) return found
        state.clients = state.clients.filter((client) => client.id !== id)
        return ok({message: 'Client deleted', client: found.data})
      }),
    },
    vinyls: {
      list: () => respond('vinyls.list', () => ok(state.vinyls)),
      get: (id) => respond('vinyls.get', () => find(state.vinyls, id, 'Vinyl not found')),
      create: (input: VinylInput) => respond('vinyls.create', () => {
        const vinyl: Vinyl = {...input, id: nextId(state.vinyls)}
        state.vinyls.push(vinyl)
        return ok(vinyl)
      }),
      update: (id, input: VinylInput) => respond('vinyls.update', () => {
        const found = find(state.vinyls, id, 'Vinyl not found')
        if (!found.ok) return found
        Object.assign(found.data, input)
        return ok(found.data)
      }),
      remove: (id) => respond('vinyls.remove', () => {
        const found = find(state.vinyls, id, 'Vinyl not found')
        if (!found.ok) return found
        if (state.orders.some((order) => order.lines.some((line) => line.vinyl_id === id))) {
          return fail(http(409, 'Vinyl is referenced by orders or rentals'))
        }
        state.vinyls = state.vinyls.filter((vinyl) => vinyl.id !== id)
        return ok({message: 'Vinyl deleted', vinyl: found.data})
      }),
    },
    services: {
      list: () => respond('services.list', () => ok(state.services)),
      get: (id) => respond('services.get', () => find(state.services, id, 'Service not found')),
      create: (input: ServiceInput) => respond('services.create', () => {
        const service: Service = {...input, id: nextId(state.services)}
        state.services.push(service)
        return ok(service)
      }),
      update: (id, input: ServiceInput) => respond('services.update', () => {
        const found = find(state.services, id, 'Service not found')
        if (!found.ok) return found
        Object.assign(found.data, input)
        return ok(found.data)
      }),
      deactivate: (id) => respond('services.deactivate', () => {
        const found = find(state.services, id, 'Service not found')
        if (!found.ok) return found
        found.data.is_active = false
        return ok(found.data)
      }),
      remove: (id) => respond('services.remove', () => {
        const found = find(state.services, id, 'Service not found')
        if (!found.ok) return found
        if (state.reservations.some((reservation) => reservation.service_id === id)) {
          return fail(http(409, 'Service has reservations; deactivate it instead'))
        }
        state.services = state.services.filter((service) => service.id !== id)
        return ok({message: 'Service deleted', service: found.data})
      }),
    },
    reservations: {
      list: (filters?: ReservationFilters) => respond('reservations.list', () => ok(state.reservations.filter((reservation) =>
        (!filters?.date || reservation.reservation_date === filters.date) &&
        (filters?.clientId === undefined || reservation.client_id === filters.clientId)))),
      get: (id) => respond('reservations.get', () => find(state.reservations, id, 'Reservation not found')),
      create: (input) => respond('reservations.create', () => {
        const id = nextId(state.reservations)
        const error = checkReservation(input, id)
        if (error) return fail(error)
        const reservation: Reservation = {...input, id}
        state.reservations.push(reservation)
        return ok(reservation)
      }),
      update: (id, input) => respond('reservations.update', () => {
        const found = find(state.reservations, id, 'Reservation not found')
        if (!found.ok) return found
        const error = checkReservation(input, id, found.data)
        if (error) return fail(error)
        Object.assign(found.data, input)
        return ok(found.data)
      }),
      remove: (id) => respond('reservations.remove', () => {
        const found = find(state.reservations, id, 'Reservation not found')
        if (!found.ok) return found
        state.reservations = state.reservations.filter((reservation) => reservation.id !== id)
        return ok({message: 'Reservation deleted'})
      }),
    },
    orders: {
      list: () => respond('orders.list', () => ok(state.orders)),
      get: (id) => respond('orders.get', () => find(state.orders, id, 'Order not found')),
      updateFulfillment: (id, status: FulfillmentTarget) => respond('orders.updateFulfillment', () => {
        const found = find(state.orders, id, 'Order not found')
        if (!found.ok) return found
        const allowed: Record<string, string[]> = {PENDING: ['PREPARING', 'READY'], PREPARING: ['READY'], READY: ['DELIVERED']}
        if (found.data.fulfillment_status === status) return ok(found.data)
        if (!(allowed[found.data.fulfillment_status] ?? []).includes(status)) return fail(http(409, 'Invalid fulfillment transition'))
        if (status === 'DELIVERED' && found.data.payment_status !== 'PAID') return fail(http(409, 'An order must be paid before delivery'))
        found.data.fulfillment_status = status
        found.data.updated_at = now().toISOString()
        return ok(found.data)
      }),
      updatePayment: (id, status: PaymentTarget) => respond('orders.updatePayment', () => {
        const found = find(state.orders, id, 'Order not found')
        if (!found.ok) return found
        if (found.data.payment_method === 'ONLINE') return fail(http(409, 'Online payment must be confirmed by the payment provider'))
        const allowed: Record<string, string> = {PENDING: 'PAID', REFUND_PENDING: 'REFUNDED'}
        if (found.data.payment_status === status) return ok(found.data)
        if (allowed[found.data.payment_status] !== status) return fail(http(409, 'Invalid payment transition'))
        found.data.payment_status = status
        if (status === 'PAID') found.data.paid_at = now().toISOString()
        if (status === 'REFUNDED') found.data.refunded_at = now().toISOString()
        found.data.updated_at = now().toISOString()
        return ok(found.data)
      }),
    },
  }
  return api
}

/** Reads `?escenario=` for the browser preview: vacio, error, lento, sin-pedidos, login. */
export function scenarioFromQuery(search: string): FakeScenario {
  const value = new URLSearchParams(search).get('escenario')
  const serverError: ApiError = {kind: 'http', status: 500, message: 'La API respondió con el estado 500.'}
  switch (value) {
    case 'vacio': return {empty: true, authenticated: true}
    case 'lento': return {authenticated: true, latencyMs: 2500}
    case 'sin-pedidos': return {authenticated: true, ordersUnconfigured: true}
    case 'login': return {}
    case 'error': return {
      authenticated: true,
      failures: Object.fromEntries(
        ['clients.list', 'vinyls.list', 'services.list', 'reservations.list', 'orders.list'].map((operation) => [operation, Array<ApiError>(50).fill(serverError)]),
      ),
    }
    default: return {authenticated: true}
  }
}
