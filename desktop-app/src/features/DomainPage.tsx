import {useCallback, useEffect, useMemo, useState} from 'react'
import type {ApiResult, Client, Reservation, Service, Vinyl} from '../contracts'
import {EmptyState, ErrorState, LoadingState, SuccessState} from '../components/StateViews'

type DomainItem = Client | Vinyl | Service | Reservation
type DomainKind = 'clients' | 'vinyls' | 'services' | 'reservations'

type DomainPageProps<T extends DomainItem> = {
  kind: DomainKind
  title: string
  description: string
  query: string
  load: () => Promise<ApiResult<T[]>>
}

type LoadState<T> =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; items: T[]}

function includesQuery(item: DomainItem, query: string): boolean {
  if (!query) return true
  const searchable = Object.values(item)
    .filter((value) => ['string', 'number'].includes(typeof value))
    .join(' ')
    .toLocaleLowerCase('es')
  return searchable.includes(query.toLocaleLowerCase('es'))
}

const euro = new Intl.NumberFormat('es-ES', {style: 'currency', currency: 'EUR'})

function StatusBadge({active, label}: {active: boolean; label: string}) {
  return <span className={`status-badge ${active ? 'status-badge--active' : 'status-badge--inactive'}`}>{label}</span>
}

function ClientsTable({items}: {items: Client[]}) {
  return (
    <DataTable headers={['Cliente', 'Correo', 'Teléfono', 'Estado']}>
      {items.map((client) => (
        <tr key={client.id}>
          <th scope="row">{client.name}</th>
          <td>{client.email}</td>
          <td>{client.phone || 'Sin teléfono'}</td>
          <td><StatusBadge active={client.is_active} label={client.is_active ? 'Activo' : 'Inactivo'} /></td>
        </tr>
      ))}
    </DataTable>
  )
}

function VinylsTable({items}: {items: Vinyl[]}) {
  return (
    <DataTable headers={['Disco', 'Artista', 'Precio', 'Stock', 'Estado']}>
      {items.map((vinyl) => (
        <tr key={vinyl.id}>
          <th scope="row">
            <span className="table-primary">{vinyl.name}</span>
            <span className="table-secondary">{vinyl.genre || 'Sin género'}</span>
          </th>
          <td>{vinyl.author}</td>
          <td>{euro.format(vinyl.price)}</td>
          <td>{vinyl.stock}</td>
          <td><StatusBadge active={vinyl.is_active} label={vinyl.is_active ? 'Disponible' : 'Inactivo'} /></td>
        </tr>
      ))}
    </DataTable>
  )
}

function ServicesTable({items}: {items: Service[]}) {
  return (
    <DataTable headers={['Servicio', 'Duración', 'Precio', 'Estado']}>
      {items.map((service) => (
        <tr key={service.id}>
          <th scope="row">
            <span className="table-primary">{service.name}</span>
            <span className="table-secondary">{service.description || 'Sin descripción'}</span>
          </th>
          <td>{service.duration_minutes} min</td>
          <td>{euro.format(service.price)}</td>
          <td><StatusBadge active={service.is_active} label={service.is_active ? 'Activo' : 'Inactivo'} /></td>
        </tr>
      ))}
    </DataTable>
  )
}

function ReservationsTable({items}: {items: Reservation[]}) {
  return (
    <DataTable headers={['Fecha', 'Horario', 'Cliente', 'Servicio', 'Estado']}>
      {items.map((reservation, index) => (
        <tr key={reservation.id ?? `${reservation.reservation_date}-${reservation.starts_at}-${index}`}>
          <th scope="row">{reservation.reservation_date}</th>
          <td>{reservation.starts_at}–{reservation.ends_at}</td>
          <td>#{reservation.client_id}</td>
          <td>#{reservation.service_id}</td>
          <td><StatusBadge active={reservation.status !== 'cancelled'} label={reservation.status} /></td>
        </tr>
      ))}
    </DataTable>
  )
}

function DataTable({headers, children}: {headers: string[]; children: React.ReactNode}) {
  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export function DomainPage<T extends DomainItem>({kind, title, description, query, load}: DomainPageProps<T>) {
  const [state, setState] = useState<LoadState<T>>({status: 'loading'})

  const refresh = useCallback(async () => {
    setState({status: 'loading'})
    const result = await load()
    setState(result.ok ? {status: 'success', items: result.data} : {status: 'error', message: result.error.message})
  }, [load])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const filteredItems = useMemo(
    () => state.status === 'success' ? state.items.filter((item) => includesQuery(item, query.trim())) : [],
    [query, state],
  )

  return (
    <>
      <header className="page-heading">
        <div>
          <p className="eyebrow">Gestión</p>
          <h1 tabIndex={-1}>{title}</h1>
          <p>{description}</p>
        </div>
        <button className="button button--secondary" type="button" onClick={() => void refresh()} disabled={state.status === 'loading'}>
          Actualizar
        </button>
      </header>

      {state.status === 'loading' && <LoadingState title={`Cargando ${title.toLocaleLowerCase('es')}`} description="Consultando la API configurada para este entorno." />}
      {state.status === 'error' && <ErrorState title={`No se pudieron cargar ${title.toLocaleLowerCase('es')}`} description={state.message} onRetry={() => void refresh()} />}
      {state.status === 'success' && state.items.length === 0 && <EmptyState title={`No hay ${title.toLocaleLowerCase('es')}`} description="La API respondió correctamente, pero la colección está vacía." />}
      {state.status === 'success' && state.items.length > 0 && filteredItems.length === 0 && <EmptyState title="Sin coincidencias" description="Prueba otra búsqueda dentro de esta sección." />}
      {state.status === 'success' && filteredItems.length > 0 && (
        <SuccessState announcement={`${filteredItems.length} resultados disponibles.`}>
          <section className="content-card" aria-label={title}>
            <div className="content-card__header">
              <div><h2>{title}</h2><p>{filteredItems.length} resultados</p></div>
            </div>
            {kind === 'clients' && <ClientsTable items={filteredItems as Client[]} />}
            {kind === 'vinyls' && <VinylsTable items={filteredItems as Vinyl[]} />}
            {kind === 'services' && <ServicesTable items={filteredItems as Service[]} />}
            {kind === 'reservations' && <ReservationsTable items={filteredItems as Reservation[]} />}
          </section>
        </SuccessState>
      )}
    </>
  )
}
