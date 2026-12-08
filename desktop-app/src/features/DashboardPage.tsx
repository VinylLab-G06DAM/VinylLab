import {useCallback, useEffect, useMemo, useState} from 'react'
import type {ApiResult, Client, Order, Reservation, Service, Vinyl} from '../contracts'
import {ErrorState, LoadingState} from '../components/StateViews'
import {Badge} from './CatalogUi'
import {defaultOrderFilters, isOpenOrder, saveOrderFilters, type OrderFilters} from './order-utils'
import {
  activeStatuses,
  formatLongDate,
  loadAgendaPreferences,
  saveAgendaPreferences,
  shortTime,
  sortByStart,
  statusLabels,
  toIsoDate,
} from './reservation-utils'

type Source<T> =
  | {status: 'loading'}
  | {status: 'error'; message: string; configuration: boolean}
  | {status: 'success'; data: T}

type DashboardData = {
  reservations: Source<Reservation[]>
  vinyls: Source<Vinyl[]>
  orders: Source<Order[]>
  clients: Source<Client[]>
  services: Source<Service[]>
}

const loading = {status: 'loading'} as const

function toSource<T>(result: ApiResult<T>): Source<T> {
  return result.ok
    ? {status: 'success', data: result.data}
    : {status: 'error', message: result.error.message, configuration: result.error.kind === 'configuration'}
}

function openAgendaFor(date: string) {
  saveAgendaPreferences({...loadAgendaPreferences(date), date, view: 'agenda', clientId: null})
}

function openOrdersWith(filters: Partial<OrderFilters>) {
  saveOrderFilters({...defaultOrderFilters, ...filters})
}

type MetricProps = {
  label: string
  value: number
  detail: string
  href: string
  onNavigate?: () => void
}

function Metric({label, value, detail, href, onNavigate}: MetricProps) {
  return (
    <a className="metric" href={href} onClick={onNavigate}>
      <span className="metric__label">{label}</span>
      <strong className="metric__value">{value}</strong>
      <span className="metric__detail">{detail}</span>
    </a>
  )
}

function SourceCard<T>({title, source, onRetry, children}: {
  title: string
  source: Source<T>
  onRetry: () => void
  children: (data: T) => React.ReactNode
}) {
  const headingId = `dashboard-${title.toLocaleLowerCase('es').replace(/\s+/g, '-')}`
  return (
    <section className="content-card dashboard-card" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {source.status === 'loading' && <LoadingState title="Cargando" description="Consultando la API." compact />}
      {source.status === 'error' && (
        <ErrorState
          title={source.configuration ? 'API no configurada' : 'No disponible'}
          description={source.message}
          onRetry={source.configuration ? undefined : onRetry}
        />
      )}
      {source.status === 'success' && children(source.data)}
    </section>
  )
}

export function DashboardPage({username}: {username: string}) {
  const today = toIsoDate(new Date())
  const [data, setData] = useState<DashboardData>({
    reservations: loading, vinyls: loading, orders: loading, clients: loading, services: loading,
  })

  const load = useCallback(async (keys: Array<keyof DashboardData>) => {
    setData((current) => ({...current, ...Object.fromEntries(keys.map((key) => [key, loading]))}))
    const api = window.desktopApi
    const requests: Record<keyof DashboardData, () => Promise<ApiResult<unknown>>> = {
      reservations: () => api.reservations.list({date: today}),
      vinyls: () => api.vinyls.list(),
      orders: () => api.orders.list(),
      clients: () => api.clients.list(),
      services: () => api.services.list(),
    }
    await Promise.all(keys.map(async (key) => {
      const result = await requests[key]()
      setData((current) => ({...current, [key]: toSource(result)}))
    }))
  }, [today])

  useEffect(() => {
    void load(['reservations', 'vinyls', 'orders', 'clients', 'services'])
  }, [load])

  const formattedDate = useMemo(() => formatLongDate(today), [today])
  const names = useMemo(() => ({
    client: (id: number) => data.clients.status === 'success' ? data.clients.data.find((client) => client.id === id)?.name ?? `Cliente #${id}` : `Cliente #${id}`,
    service: (id: number) => data.services.status === 'success' ? data.services.data.find((service) => service.id === id)?.name ?? `Servicio #${id}` : `Servicio #${id}`,
  }), [data.clients, data.services])

  return (
    <>
      <header className="page-heading page-heading--home">
        <div>
          <p className="eyebrow">Panel operativo</p>
          <h1 tabIndex={-1}>Hola, {username}</h1>
          <p>Resumen de la tienda · {formattedDate}</p>
        </div>
        <button className="button button--secondary" type="button" onClick={() => void load(['reservations', 'vinyls', 'orders', 'clients', 'services'])}>
          Actualizar
        </button>
      </header>

      <div className="dashboard-grid">
        <SourceCard title="Reservas de hoy" source={data.reservations} onRetry={() => void load(['reservations'])}>
          {(reservations) => {
            const active = sortByStart(reservations.filter((item) => activeStatuses.includes(item.status)))
            const pending = active.filter((item) => item.status === 'PENDING').length
            return (
              <>
                <div className="metric-row">
                  <Metric label="Activas" value={active.length} detail={`${reservations.length} en total hoy`} href="#/reservas" onNavigate={() => openAgendaFor(today)} />
                  <Metric label="Por confirmar" value={pending} detail="Estado pendiente" href="#/reservas" onNavigate={() => openAgendaFor(today)} />
                </div>
                {active.length === 0
                  ? <p className="dashboard-empty">No hay reservas activas para hoy.</p>
                  : (
                    <ol className="dashboard-agenda" aria-label="Próximas reservas de hoy">
                      {active.slice(0, 6).map((reservation) => (
                        <li key={reservation.id}>
                          <a href="#/reservas" onClick={() => openAgendaFor(today)}>
                            <span className="dashboard-agenda__time">{shortTime(reservation.starts_at)}</span>
                            <span><strong>{names.service(reservation.service_id)}</strong><small>{names.client(reservation.client_id)}</small></span>
                            <Badge tone={reservation.status === 'CONFIRMED' ? 'active' : 'inactive'}>{statusLabels[reservation.status]}</Badge>
                          </a>
                        </li>
                      ))}
                    </ol>
                  )}
              </>
            )
          }}
        </SourceCard>

        <SourceCard title="Pedidos de discos" source={data.orders} onRetry={() => void load(['orders'])}>
          {(orders) => {
            const open = orders.filter(isOpenOrder)
            const toPrepare = open.filter((order) => order.fulfillment_status === 'PENDING' || order.fulfillment_status === 'PREPARING').length
            const ready = open.filter((order) => order.fulfillment_status === 'READY').length
            const unpaidInStore = open.filter((order) => order.payment_method === 'IN_STORE' && order.payment_status === 'PENDING').length
            return (
              <div className="metric-row">
                <Metric label="Por preparar" value={toPrepare} detail="Pendientes o en preparación" href="#/reservas-discos" onNavigate={() => openOrdersWith({fulfillment: 'open'})} />
                <Metric label="Listos" value={ready} detail="Para recoger o enviar" href="#/reservas-discos" onNavigate={() => openOrdersWith({fulfillment: 'READY'})} />
                <Metric label="Cobro en tienda" value={unpaidInStore} detail="Pago pendiente" href="#/reservas-discos" onNavigate={() => openOrdersWith({fulfillment: 'open', payment: 'PENDING'})} />
              </div>
            )
          }}
        </SourceCard>

        <SourceCard title="Discos" source={data.vinyls} onRetry={() => void load(['vinyls'])}>
          {(vinyls) => {
            const active = vinyls.filter((vinyl) => vinyl.is_active)
            const soldOut = active.filter((vinyl) => vinyl.stock === 0)
            return (
              <>
                <div className="metric-row">
                  <Metric label="Activos" value={active.length} detail={`${vinyls.length} en el catálogo`} href="#/discos" />
                  <Metric label="Sin stock" value={soldOut.length} detail="Activos con 0 unidades" href="#/discos" />
                </div>
                {soldOut.length > 0 && (
                  <ul className="dashboard-list" aria-label="Discos activos sin stock">
                    {soldOut.slice(0, 5).map((vinyl) => <li key={vinyl.id}><a href="#/discos">{vinyl.name}</a><small>{vinyl.author}</small></li>)}
                  </ul>
                )}
              </>
            )
          }}
        </SourceCard>

        <SourceCard title="Clientes" source={data.clients} onRetry={() => void load(['clients'])}>
          {(clients) => (
            <div className="metric-row">
              <Metric label="Activos" value={clients.filter((client) => client.is_active).length} detail={`${clients.length} registrados`} href="#/clientes" />
            </div>
          )}
        </SourceCard>

        <SourceCard title="Servicios" source={data.services} onRetry={() => void load(['services'])}>
          {(services) => (
            <div className="metric-row">
              <Metric label="Activos" value={services.filter((service) => service.is_active).length} detail={`${services.length} en el catálogo`} href="#/servicios" />
            </div>
          )}
        </SourceCard>
      </div>

      <section className="scope-note" aria-labelledby="scope-title">
        <span className="scope-note__mark" aria-hidden="true">i</span>
        <div>
          <h2 id="scope-title">Datos de los contratos</h2>
          <p>Cada cifra se calcula con la respuesta actual de su API y enlaza a la sección que la origina. No se muestran porcentajes de ocupación, ingresos ni alertas, porque ninguna API los publica.</p>
        </div>
      </section>
    </>
  )
}
