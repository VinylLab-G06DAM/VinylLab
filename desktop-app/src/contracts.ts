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
  rental_days: number | null
  rental_available: boolean
}

export type Service = {
  id: number
  name: string
  description: string | null
  price: number
  duration_minutes: number
  is_active: boolean
}

export type Reservation = {
  id: number | null
  client_id: number
  service_id: number
  reservation_date: string
  starts_at: string
  ends_at: string
  status: string
  notes: string | null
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
  }
  services: {
    list: () => Promise<ApiResult<Service[]>>
  }
  reservations: {
    list: (filters?: {clientId?: number; date?: string}) => Promise<ApiResult<Reservation[]>>
  }
}
