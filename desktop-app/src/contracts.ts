export type ApiErrorKind =
  | 'configuration'
  | 'network'
  | 'unauthorized'
  | 'http'
  | 'invalid-response'
  | 'invalid-request'

export type ApiError = {
  kind: ApiErrorKind
  message: string
  status?: number
}

export type ApiResult<T> =
  | {ok: true; data: T}
  | {ok: false; error: ApiError}

export type AdminCredentials = {
  username: string
  password: string
}

export type PublicSession = {
  username: string
  expiresAt: number
}

export type Client = {
  id: number
  name: string
  email: string
  phone: string | null
  avatar: string | null
  is_active: boolean
}

export type ClientCreateInput = {
  name: string
  email: string
  password: string
  phone: string | null
  avatar: string | null
  is_active: boolean
}

export type ClientUpdateInput = {
  name?: string
  email?: string
  phone?: string | null
  avatar?: string | null
  is_active?: boolean
}

export type ClientDeleteResult = {
  message: string
  client: Client
}

export type Vinyl = {
  id: number
  name: string
  author: string
  price: number
  stock: number
  is_active: boolean
  genre: string | null
  release_year: number | null
  cover_url: string | null
  description: string | null
  label: string | null
  rental_price: number | null
  rental_days: number
  rental_available: boolean
}

/** `VinylCreate` in docs/openapi/desktop_vinyls.openapi.json; PUT replaces the whole vinyl. */
export type VinylInput = Omit<Vinyl, 'id'>

export type VinylDeleteResult = {
  message: string
  vinyl: Vinyl
}

export type Service = {
  id: number
  name: string
  description: string
  price: number
  duration_minutes: number
  is_active: boolean
}

/** `ServiceCreate` in docs/openapi/desktop_services.openapi.json; PUT replaces the whole service. */
export type ServiceInput = Omit<Service, 'id'>

export type ServiceDeleteResult = {
  message: string
  service: Service
}

export const reservationStatuses = ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED'] as const

export type ReservationStatus = typeof reservationStatuses[number]

/** `Reservation` in docs/openapi/desktop_reservations.openapi.json (`date` = YYYY-MM-DD, times = HH:MM[:SS]). */
export type Reservation = {
  id: number
  client_id: number
  service_id: number
  reservation_date: string
  starts_at: string
  ends_at: string
  status: ReservationStatus
  notes: string | null
}

/** Write payload; the server assigns `id`. PUT replaces the whole reservation. */
export type ReservationInput = Omit<Reservation, 'id'>

export type ReservationFilters = {clientId?: number; date?: string}

export type ReservationDeleteResult = {
  message: string
}

export type SessionEndReason = 'expired' | 'unauthorized'

export interface DesktopApi {
  session: {
    get: () => Promise<PublicSession | null>
    login: (credentials: AdminCredentials) => Promise<ApiResult<PublicSession>>
    logout: () => Promise<void>
    onEnded: (listener: (reason: SessionEndReason) => void) => () => void
  }
  clients: {
    list: () => Promise<ApiResult<Client[]>>
    get: (clientId: number) => Promise<ApiResult<Client>>
    create: (input: ClientCreateInput) => Promise<ApiResult<Client>>
    update: (clientId: number, input: ClientUpdateInput) => Promise<ApiResult<Client>>
    remove: (clientId: number) => Promise<ApiResult<ClientDeleteResult>>
  }
  vinyls: {
    list: () => Promise<ApiResult<Vinyl[]>>
    get: (vinylId: number) => Promise<ApiResult<Vinyl>>
    create: (input: VinylInput) => Promise<ApiResult<Vinyl>>
    update: (vinylId: number, input: VinylInput) => Promise<ApiResult<Vinyl>>
    remove: (vinylId: number) => Promise<ApiResult<VinylDeleteResult>>
  }
  services: {
    list: () => Promise<ApiResult<Service[]>>
    get: (serviceId: number) => Promise<ApiResult<Service>>
    create: (input: ServiceInput) => Promise<ApiResult<Service>>
    update: (serviceId: number, input: ServiceInput) => Promise<ApiResult<Service>>
    deactivate: (serviceId: number) => Promise<ApiResult<Service>>
    remove: (serviceId: number) => Promise<ApiResult<ServiceDeleteResult>>
  }
  reservations: {
    list: (filters?: ReservationFilters) => Promise<ApiResult<Reservation[]>>
    get: (reservationId: number) => Promise<ApiResult<Reservation>>
    create: (input: ReservationInput) => Promise<ApiResult<Reservation>>
    update: (reservationId: number, input: ReservationInput) => Promise<ApiResult<Reservation>>
    remove: (reservationId: number) => Promise<ApiResult<ReservationDeleteResult>>
  }
}
