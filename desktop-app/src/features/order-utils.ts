import type {
  ApiError,
  DeliveryMethod,
  FulfillmentStatus,
  FulfillmentTarget,
  Order,
  PaymentMethod,
  PaymentStatus,
  PaymentTarget,
} from '../contracts'

export const fulfillmentLabels: Record<FulfillmentStatus, string> = {
  PENDING: 'Pendiente',
  PREPARING: 'Preparando',
  READY: 'Listo',
  DELIVERED: 'Entregado',
  CANCELLED: 'Cancelado',
}

export const paymentLabels: Record<PaymentStatus, string> = {
  PENDING: 'Pago pendiente',
  PAID: 'Pagado',
  REFUND_PENDING: 'Reembolso pendiente',
  REFUNDED: 'Reembolsado',
  CANCELLED: 'Pago cancelado',
}

export const deliveryLabels: Record<DeliveryMethod, string> = {PICKUP: 'Recogida en tienda', SHIPPING: 'Envío'}
export const paymentMethodLabels: Record<PaymentMethod, string> = {IN_STORE: 'En tienda', ONLINE: 'Online'}

export type OrderAction =
  | {kind: 'fulfillment'; to: FulfillmentTarget; label: string; busyLabel: string; description: string; blockedReason?: string}
  | {kind: 'payment'; to: PaymentTarget; label: string; busyLabel: string; description: string; blockedReason?: string}

// Mirrors update_fulfillment/update_payment in models/order.py and docs/orders-api.md.
const fulfillmentTransitions: Partial<Record<FulfillmentStatus, FulfillmentTarget[]>> = {
  PENDING: ['PREPARING', 'READY'],
  PREPARING: ['READY'],
  READY: ['DELIVERED'],
}

const fulfillmentCopy: Record<FulfillmentTarget, {label: string; busyLabel: string; description: string}> = {
  PREPARING: {label: 'Empezar preparación', busyLabel: 'Guardando…', description: 'El pedido pasará a «Preparando».'},
  READY: {label: 'Marcar listo', busyLabel: 'Guardando…', description: 'El pedido quedará listo para recoger o enviar.'},
  DELIVERED: {label: 'Marcar entregado', busyLabel: 'Guardando…', description: 'Registra la entrega al cliente. Es un estado final.'},
}

export function orderActions(order: Order): OrderAction[] {
  const actions: OrderAction[] = (fulfillmentTransitions[order.fulfillment_status] ?? []).map((to) => ({
    kind: 'fulfillment',
    to,
    ...fulfillmentCopy[to],
    blockedReason: to === 'DELIVERED' && order.payment_status !== 'PAID'
      ? 'La API exige registrar el pago antes de la entrega.'
      : undefined,
  }))
  if (order.payment_method === 'IN_STORE' && order.payment_status === 'PENDING' && order.fulfillment_status !== 'CANCELLED') {
    actions.push({kind: 'payment', to: 'PAID', label: 'Registrar pago en tienda', busyLabel: 'Registrando…', description: 'Confirma que el cliente ha pagado el importe total en la tienda.'})
  }
  if (order.payment_method === 'IN_STORE' && order.payment_status === 'REFUND_PENDING') {
    actions.push({kind: 'payment', to: 'REFUNDED', label: 'Registrar reembolso', busyLabel: 'Registrando…', description: 'Confirma que el importe se ha devuelto al cliente en la tienda.'})
  }
  return actions
}

export function isActionStillValid(order: Order, action: OrderAction): boolean {
  return orderActions(order).some((candidate) => candidate.kind === action.kind && candidate.to === action.to && !candidate.blockedReason)
}

export function isOpenOrder(order: Order): boolean {
  return order.fulfillment_status !== 'DELIVERED' && order.fulfillment_status !== 'CANCELLED'
}

export type OrderFilters = {
  fulfillment: FulfillmentStatus | 'all' | 'open'
  payment: PaymentStatus | 'all'
  delivery: DeliveryMethod | 'all'
}

export const defaultOrderFilters: OrderFilters = {fulfillment: 'open', payment: 'all', delivery: 'all'}

export function filterOrders(orders: Order[], filters: OrderFilters, query: string, clientName: (id: number) => string): Order[] {
  const needle = query.trim().toLocaleLowerCase('es')
  return orders
    .filter((order) => {
      if (filters.fulfillment === 'open' && !isOpenOrder(order)) return false
      if (filters.fulfillment !== 'open' && filters.fulfillment !== 'all' && order.fulfillment_status !== filters.fulfillment) return false
      if (filters.payment !== 'all' && order.payment_status !== filters.payment) return false
      if (filters.delivery !== 'all' && order.delivery_method !== filters.delivery) return false
      if (!needle) return true
      return [String(order.id), clientName(order.client_id), ...order.lines.map((line) => line.vinyl_name)]
        .join(' ').toLocaleLowerCase('es').includes(needle)
    })
    .sort((left, right) => right.created_at.localeCompare(left.created_at) || right.id - left.id)
}

const filtersKey = 'vinyllab.desktop.orders.filters'

export function loadOrderFilters(): OrderFilters {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(filtersKey) ?? 'null') as Partial<OrderFilters> | null
    return {...defaultOrderFilters, ...(stored ?? {})}
  } catch {
    return defaultOrderFilters
  }
}

export function saveOrderFilters(filters: OrderFilters): void {
  try {
    window.sessionStorage.setItem(filtersKey, JSON.stringify(filters))
  } catch {
    // Without storage the filters simply reset on reload.
  }
}

export function formatDateTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('es-ES', {day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'}).format(date)
}

export function orderItemsSummary(order: Order): string {
  const units = order.lines.reduce((total, line) => total + line.quantity, 0)
  const first = order.lines[0]?.vinyl_name ?? 'Sin líneas'
  return order.lines.length > 1 ? `${first} y ${order.lines.length - 1} más · ${units} uds.` : `${first} · ${units} uds.`
}

const serverDetails: Array<[RegExp, string]> = [
  [/must be paid before delivery/i, 'La API exige registrar el pago antes de marcar la entrega.'],
  [/Online payment must be confirmed/i, 'Los pagos online solo los confirma Stripe; no se pueden registrar manualmente.'],
  [/Invalid fulfillment transition/i, 'El pedido ya no admite ese cambio de preparación.'],
  [/Invalid payment transition/i, 'El pago ya no admite ese cambio.'],
  [/Order not found/i, 'El pedido ya no existe.'],
]

export function orderErrorMessage(error: ApiError): string {
  if (error.kind === 'network') return 'No se pudo conectar con la API de pedidos. Comprueba el servicio y vuelve a intentarlo.'
  if (error.kind === 'invalid-response') return 'La API de pedidos devolvió datos incompatibles con el contrato. Actualiza la vista.'
  if (error.kind === 'configuration' || error.kind === 'invalid-request') return error.message
  if (error.status === 401 || error.kind === 'unauthorized') {
    return 'La sesión administrativa ha caducado o ya no es válida. Inicia sesión de nuevo para continuar.'
  }
  const detail = serverDetails.find(([pattern]) => pattern.test(error.message))?.[1]
  if (error.status === 409) return `${detail ?? 'El pedido cambió en otra sesión.'} Se ha actualizado con los datos del servidor.`
  if (error.status === 404) return 'El pedido ya no existe. Actualiza el listado.'
  if (error.status === 422) return `La API rechazó el cambio solicitado. ${error.message}`
  if ((error.status ?? 0) >= 500) return 'El servidor de pedidos falló al procesar la solicitud. Vuelve a intentarlo en unos segundos.'
  return error.message
}
