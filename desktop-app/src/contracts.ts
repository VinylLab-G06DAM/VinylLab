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
export type VinylUpdateInput = VinylInput & {expected_stock?: number}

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

export const fulfillmentStatuses = ['PENDING', 'PREPARING', 'READY', 'DELIVERED', 'CANCELLED'] as const
export const paymentStatuses = ['PENDING', 'PAID', 'REFUND_PENDING', 'REFUNDED', 'CANCELLED'] as const
export const deliveryMethods = ['PICKUP', 'SHIPPING'] as const
export const paymentMethods = ['IN_STORE', 'ONLINE'] as const

export type FulfillmentStatus = typeof fulfillmentStatuses[number]
export type PaymentStatus = typeof paymentStatuses[number]
export type DeliveryMethod = typeof deliveryMethods[number]
export type PaymentMethod = typeof paymentMethods[number]

/** Targets accepted by `PUT /orders/{id}/fulfillment` and `PUT /orders/{id}/payment`. */
export type FulfillmentTarget = Extract<FulfillmentStatus, 'PREPARING' | 'READY' | 'DELIVERED'>
export type PaymentTarget = Extract<PaymentStatus, 'PAID' | 'REFUNDED'>

export type OrderLine = {
  id: number
  vinyl_id: number
  vinyl_name: string
  quantity: number
  unit_price: number
  line_total: number
}

export type ShippingAddress = {
  name: string
  address: string
  postal_code: string
  city: string
  province: string
  phone: string
  country: string
}

/** `Order` in docs/openapi/desktop_orders.openapi.json (date-times are ISO 8601 strings). */
export type Order = {
  id: number
  client_id: number
  delivery_method: DeliveryMethod
  payment_method: PaymentMethod
  fulfillment_status: FulfillmentStatus
  payment_status: PaymentStatus
  subtotal: number
  shipping_cost: number
  total: number
  shipping_address: ShippingAddress | null
  payment_expires_at: string | null
  payment_expired_at: string | null
  paid_at: string | null
  refund_requested_at: string | null
  refunded_at: string | null
  refund_failed_at: string | null
  refund_failure_reason: string | null
  cancelled_at: string | null
  created_at: string
  updated_at: string
  lines: OrderLine[]
}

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
    update: (vinylId: number, input: VinylUpdateInput) => Promise<ApiResult<Vinyl>>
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
  orders: {
    list: () => Promise<ApiResult<Order[]>>
    get: (orderId: number) => Promise<ApiResult<Order>>
    updateFulfillment: (orderId: number, status: FulfillmentTarget) => Promise<ApiResult<Order>>
    updatePayment: (orderId: number, status: PaymentTarget) => Promise<ApiResult<Order>>
  }
}
