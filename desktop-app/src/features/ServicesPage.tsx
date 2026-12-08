import {FormEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import type {ApiError, ApiResult, Reservation, Service, ServiceInput} from '../contracts'
import {BusyButton, EmptyState, ErrorState, LoadingState, SuccessState} from '../components/StateViews'
import searchIcon from '../assets/figma/icon-6.svg'
import {Badge, BadgeList, ConfirmDialog, Drawer, Field, FormAlert, type ConfirmAction} from './CatalogUi'
import {
  SERVICE_MAX_DURATION,
  canRetry,
  catalogErrorMessage,
  deleteBlockedMessages,
  euro,
  filterAndSortServices,
  initialServiceFormValues,
  serviceToInput,
  toServiceInput,
  validateServiceForm,
  type ServiceFormErrors,
  type ServiceFormValues,
  type ServiceSort,
  type StatusFilter,
} from './catalog-utils'
import {statusLabels} from './reservation-utils'

type ServicesPageProps = {
  query: string
  onQueryChange: (value: string) => void
}

type CollectionState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; services: Service[]}

/** Reservations per service; `null` when the reservations API could not be consulted. */
type RelationsState = {counts: Map<number, number> | null; error?: string}

type DetailState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; service: Service; reservations: Reservation[] | null; relationsError?: string}

type PanelState =
  | {type: 'create'}
  | {type: 'detail'; serviceId: number}
  | {type: 'edit'; service: Service}
  | null

type ActionKind = 'delete' | 'deactivate' | 'activate'

type ActionState = {
  kind: ActionKind
  service: Service
  busy: boolean
  error?: string
}

type FormMode = 'create' | 'edit'

function countReservations(reservations: Reservation[]): Map<number, number> {
  const counts = new Map<number, number>()
  for (const reservation of reservations) {
    counts.set(reservation.service_id, (counts.get(reservation.service_id) ?? 0) + 1)
  }
  return counts
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('es-ES', {day: '2-digit', month: 'short', year: 'numeric'}).format(date)
}

function ServiceBadges({service, undeletable}: {service: Service; undeletable: boolean}) {
  return (
    <BadgeList>
      {service.is_active
        ? <Badge tone="active" description="admite nuevas reservas">Activo</Badge>
        : <Badge tone="inactive" description="no admite nuevas reservas">Inactivo</Badge>}
      {undeletable && <Badge tone="locked" description="tiene reservas asociadas; solo se puede desactivar">No eliminable</Badge>}
    </BadgeList>
  )
}

type ServiceFormDrawerProps = {
  mode: FormMode
  service?: Service
  onClose: () => void
  onSubmit: (input: ServiceInput) => Promise<ApiResult<Service>>
}

function ServiceFormDrawer({mode, service, onClose, onSubmit}: ServiceFormDrawerProps) {
  const [values, setValues] = useState<ServiceFormValues>(() => initialServiceFormValues(service))
  const [errors, setErrors] = useState<ServiceFormErrors>({})
  const [serverError, setServerError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const title = mode === 'create' ? 'Nuevo servicio' : 'Editar servicio'
  const idFor = (field: keyof ServiceFormValues) => `service-${mode}-${field}`

  function updateField<K extends keyof ServiceFormValues>(field: K, value: ServiceFormValues[K]) {
    setValues((current) => ({...current, [field]: value}))
    setErrors((current) => ({...current, [field]: undefined}))
    setServerError(null)
  }

  async function submit() {
    if (busy) return
    const nextErrors = validateServiceForm(values)
    setErrors(nextErrors)
    const firstInvalid = Object.keys(nextErrors)[0] as keyof ServiceFormValues | undefined
    if (firstInvalid) {
      document.getElementById(idFor(firstInvalid))?.focus()
      return
    }
    setBusy(true)
    setServerError(null)
    const result = await onSubmit(toServiceInput(values))
    if (!result.ok) {
      setServerError(result.error)
      setBusy(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submit()
  }

  const textInput = (field: 'name' | 'price' | 'durationMinutes', props: {maxLength?: number; inputMode?: 'decimal' | 'numeric'} = {}) =>
    (describedBy: string | undefined) => (
      <input
        id={idFor(field)}
        type="text"
        inputMode={props.inputMode}
        maxLength={props.maxLength}
        value={values[field]}
        onChange={(event) => updateField(field, event.target.value)}
        aria-invalid={Boolean(errors[field])}
        aria-describedby={describedBy}
      />
    )

  return (
    <Drawer
      id={`service-${mode}`}
      eyebrow="Servicios"
      title={title}
      subtitle={mode === 'create' ? 'Añade un servicio reservable.' : 'Los cambios sustituyen la ficha completa en la API.'}
      closeLabel={`Cerrar ${title.toLocaleLowerCase('es')}`}
      busy={busy}
      onClose={onClose}
    >
      <form className="client-form catalog-form" onSubmit={handleSubmit} aria-busy={busy} noValidate>
        {serverError && (
          <FormAlert
            title="No se pudo guardar"
            message={catalogErrorMessage(serverError, 'service', mode === 'create' ? 'create' : 'update')}
            onRetry={canRetry(serverError) ? () => void submit() : undefined}
            retryLabel="Reintentar envío"
          />
        )}

        <Field id={idFor('name')} label="Nombre" error={errors.name}>{textInput('name', {maxLength: 150})}</Field>
        <Field id={idFor('description')} label="Descripción" optional>
          {(describedBy) => (
            <textarea
              id={idFor('description')}
              rows={4}
              value={values.description}
              onChange={(event) => updateField('description', event.target.value)}
              aria-describedby={describedBy}
            />
          )}
        </Field>
        <div className="catalog-form__grid">
          <Field id={idFor('price')} label="Precio (€)" error={errors.price}>{textInput('price', {inputMode: 'decimal'})}</Field>
          <Field
            id={idFor('durationMinutes')}
            label="Duración (minutos)"
            error={errors.durationMinutes}
            hint={`Entre 1 y ${SERVICE_MAX_DURATION}. Cada reserva dura exactamente este tiempo.`}
          >
            {textInput('durationMinutes', {inputMode: 'numeric'})}
          </Field>
        </div>
        {mode === 'edit' && service && Number(values.durationMinutes) !== service.duration_minutes && (
          <p className="catalog-note">Cambiar la duración no modifica las reservas existentes; solo se aplica a las nuevas.</p>
        )}

        <label className="client-form__check" htmlFor={idFor('isActive')}>
          <input id={idFor('isActive')} type="checkbox" checked={values.isActive} onChange={(event) => updateField('isActive', event.target.checked)} />
          <span><strong>Servicio activo</strong><small>Los servicios inactivos no admiten nuevas reservas ni se muestran en móvil.</small></span>
        </label>

        <p className="catalog-note">Horarios y festivos no son configurables: la API aún no publica un contrato aprobado para ellos.</p>

        <footer className="client-form__actions">
          <button className="button button--secondary" type="button" onClick={onClose} disabled={busy}>Cancelar</button>
          <BusyButton className="button button--primary" type="submit" busy={busy} busyLabel="Guardando…">
            {mode === 'create' ? 'Crear servicio' : 'Guardar cambios'}
          </BusyButton>
        </footer>
      </form>
    </Drawer>
  )
}

type ServiceDetailDrawerProps = {
  state: DetailState
  undeletable: boolean
  onClose: () => void
  onRetry: () => void
  onRetryRelations: () => void
  onEdit: (service: Service) => void
  onAction: (kind: ActionKind, service: Service) => void
}

function ServiceDetailDrawer({state, undeletable, onClose, onRetry, onRetryRelations, onEdit, onAction}: ServiceDetailDrawerProps) {
  return (
    <Drawer id="service-detail" eyebrow="Ficha" title="Detalle del servicio" closeLabel="Cerrar ficha del servicio" onClose={onClose}>
      {state.status === 'loading' && <LoadingState title="Cargando ficha" description="Consultando el servicio y sus reservas." compact />}
      {state.status === 'error' && <ErrorState title="No se pudo abrir la ficha" description={state.message} onRetry={onRetry} />}
      {state.status === 'success' && (
        <div className="client-detail">
          <div className="client-detail__identity">
            <div>
              <h3>{state.service.name}</h3>
              <p>{state.service.description || 'Sin descripción'}</p>
              <ServiceBadges service={state.service} undeletable={undeletable} />
            </div>
          </div>

          {undeletable && (
            <p className="catalog-note catalog-note--locked" id="service-detail-locked">
              <strong>No eliminable.</strong> {deleteBlockedMessages.service}
            </p>
          )}

          <dl className="client-detail__data">
            <div><dt>Identificador</dt><dd>#{state.service.id}</dd></div>
            <div><dt>Precio</dt><dd>{euro.format(state.service.price)}</dd></div>
            <div><dt>Duración</dt><dd>{formatDuration(state.service.duration_minutes)}</dd></div>
            <div><dt>Estado</dt><dd>{state.service.is_active ? 'Activo' : 'Inactivo'}</dd></div>
          </dl>

          <section className="client-relations" aria-labelledby="service-reservations-title">
            <div className="client-relations__heading">
              <div><h3 id="service-reservations-title">Reservas asociadas</h3><p>Relación disponible mediante `service_id`.</p></div>
              <span>{state.reservations?.length ?? '—'}</span>
            </div>
            {state.relationsError && (
              <div className="inline-error" role="alert">
                <p>{state.relationsError}</p>
                <button type="button" onClick={onRetryRelations}>Reintentar relaciones</button>
              </div>
            )}
            {state.reservations && state.reservations.length === 0 && <p className="client-relations__empty">Este servicio no tiene reservas; se puede eliminar.</p>}
            {state.reservations && state.reservations.length > 0 && (
              <ul className="reservation-list">
                {state.reservations.slice(0, 5).map((reservation, index) => (
                  <li key={reservation.id ?? `${reservation.reservation_date}-${reservation.starts_at}-${index}`}>
                    <div><strong>{formatDate(reservation.reservation_date)}</strong><span>{reservation.starts_at}–{reservation.ends_at}</span></div>
                    <div><span>Cliente #{reservation.client_id}</span><span>{statusLabels[reservation.status]}</span></div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <footer className="client-detail__actions">
            <button
              className="button button--secondary"
              type="button"
              onClick={() => onAction('delete', state.service)}
              aria-describedby={undeletable ? 'service-detail-locked' : undefined}
            >
              Eliminar
            </button>
            <button className="button button--secondary" type="button" onClick={() => onAction(state.service.is_active ? 'deactivate' : 'activate', state.service)}>
              {state.service.is_active ? 'Desactivar' : 'Reactivar'}
            </button>
            <button className="button button--primary" type="button" onClick={() => onEdit(state.service)}>Editar servicio</button>
          </footer>
        </div>
      )}
    </Drawer>
  )
}

function actionDialogCopy(action: ActionState, undeletable: boolean, relationsKnown: boolean): {title: string; description: string} {
  const {service} = action
  if (action.kind === 'delete' && undeletable) {
    return {
      title: `No se puede eliminar ${service.name}`,
      description: service.is_active
        ? deleteBlockedMessages.service
        : `${deleteBlockedMessages.service} Ya está desactivado, así que no admite nuevas reservas.`,
    }
  }
  if (action.kind === 'delete') {
    return {
      title: `Eliminar ${service.name}`,
      description: relationsKnown
        ? 'No tiene reservas asociadas y se eliminará definitivamente del catálogo.'
        : 'Se eliminará definitivamente. No se pudieron comprobar sus reservas: si tiene alguna, la API rechazará la eliminación y podrás desactivarlo.',
    }
  }
  if (action.kind === 'deactivate') {
    return {
      title: `Desactivar ${service.name}`,
      description: 'No admitirá nuevas reservas ni se mostrará en móvil. Las reservas existentes se conservan y se pueden seguir gestionando.',
    }
  }
  return {title: `Reactivar ${service.name}`, description: 'Volverá a mostrarse en móvil y a admitir nuevas reservas.'}
}

export function ServicesPage({query, onQueryChange}: ServicesPageProps) {
  const [collection, setCollection] = useState<CollectionState>({status: 'loading'})
  const [relations, setRelations] = useState<RelationsState>({counts: null})
  const [conflicted, setConflicted] = useState<Set<number>>(() => new Set())
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [sort, setSort] = useState<ServiceSort>('name-asc')
  const [panel, setPanel] = useState<PanelState>(null)
  const [detail, setDetail] = useState<DetailState>({status: 'loading'})
  const [action, setAction] = useState<ActionState | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const newButtonRef = useRef<HTMLButtonElement>(null)
  const detailRequest = useRef(0)

  const loadRelations = useCallback(async () => {
    const result = await window.desktopApi.reservations.list()
    setRelations(result.ok
      ? {counts: countReservations(result.data)}
      : {counts: null, error: catalogErrorMessage(result.error, 'service', 'relations')})
  }, [])

  const refresh = useCallback(async () => {
    setCollection({status: 'loading'})
    const [servicesResult] = await Promise.all([window.desktopApi.services.list(), loadRelations()])
    setCollection(servicesResult.ok
      ? {status: 'success', services: servicesResult.data}
      : {status: 'error', message: catalogErrorMessage(servicesResult.error, 'service', 'list')})
  }, [loadRelations])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const isUndeletable = useCallback(
    (serviceId: number) => conflicted.has(serviceId) || (relations.counts?.get(serviceId) ?? 0) > 0,
    [conflicted, relations.counts],
  )

  const allServices = useMemo(() => collection.status === 'success' ? collection.services : [], [collection])
  const visibleServices = useMemo(
    () => filterAndSortServices(allServices, query, statusFilter, sort),
    [allServices, query, sort, statusFilter],
  )

  function upsertService(service: Service) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', services: [...current.services.filter((item) => item.id !== service.id), service]}
      : {status: 'success', services: [service]})
    setDetail((current) => current.status === 'success' && current.service.id === service.id ? {...current, service} : current)
  }

  function dropService(serviceId: number) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', services: current.services.filter((item) => item.id !== serviceId)}
      : current)
  }

  const applyServiceReservations = useCallback((serviceId: number, reservations: Reservation[]) => {
    setRelations((current) => {
      if (!current.counts) return current
      const counts = new Map(current.counts)
      counts.set(serviceId, reservations.length)
      return {...current, counts}
    })
  }, [])

  const loadDetail = useCallback(async (serviceId: number) => {
    const requestId = ++detailRequest.current
    setDetail({status: 'loading'})
    const [serviceResult, reservationsResult] = await Promise.all([
      window.desktopApi.services.get(serviceId),
      window.desktopApi.reservations.list(),
    ])
    if (detailRequest.current !== requestId) return
    if (!serviceResult.ok) {
      setDetail({status: 'error', message: catalogErrorMessage(serviceResult.error, 'service', 'detail')})
      return
    }
    const reservations = reservationsResult.ok
      ? reservationsResult.data.filter((reservation) => reservation.service_id === serviceId)
      : null
    if (reservations) applyServiceReservations(serviceId, reservations)
    setCollection((current) => current.status === 'success'
      ? {status: 'success', services: current.services.map((item) => item.id === serviceId ? serviceResult.data : item)}
      : current)
    setDetail({
      status: 'success',
      service: serviceResult.data,
      reservations,
      relationsError: reservationsResult.ok ? undefined : catalogErrorMessage(reservationsResult.error, 'service', 'relations'),
    })
  }, [applyServiceReservations])

  function openDetail(service: Service) {
    setPanel({type: 'detail', serviceId: service.id})
    void loadDetail(service.id)
  }

  function closePanel() {
    detailRequest.current += 1
    setPanel(null)
  }

  async function createService(input: ServiceInput): Promise<ApiResult<Service>> {
    const result = await window.desktopApi.services.create(input)
    if (result.ok) {
      upsertService(result.data)
      applyServiceReservations(result.data.id, [])
      setDetail({status: 'success', service: result.data, reservations: []})
      setPanel({type: 'detail', serviceId: result.data.id})
      setAnnouncement(`Servicio ${result.data.name} creado correctamente.`)
    }
    return result
  }

  async function updateService(input: ServiceInput): Promise<ApiResult<Service>> {
    if (panel?.type !== 'edit') {
      return {ok: false, error: {kind: 'invalid-request', message: 'No hay un servicio seleccionado para editar.'}}
    }
    const result = await window.desktopApi.services.update(panel.service.id, input)
    if (result.ok) {
      upsertService(result.data)
      setPanel({type: 'detail', serviceId: result.data.id})
      void loadDetail(result.data.id)
      setAnnouncement(`Cambios de ${result.data.name} guardados.`)
    }
    return result
  }

  function handleMissing(service: Service) {
    dropService(service.id)
    setAction(null)
    setPanel(null)
    setAnnouncement(`El servicio ${service.name} ya no existe; se ha retirado del listado.`)
    requestAnimationFrame(() => newButtonRef.current?.focus())
  }

  async function deactivate(service: Service) {
    setAction((current) => current && {...current, busy: true, error: undefined})
    const result = await window.desktopApi.services.deactivate(service.id)
    if (!result.ok) {
      if (result.error.status === 404) return handleMissing(service)
      setAction((current) => current && {...current, busy: false, error: catalogErrorMessage(result.error, 'service', 'deactivate')})
      return
    }
    upsertService(result.data)
    setAction(null)
    setAnnouncement(`Servicio ${result.data.name} desactivado; ya no admite nuevas reservas.`)
  }

  async function activate(service: Service) {
    setAction((current) => current && {...current, busy: true, error: undefined})
    // PUT replaces the whole record, so start from the server copy to avoid overwriting concurrent edits.
    const fresh = await window.desktopApi.services.get(service.id)
    const result = fresh.ok
      ? await window.desktopApi.services.update(service.id, serviceToInput(fresh.data, {is_active: true}))
      : fresh
    if (!result.ok) {
      if (result.error.status === 404) return handleMissing(service)
      setAction((current) => current && {...current, busy: false, error: catalogErrorMessage(result.error, 'service', 'activate')})
      return
    }
    upsertService(result.data)
    setAction(null)
    setAnnouncement(`Servicio ${result.data.name} reactivado.`)
  }

  async function deleteService(service: Service) {
    setAction((current) => current && {...current, busy: true, error: undefined})
    const result = await window.desktopApi.services.remove(service.id)
    if (!result.ok && result.error.status === 409) {
      setConflicted((current) => new Set(current).add(service.id))
      setAction((current) => current && {...current, busy: false})
      setAnnouncement(deleteBlockedMessages.service)
      return
    }
    if (!result.ok && result.error.status !== 404) {
      setAction((current) => current && {...current, busy: false, error: catalogErrorMessage(result.error, 'service', 'delete')})
      return
    }
    dropService(service.id)
    setAction(null)
    setPanel(null)
    setAnnouncement(result.ok ? `Servicio ${service.name} eliminado.` : `El servicio ${service.name} ya había sido eliminado por otra sesión.`)
    requestAnimationFrame(() => newButtonRef.current?.focus())
  }

  function dialogActions(current: ActionState): ConfirmAction[] {
    const {service} = current
    const blocked = isUndeletable(service.id)
    const deactivateAction: ConfirmAction = {
      label: current.kind === 'delete' ? 'Desactivar en su lugar' : 'Desactivar servicio',
      busyLabel: 'Desactivando…',
      tone: current.kind === 'delete' && !blocked ? 'secondary' : 'primary',
      onClick: () => void deactivate(service),
    }
    if (current.kind === 'deactivate') return [deactivateAction]
    if (current.kind === 'activate') {
      return [{label: 'Reactivar servicio', busyLabel: 'Reactivando…', tone: 'primary', onClick: () => void activate(service)}]
    }
    const actions: ConfirmAction[] = service.is_active ? [deactivateAction] : []
    if (!blocked) {
      actions.push({label: 'Eliminar definitivamente', busyLabel: 'Eliminando…', tone: 'primary', onClick: () => void deleteService(service)})
    }
    return actions
  }

  function clearFilters() {
    onQueryChange('')
    setStatusFilter('all')
    setSort('name-asc')
  }

  const activeCount = allServices.filter((service) => service.is_active).length

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <header className="page-heading clients-heading">
        <div>
          <p className="eyebrow">Gestión</p>
          <h1 tabIndex={-1}>Servicios</h1>
          <p>Catálogo de servicios reservables, precios y duración.</p>
        </div>
        <div className="page-heading__actions">
          <button className="button button--secondary" type="button" onClick={() => void refresh()} disabled={collection.status === 'loading'}>Actualizar</button>
          <button className="button button--primary" type="button" onClick={() => setPanel({type: 'create'})} ref={newButtonRef}>
            <span aria-hidden="true">＋</span> Nuevo servicio
          </button>
        </div>
      </header>

      {collection.status === 'loading' && <LoadingState title="Cargando servicios" description="Consultando el catálogo y sus reservas." />}
      {collection.status === 'error' && <ErrorState title="No se pudieron cargar los servicios" description={collection.message} onRetry={() => void refresh()} />}
      {collection.status === 'success' && collection.services.length === 0 && (
        <EmptyState title="Todavía no hay servicios" description="Crea el primer servicio para que los clientes puedan reservarlo." />
      )}
      {collection.status === 'success' && collection.services.length > 0 && (
        <SuccessState announcement={`${visibleServices.length} servicios visibles.`}>
          {relations.error && (
            <div className="inline-error catalog-banner" role="alert">
              <p>No se pudo comprobar qué servicios tienen reservas. La API seguirá validando cada eliminación. {relations.error}</p>
              <button type="button" onClick={() => void loadRelations()}>Reintentar comprobación</button>
            </div>
          )}
          <section className="content-card clients-card" aria-labelledby="services-list-title">
            <div className="clients-toolbar">
              <div>
                <h2 id="services-list-title">Catálogo de servicios</h2>
                <p>{collection.services.length} registrados · {activeCount} activos</p>
              </div>
              <div className="clients-toolbar__controls">
                <label className="clients-search" htmlFor="services-search">
                  <img src={searchIcon} alt="" width="18" height="18" />
                  <span className="sr-only">Buscar servicios</span>
                  <input id="services-search" type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Nombre, descripción o ID…" />
                </label>
                <label><span>Estado</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}><option value="all">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select></label>
                <label><span>Orden</span><select value={sort} onChange={(event) => setSort(event.target.value as ServiceSort)}><option value="name-asc">Nombre A–Z</option><option value="name-desc">Nombre Z–A</option><option value="price-asc">Precio ascendente</option><option value="price-desc">Precio descendente</option><option value="duration-asc">Duración</option><option value="newest">Más recientes</option></select></label>
              </div>
            </div>

            {visibleServices.length === 0 ? (
              <div className="clients-no-results"><h3>Sin coincidencias</h3><p>Ajusta la búsqueda, el estado o el orden.</p><button className="button button--secondary" type="button" onClick={clearFilters}>Limpiar filtros</button></div>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table clients-table">
                  <thead><tr><th scope="col">Servicio</th><th scope="col">Duración</th><th scope="col">Precio</th><th scope="col">Reservas</th><th scope="col">Estado</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
                  <tbody>
                    {visibleServices.map((service) => (
                      <tr key={service.id} className={service.is_active ? undefined : 'catalog-row--inactive'}>
                        <th scope="row">
                          <button className="client-name" type="button" onClick={() => openDetail(service)}>
                            <span><strong>{service.name}</strong><small>{service.description || 'Sin descripción'} · #{service.id}</small></span>
                          </button>
                        </th>
                        <td>{formatDuration(service.duration_minutes)}</td>
                        <td>{euro.format(service.price)}</td>
                        <td>{relations.counts ? (relations.counts.get(service.id) ?? 0) : <span title="No se pudieron consultar las reservas">—</span>}</td>
                        <td><ServiceBadges service={service} undeletable={isUndeletable(service.id)} /></td>
                        <td className="clients-table__actions">
                          <button type="button" onClick={() => openDetail(service)} aria-label={`Ver ficha de ${service.name}`}>Ver ficha</button>
                          <button type="button" onClick={() => setPanel({type: 'edit', service})} aria-label={`Editar ${service.name}`}>Editar</button>
                          <button type="button" onClick={() => setAction({kind: service.is_active ? 'deactivate' : 'activate', service, busy: false})} aria-label={`${service.is_active ? 'Desactivar' : 'Reactivar'} ${service.name}`}>
                            {service.is_active ? 'Desactivar' : 'Reactivar'}
                          </button>
                          <button type="button" className="clients-table__delete" onClick={() => setAction({kind: 'delete', service, busy: false})} aria-label={`Eliminar ${service.name}`}>Eliminar</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </SuccessState>
      )}

      {panel?.type === 'create' && !action && <ServiceFormDrawer mode="create" onClose={closePanel} onSubmit={createService} />}
      {panel?.type === 'edit' && !action && <ServiceFormDrawer mode="edit" service={panel.service} onClose={closePanel} onSubmit={updateService} />}
      {panel?.type === 'detail' && !action && (
        <ServiceDetailDrawer
          state={detail}
          undeletable={isUndeletable(panel.serviceId)}
          onClose={closePanel}
          onRetry={() => void loadDetail(panel.serviceId)}
          onRetryRelations={() => void loadDetail(panel.serviceId)}
          onEdit={(service) => setPanel({type: 'edit', service})}
          onAction={(kind, service) => setAction({kind, service, busy: false})}
        />
      )}
      {action && (
        <ConfirmDialog
          id="service-action"
          {...actionDialogCopy(action, isUndeletable(action.service.id), relations.counts !== null)}
          busy={action.busy}
          error={action.error}
          cancelLabel={action.kind === 'delete' && isUndeletable(action.service.id) ? 'Cerrar' : 'Cancelar'}
          actions={dialogActions(action)}
          onCancel={() => setAction(null)}
        />
      )}
    </>
  )
}
