import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import type {Client, FulfillmentStatus, Order, PaymentStatus} from '../contracts'
import {EmptyState, ErrorState, LoadingState, SuccessState} from '../components/StateViews'
import searchIcon from '../assets/figma/icon-6.svg'
import {Badge, ConfirmDialog, Drawer, type BadgeTone} from './CatalogUi'
import {euro} from './catalog-utils'
import {
  deliveryLabels,
  filterOrders,
  formatDateTime,
  fulfillmentLabels,
  isActionStillValid,
  loadOrderFilters,
  orderActions,
  orderErrorMessage,
  orderItemsSummary,
  paymentLabels,
  paymentMethodLabels,
  saveOrderFilters,
  type OrderAction,
  type OrderFilters,
} from './order-utils'

type DiscReservationsPageProps = {
  query: string
  onQueryChange: (value: string) => void
}

type CollectionState =
  | {status: 'loading'}
  | {status: 'error'; message: string; configuration: boolean}
  | {status: 'success'; orders: Order[]}

type DetailState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; order: Order}

type ActionState = {order: Order; action: OrderAction; busy: boolean; error?: string}

const fulfillmentTones: Record<FulfillmentStatus, BadgeTone> = {
  PENDING: 'inactive', PREPARING: 'inactive', READY: 'active', DELIVERED: 'neutral', CANCELLED: 'danger',
}

const paymentTones: Record<PaymentStatus, BadgeTone> = {
  PENDING: 'inactive', PAID: 'active', REFUND_PENDING: 'danger', REFUNDED: 'neutral', CANCELLED: 'neutral',
}

function OrderBadges({order}: {order: Order}) {
  return (
    <span className="badge-list">
      <Badge tone={fulfillmentTones[order.fulfillment_status]}>{fulfillmentLabels[order.fulfillment_status]}</Badge>
      <Badge tone={paymentTones[order.payment_status]}>{paymentLabels[order.payment_status]}</Badge>
    </span>
  )
}

function RentalsGapNote() {
  return (
    <section className="scope-note" aria-labelledby="rentals-gap-title">
      <span className="scope-note__mark" aria-hidden="true">i</span>
      <div>
        <h2 id="rentals-gap-title">Alquileres sin contrato administrativo</h2>
        <p>Los alquileres de discos solo tienen operaciones móviles del propio cliente. Esta pantalla gestiona los pedidos de discos publicados por la API desktop de pedidos; los alquileres se mostrarán cuando exista un listado administrativo con sus transiciones.</p>
      </div>
    </section>
  )
}

type OrderDetailDrawerProps = {
  state: DetailState
  clientFor: (id: number) => Client | undefined
  onClose: () => void
  onRetry: () => void
  onAction: (order: Order, action: OrderAction) => void
}

function OrderDetailDrawer({state, clientFor, onClose, onRetry, onAction}: OrderDetailDrawerProps) {
  return (
    <Drawer id="order-detail" eyebrow="Reserva de discos" title="Detalle del pedido" closeLabel="Cerrar detalle del pedido" wide onClose={onClose}>
      {state.status === 'loading' && <LoadingState title="Cargando pedido" description="Consultando el pedido en la API." compact />}
      {state.status === 'error' && <ErrorState title="No se pudo abrir el pedido" description={state.message} onRetry={onRetry} />}
      {state.status === 'success' && (() => {
        const {order} = state
        const client = clientFor(order.client_id)
        const actions = orderActions(order)
        return (
          <div className="client-detail">
            <div className="client-detail__identity">
              <div>
                <h3>Pedido #{order.id}</h3>
                <p>{client ? `${client.name} · ${client.email}` : `Cliente #${order.client_id}`}</p>
                <OrderBadges order={order} />
              </div>
            </div>

            <dl className="client-detail__data">
              <div><dt>Entrega</dt><dd>{deliveryLabels[order.delivery_method]}</dd></div>
              <div><dt>Pago</dt><dd>{paymentMethodLabels[order.payment_method]} · {paymentLabels[order.payment_status]}</dd></div>
              <div><dt>Creado</dt><dd>{formatDateTime(order.created_at)}</dd></div>
              <div><dt>Actualizado</dt><dd>{formatDateTime(order.updated_at)}</dd></div>
              {order.payment_expires_at && <div><dt>Pago online hasta</dt><dd>{formatDateTime(order.payment_expires_at)}</dd></div>}
              {order.paid_at && <div><dt>Pagado</dt><dd>{formatDateTime(order.paid_at)}</dd></div>}
              {order.cancelled_at && <div><dt>Cancelado</dt><dd>{formatDateTime(order.cancelled_at)}</dd></div>}
              {order.refunded_at && <div><dt>Reembolsado</dt><dd>{formatDateTime(order.refunded_at)}</dd></div>}
            </dl>

            {order.refund_failure_reason && (
              <p className="catalog-note catalog-note--locked"><strong>Reembolso fallido.</strong> {order.refund_failure_reason}</p>
            )}

            <section aria-labelledby="order-lines-title">
              <h4 className="detail-subtitle" id="order-lines-title">Discos</h4>
              <table className="data-table order-lines">
                <thead><tr><th scope="col">Disco</th><th scope="col">Uds.</th><th scope="col">Precio</th><th scope="col">Total</th></tr></thead>
                <tbody>
                  {order.lines.map((line) => (
                    <tr key={line.id}>
                      <th scope="row">{line.vinyl_name}<span className="table-secondary">Disco #{line.vinyl_id}</span></th>
                      <td>{line.quantity}</td>
                      <td>{euro.format(line.unit_price)}</td>
                      <td>{euro.format(line.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><th scope="row" colSpan={3}>Subtotal</th><td>{euro.format(order.subtotal)}</td></tr>
                  <tr><th scope="row" colSpan={3}>Envío</th><td>{euro.format(order.shipping_cost)}</td></tr>
                  <tr><th scope="row" colSpan={3}>Total</th><td><strong>{euro.format(order.total)}</strong></td></tr>
                </tfoot>
              </table>
            </section>

            {order.shipping_address && (
              <section aria-labelledby="order-address-title">
                <h4 className="detail-subtitle" id="order-address-title">Dirección de envío</h4>
                <p className="catalog-description">
                  {order.shipping_address.name} · {order.shipping_address.phone}{'\n'}
                  {order.shipping_address.address}, {order.shipping_address.postal_code} {order.shipping_address.city} ({order.shipping_address.province}), {order.shipping_address.country}
                </p>
              </section>
            )}

            {order.payment_method === 'ONLINE' && (
              <p className="catalog-note">El pago online solo lo confirma Stripe mediante un evento firmado; desde aquí no se puede registrar manualmente.</p>
            )}
            {actions.length === 0 && (
              <p className="catalog-note">La API no admite más cambios administrativos para este pedido.</p>
            )}

            {actions.length > 0 && (
              <footer className="client-detail__actions">
                {actions.map((action) => (
                  <span key={`${action.kind}-${action.to}`} className="order-action">
                    <button
                      className={`button ${action.kind === 'payment' ? 'button--primary' : 'button--secondary'}`}
                      type="button"
                      disabled={Boolean(action.blockedReason)}
                      aria-describedby={action.blockedReason ? `order-action-${action.to}-reason` : undefined}
                      onClick={() => onAction(order, action)}
                    >
                      {action.label}
                    </button>
                    {action.blockedReason && <small id={`order-action-${action.to}-reason`}>{action.blockedReason}</small>}
                  </span>
                ))}
              </footer>
            )}
          </div>
        )
      })()}
    </Drawer>
  )
}

export function DiscReservationsPage({query, onQueryChange}: DiscReservationsPageProps) {
  const [collection, setCollection] = useState<CollectionState>({status: 'loading'})
  const [clients, setClients] = useState<Client[] | null>(null)
  const [filters, setFilters] = useState<OrderFilters>(loadOrderFilters)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<DetailState>({status: 'loading'})
  const [action, setAction] = useState<ActionState | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const detailRequest = useRef(0)

  const refresh = useCallback(async () => {
    setCollection({status: 'loading'})
    const [ordersResult, clientsResult] = await Promise.all([window.desktopApi.orders.list(), window.desktopApi.clients.list()])
    setClients(clientsResult.ok ? clientsResult.data : null)
    setCollection(ordersResult.ok
      ? {status: 'success', orders: ordersResult.data}
      : {status: 'error', message: orderErrorMessage(ordersResult.error), configuration: ordersResult.error.kind === 'configuration'})
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const clientFor = useCallback((id: number) => clients?.find((client) => client.id === id), [clients])
  const clientName = useCallback((id: number) => clientFor(id)?.name ?? `Cliente #${id}`, [clientFor])

  const visibleOrders = useMemo(
    () => collection.status === 'success' ? filterOrders(collection.orders, filters, query, clientName) : [],
    [clientName, collection, filters, query],
  )

  function updateFilters(changes: Partial<OrderFilters>) {
    setFilters((current) => {
      const next = {...current, ...changes}
      saveOrderFilters(next)
      return next
    })
  }

  function applyOrder(order: Order) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', orders: current.orders.map((item) => item.id === order.id ? order : item)}
      : current)
    setDetail((current) => current.status === 'success' && current.order.id === order.id ? {status: 'success', order} : current)
  }

  const loadDetail = useCallback(async (orderId: number) => {
    const requestId = ++detailRequest.current
    setDetail({status: 'loading'})
    const result = await window.desktopApi.orders.get(orderId)
    if (detailRequest.current !== requestId) return
    if (result.ok) {
      setCollection((current) => current.status === 'success'
        ? {status: 'success', orders: current.orders.map((item) => item.id === orderId ? result.data : item)}
        : current)
    }
    setDetail(result.ok ? {status: 'success', order: result.data} : {status: 'error', message: orderErrorMessage(result.error)})
  }, [])

  function openDetail(order: Order) {
    setSelectedId(order.id)
    void loadDetail(order.id)
  }

  function closeDetail() {
    detailRequest.current += 1
    setSelectedId(null)
  }

  async function runAction(current: ActionState) {
    setAction({...current, busy: true, error: undefined})
    const {order, action: requested} = current
    // Re-read first so a change made by another session is shown instead of overwritten.
    const fresh = await window.desktopApi.orders.get(order.id)
    if (!fresh.ok) {
      setAction({...current, busy: false, error: orderErrorMessage(fresh.error)})
      return
    }
    if (!isActionStillValid(fresh.data, requested)) {
      applyOrder(fresh.data)
      setAction({...current, order: fresh.data, busy: false, error: 'El pedido cambió en otra sesión y ya no admite este cambio. Se muestran los datos actuales.'})
      return
    }
    const result = requested.kind === 'fulfillment'
      ? await window.desktopApi.orders.updateFulfillment(order.id, requested.to)
      : await window.desktopApi.orders.updatePayment(order.id, requested.to)
    if (!result.ok) {
      let latestOrder = order
      if (result.error.status === 409) {
        const latest = await window.desktopApi.orders.get(order.id)
        if (latest.ok) {
          applyOrder(latest.data)
          latestOrder = latest.data
        }
      }
      setAction({...current, order: latestOrder, busy: false, error: orderErrorMessage(result.error)})
      return
    }
    applyOrder(result.data)
    setAction(null)
    setAnnouncement(`Pedido #${result.data.id}: ${fulfillmentLabels[result.data.fulfillment_status].toLocaleLowerCase('es')}, ${paymentLabels[result.data.payment_status].toLocaleLowerCase('es')}.`)
  }

  const openCount = collection.status === 'success' ? collection.orders.filter((order) => order.fulfillment_status !== 'DELIVERED' && order.fulfillment_status !== 'CANCELLED').length : 0

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <header className="page-heading clients-heading">
        <div>
          <p className="eyebrow">Gestión</p>
          <h1 tabIndex={-1}>Reservas de discos</h1>
          <p>Pedidos de discos para recoger en tienda o enviar, con su preparación y su pago.</p>
        </div>
        <div className="page-heading__actions">
          <button className="button button--secondary" type="button" onClick={() => void refresh()} disabled={collection.status === 'loading'}>Actualizar</button>
        </div>
      </header>

      {collection.status === 'loading' && <LoadingState title="Cargando pedidos" description="Consultando la API de pedidos." />}
      {collection.status === 'error' && (
        <ErrorState
          title={collection.configuration ? 'API de pedidos no configurada' : 'No se pudieron cargar los pedidos'}
          description={collection.message}
          onRetry={collection.configuration ? undefined : () => void refresh()}
        />
      )}
      {collection.status === 'success' && collection.orders.length === 0 && (
        <EmptyState title="Todavía no hay pedidos" description="Los pedidos creados desde la app móvil aparecerán aquí." />
      )}
      {collection.status === 'success' && collection.orders.length > 0 && (
        <SuccessState announcement={`${visibleOrders.length} pedidos visibles.`}>
          {clients === null && (
            <p className="catalog-note catalog-banner">No se pudieron cargar los clientes; se muestran sus identificadores.</p>
          )}
          <section className="content-card clients-card" aria-labelledby="orders-title">
            <div className="clients-toolbar">
              <div>
                <h2 id="orders-title">Pedidos de discos</h2>
                <p>{collection.orders.length} pedidos · {openCount} abiertos</p>
              </div>
              <div className="clients-toolbar__controls">
                <label className="clients-search" htmlFor="orders-search">
                  <img src={searchIcon} alt="" width="18" height="18" />
                  <span className="sr-only">Buscar pedidos</span>
                  <input id="orders-search" type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Pedido, cliente o disco…" />
                </label>
                <label><span>Preparación</span><select aria-label="Filtrar por preparación" value={filters.fulfillment} onChange={(event) => updateFilters({fulfillment: event.target.value as OrderFilters['fulfillment']})}><option value="open">Abiertos</option><option value="all">Todos</option>{(Object.keys(fulfillmentLabels) as FulfillmentStatus[]).map((status) => <option key={status} value={status}>{fulfillmentLabels[status]}</option>)}</select></label>
                <label><span>Pago</span><select aria-label="Filtrar por pago" value={filters.payment} onChange={(event) => updateFilters({payment: event.target.value as OrderFilters['payment']})}><option value="all">Todos</option>{(Object.keys(paymentLabels) as PaymentStatus[]).map((status) => <option key={status} value={status}>{paymentLabels[status]}</option>)}</select></label>
                <label><span>Entrega</span><select aria-label="Filtrar por entrega" value={filters.delivery} onChange={(event) => updateFilters({delivery: event.target.value as OrderFilters['delivery']})}><option value="all">Todas</option><option value="PICKUP">Recogida</option><option value="SHIPPING">Envío</option></select></label>
              </div>
            </div>
            {visibleOrders.length === 0 ? (
              <div className="clients-no-results"><h3>Sin coincidencias</h3><p>Ajusta la búsqueda o los filtros.</p><button className="button button--secondary" type="button" onClick={() => { onQueryChange(''); updateFilters({fulfillment: 'all', payment: 'all', delivery: 'all'}) }}>Ver todos</button></div>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table clients-table">
                  <thead><tr><th scope="col">Pedido</th><th scope="col">Cliente</th><th scope="col">Discos</th><th scope="col">Entrega</th><th scope="col">Estado</th><th scope="col">Total</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
                  <tbody>
                    {visibleOrders.map((order) => (
                      <tr key={order.id}>
                        <th scope="row">#{order.id}<span className="table-secondary">{formatDateTime(order.created_at)}</span></th>
                        <td>{clientName(order.client_id)}</td>
                        <td>{orderItemsSummary(order)}</td>
                        <td>{deliveryLabels[order.delivery_method]}<span className="table-secondary">Pago {paymentMethodLabels[order.payment_method].toLocaleLowerCase('es')}</span></td>
                        <td><OrderBadges order={order} /></td>
                        <td>{euro.format(order.total)}</td>
                        <td className="clients-table__actions"><button type="button" onClick={() => openDetail(order)} aria-label={`Ver pedido #${order.id}`}>Ver detalle</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </SuccessState>
      )}

      <RentalsGapNote />

      {selectedId !== null && !action && (
        <OrderDetailDrawer
          state={detail}
          clientFor={clientFor}
          onClose={closeDetail}
          onRetry={() => void loadDetail(selectedId)}
          onAction={(order, orderAction) => setAction({order, action: orderAction, busy: false})}
        />
      )}
      {action && (
        <ConfirmDialog
          id="order-action"
          title={`${action.action.label} · pedido #${action.order.id}`}
          description={`${clientName(action.order.client_id)} · ${orderItemsSummary(action.order)}. ${action.action.description}`}
          busy={action.busy}
          error={action.error}
          cancelLabel="Volver"
          actions={isActionStillValid(action.order, action.action)
            ? [{label: action.action.label, busyLabel: action.action.busyLabel, tone: 'primary', onClick: () => void runAction(action)}]
            : []}
          onCancel={() => setAction(null)}
        />
      )}
    </>
  )
}
