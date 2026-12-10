import {FormEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import type {ApiError, ApiResult, Client, Reservation, ReservationInput, ReservationStatus, Service} from '../contracts'
import {BusyButton, EmptyState, ErrorState, LoadingState, SuccessState} from '../components/StateViews'
import searchIcon from '../assets/figma/icon-6.svg'
import {Badge, ConfirmDialog, Drawer, Field, FormAlert, type BadgeTone, type ConfirmAction} from './CatalogUi'
import {euro} from './catalog-utils'
import {
  AGENDA_HOURS,
  activeStatuses,
  allowedTransitions,
  canEditReservation,
  canRetryReservation,
  endTimeFor,
  filterReservations,
  formatLongDate,
  groupByHour,
  initialReservationFormValues,
  loadAgendaPreferences,
  reservationErrorMessage,
  reservationToInput,
  saveAgendaPreferences,
  shiftIsoDate,
  shortTime,
  statusLabels,
  toIsoDate,
  toReservationInput,
  validateReservationForm,
  type AgendaView,
  type ReservationFormErrors,
  type ReservationFormValues,
  type StatusFilterValue,
  type Transition,
} from './reservation-utils'

type ReservationsPageProps = {
  query: string
  onQueryChange: (value: string) => void
}

type CollectionState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; reservations: Reservation[]}

type LookupState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; clients: Client[]; services: Service[]}

type DetailState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; reservation: Reservation}

type PanelState =
  | {type: 'create'}
  | {type: 'detail'; reservationId: number}
  | {type: 'edit'; reservation: Reservation}
  | null

type ActionState =
  | {kind: 'transition'; transition: Transition; reservation: Reservation; busy: boolean; error?: string}
  | {kind: 'delete'; reservation: Reservation; busy: boolean; error?: string}

type FormMode = 'create' | 'edit'

const statusTones: Record<ReservationStatus, BadgeTone> = {
  PENDING: 'inactive',
  CONFIRMED: 'active',
  CANCELLED: 'danger',
  COMPLETED: 'neutral',
}

function StatusBadge({status}: {status: ReservationStatus}) {
  return <Badge tone={statusTones[status]}>{statusLabels[status]}</Badge>
}

function slotLabel(reservation: Reservation): string {
  return `${shortTime(reservation.starts_at)}–${shortTime(reservation.ends_at)}`
}

type Lookups = {
  clientName: (id: number) => string
  serviceName: (id: number) => string
  client: (id: number) => Client | undefined
  service: (id: number) => Service | undefined
}

type ReservationFormDrawerProps = {
  mode: FormMode
  reservation?: Reservation
  defaultDate: string
  clients: Client[]
  services: Service[]
  onClose: () => void
  onSubmit: (input: ReservationInput) => Promise<ApiResult<Reservation>>
  onLoadBusySlots: (date: string) => Promise<ApiResult<Reservation[]>>
}

function ReservationFormDrawer({mode, reservation, defaultDate, clients, services, onClose, onSubmit, onLoadBusySlots}: ReservationFormDrawerProps) {
  const [values, setValues] = useState<ReservationFormValues>(() => initialReservationFormValues(reservation, defaultDate))
  const [errors, setErrors] = useState<ReservationFormErrors>({})
  const [serverError, setServerError] = useState<ApiError | null>(null)
  const [busySlots, setBusySlots] = useState<{date: string; reservations: Reservation[]} | null>(null)
  const [busy, setBusy] = useState(false)
  const title = mode === 'create' ? 'Nueva reserva' : 'Editar o reasignar reserva'
  const idFor = (field: keyof ReservationFormValues) => `reservation-${mode}-${field}`
  const service = services.find((item) => String(item.id) === values.serviceId)
  const endsAt = service ? endTimeFor(values.startsAt, service.duration_minutes) : null
  const selectableServices = services.filter((item) => item.is_active || item.id === reservation?.service_id)
  const selectableClients = clients.filter((item) => item.is_active || item.id === reservation?.client_id)

  function updateField<K extends keyof ReservationFormValues>(field: K, value: ReservationFormValues[K]) {
    setValues((current) => ({...current, [field]: value}))
    setErrors((current) => ({...current, [field]: undefined}))
    setServerError(null)
    if (field === 'date') setBusySlots(null)
  }

  async function showBusySlots(date: string) {
    const result = await onLoadBusySlots(date)
    if (!result.ok) return
    setBusySlots({
      date,
      reservations: result.data.filter((item) => activeStatuses.includes(item.status) && item.id !== reservation?.id),
    })
  }

  async function submit() {
    if (busy) return
    const nextErrors = validateReservationForm(values, service, reservation)
    setErrors(nextErrors)
    const firstInvalid = Object.keys(nextErrors)[0] as keyof ReservationFormValues | undefined
    if (firstInvalid || !service) {
      if (firstInvalid) document.getElementById(idFor(firstInvalid))?.focus()
      return
    }
    setBusy(true)
    setServerError(null)
    const result = await onSubmit(toReservationInput(values, service))
    if (result.ok) return
    setServerError(result.error)
    setBusy(false)
    if (result.error.status === 409) {
      document.getElementById(idFor('startsAt'))?.focus()
      void showBusySlots(values.date)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submit()
  }

  const statusOptions: ReservationStatus[] = activeStatuses

  return (
    <Drawer
      id={`reservation-${mode}`}
      eyebrow="Reservas"
      title={title}
      subtitle={mode === 'create' ? 'Agenda un servicio para un cliente.' : 'Cambia cliente, servicio, fecha, hora o notas.'}
      closeLabel={`Cerrar ${title.toLocaleLowerCase('es')}`}
      busy={busy}
      onClose={onClose}
    >
      <form className="client-form catalog-form" onSubmit={handleSubmit} aria-busy={busy} noValidate>
        {serverError && (
          <FormAlert
            title={serverError.status === 409 ? 'Franja no disponible' : 'No se pudo guardar'}
            message={reservationErrorMessage(serverError, mode === 'create' ? 'create' : 'update')}
            onRetry={canRetryReservation(serverError) ? () => void submit() : undefined}
            retryLabel="Reintentar envío"
          />
        )}

        <Field id={idFor('clientId')} label="Cliente" error={errors.clientId}>
          {(describedBy) => (
            <select id={idFor('clientId')} value={values.clientId} onChange={(event) => updateField('clientId', event.target.value)} aria-invalid={Boolean(errors.clientId)} aria-describedby={describedBy}>
              <option value="">Selecciona un cliente</option>
              {selectableClients.map((client) => <option key={client.id} value={client.id}>{client.name} · {client.email}</option>)}
            </select>
          )}
        </Field>

        <Field id={idFor('serviceId')} label="Servicio" error={errors.serviceId} hint={service ? `Duración ${service.duration_minutes} min · ${euro.format(service.price)}` : undefined}>
          {(describedBy) => (
            <select id={idFor('serviceId')} value={values.serviceId} onChange={(event) => updateField('serviceId', event.target.value)} aria-invalid={Boolean(errors.serviceId)} aria-describedby={describedBy}>
              <option value="">Selecciona un servicio</option>
              {selectableServices.map((item) => (
                <option key={item.id} value={item.id}>{item.name}{item.is_active ? '' : ' (inactivo)'}</option>
              ))}
            </select>
          )}
        </Field>

        <div className="catalog-form__grid">
          <Field id={idFor('date')} label="Fecha" error={errors.date} hint="De lunes a sábado.">
            {(describedBy) => (
              <input id={idFor('date')} type="date" value={values.date} onChange={(event) => updateField('date', event.target.value)} aria-invalid={Boolean(errors.date)} aria-describedby={describedBy} />
            )}
          </Field>
          <Field
            id={idFor('startsAt')}
            label="Hora de inicio"
            error={errors.startsAt}
            hint={endsAt ? `Termina a las ${endsAt}. Horario de 10:00 a 20:00.` : 'Horario de 10:00 a 20:00.'}
          >
            {(describedBy) => (
              <input id={idFor('startsAt')} type="time" step={300} min="10:00" max="20:00" value={values.startsAt} onChange={(event) => updateField('startsAt', event.target.value)} aria-invalid={Boolean(errors.startsAt) || serverError?.status === 409} aria-describedby={describedBy} />
            )}
          </Field>
        </div>

        {busySlots && (
          <section className="catalog-note" aria-labelledby={`reservation-${mode}-busy-title`}>
            <strong id={`reservation-${mode}-busy-title`}>Franjas ocupadas el {formatLongDate(busySlots.date)}</strong>
            {busySlots.reservations.length === 0
              ? <p>Ya no hay reservas activas ese día; vuelve a intentarlo.</p>
              : <ul className="busy-slots">{busySlots.reservations.map((item) => <li key={item.id}>{slotLabel(item)}</li>)}</ul>}
          </section>
        )}

        <Field id={idFor('status')} label="Estado">
          {(describedBy) => (
            <select id={idFor('status')} value={values.status} onChange={(event) => updateField('status', event.target.value as ReservationStatus)} aria-describedby={describedBy}>
              {statusOptions.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
            </select>
          )}
        </Field>

        <Field id={idFor('notes')} label="Notas" optional>
          {(describedBy) => (
            <textarea id={idFor('notes')} rows={3} value={values.notes} onChange={(event) => updateField('notes', event.target.value)} aria-describedby={describedBy} />
          )}
        </Field>

        <p className="catalog-note">La API no publica disponibilidad: la franja se confirma al guardar y un solape devuelve un conflicto.</p>

        <footer className="client-form__actions">
          <button className="button button--secondary" type="button" onClick={onClose} disabled={busy}>Cancelar</button>
          <BusyButton className="button button--primary" type="submit" busy={busy} busyLabel="Guardando…">
            {mode === 'create' ? 'Crear reserva' : 'Guardar cambios'}
          </BusyButton>
        </footer>
      </form>
    </Drawer>
  )
}

type ReservationDetailDrawerProps = {
  state: DetailState
  lookups: Lookups
  onClose: () => void
  onRetry: () => void
  onEdit: (reservation: Reservation) => void
  onTransition: (reservation: Reservation, transition: Transition) => void
  onDelete: (reservation: Reservation) => void
}

function ReservationDetailDrawer({state, lookups, onClose, onRetry, onEdit, onTransition, onDelete}: ReservationDetailDrawerProps) {
  return (
    <Drawer id="reservation-detail" eyebrow="Ficha" title="Detalle de la reserva" closeLabel="Cerrar ficha de la reserva" onClose={onClose}>
      {state.status === 'loading' && <LoadingState title="Cargando reserva" description="Consultando la reserva en la API." compact />}
      {state.status === 'error' && <ErrorState title="No se pudo abrir la reserva" description={state.message} onRetry={onRetry} />}
      {state.status === 'success' && (() => {
        const {reservation} = state
        const client = lookups.client(reservation.client_id)
        const service = lookups.service(reservation.service_id)
        const transitions = allowedTransitions(reservation.status)
        return (
          <div className="client-detail">
            <div className="client-detail__identity">
              <div>
                <h3>{lookups.serviceName(reservation.service_id)}</h3>
                <p>{formatLongDate(reservation.reservation_date)} · {slotLabel(reservation)}</p>
                <StatusBadge status={reservation.status} />
              </div>
            </div>

            <dl className="client-detail__data">
              <div><dt>Reserva</dt><dd>#{reservation.id}</dd></div>
              <div><dt>Estado</dt><dd>{statusLabels[reservation.status]}</dd></div>
              <div><dt>Cliente</dt><dd>{lookups.clientName(reservation.client_id)}{client && <small>{client.email}{client.phone ? ` · ${client.phone}` : ''}</small>}</dd></div>
              <div><dt>Servicio</dt><dd>{lookups.serviceName(reservation.service_id)}{service && <small>{service.duration_minutes} min · {euro.format(service.price)}</small>}</dd></div>
              <div><dt>Fecha</dt><dd>{formatLongDate(reservation.reservation_date)}</dd></div>
              <div><dt>Franja</dt><dd>{slotLabel(reservation)}</dd></div>
            </dl>
            <div>
              <h4 className="detail-subtitle">Notas</h4>
              <p className="catalog-description">{reservation.notes || 'Sin notas.'}</p>
            </div>
            {!canEditReservation(reservation.status) && (
              <p className="catalog-note">Las reservas {statusLabels[reservation.status].toLocaleLowerCase('es')}s son definitivas: no se pueden editar, reasignar ni cambiar de estado.</p>
            )}

            <footer className="client-detail__actions">
              <button className="button button--secondary" type="button" onClick={() => onDelete(reservation)}>Eliminar</button>
              {transitions.map((transition) => (
                <button key={transition.to} className="button button--secondary" type="button" onClick={() => onTransition(reservation, transition)}>{transition.label}</button>
              ))}
              {canEditReservation(reservation.status) && (
                <button className="button button--primary" type="button" onClick={() => onEdit(reservation)}>Editar o reasignar</button>
              )}
            </footer>
          </div>
        )
      })()}
    </Drawer>
  )
}

function AgendaView({reservations, lookups, onOpen}: {reservations: Reservation[]; lookups: Lookups; onOpen: (reservation: Reservation) => void}) {
  const groups = groupByHour(reservations)
  return (
    <ol className="agenda" aria-label="Agenda por horas">
      {[...groups.entries()].map(([hour, items]) => (
        <li key={hour} className={`agenda__hour${AGENDA_HOURS.includes(hour) ? '' : ' agenda__hour--outside'}`}>
          <span className="agenda__time">{String(hour).padStart(2, '0')}:00</span>
          {items.length === 0
            ? <span className="agenda__empty">Sin reservas</span>
            : (
              <ul className="agenda__items">
                {items.map((reservation) => (
                  <li key={reservation.id}>
                    <button className={`agenda-card agenda-card--${reservation.status.toLowerCase()}`} type="button" onClick={() => onOpen(reservation)}>
                      <span className="agenda-card__slot">{slotLabel(reservation)}</span>
                      <span className="agenda-card__main">
                        <strong>{lookups.serviceName(reservation.service_id)}</strong>
                        <small>{lookups.clientName(reservation.client_id)}{reservation.notes ? ` · ${reservation.notes}` : ''}</small>
                      </span>
                      <StatusBadge status={reservation.status} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </li>
      ))}
    </ol>
  )
}

function ListView({reservations, lookups, onOpen}: {reservations: Reservation[]; lookups: Lookups; onOpen: (reservation: Reservation) => void}) {
  return (
    <div className="data-table-wrap">
      <table className="data-table clients-table">
        <thead><tr><th scope="col">Franja</th><th scope="col">Cliente</th><th scope="col">Servicio</th><th scope="col">Estado</th><th scope="col">Notas</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
        <tbody>
          {reservations.map((reservation) => (
            <tr key={reservation.id} className={activeStatuses.includes(reservation.status) ? undefined : 'catalog-row--inactive'}>
              <th scope="row">{slotLabel(reservation)}</th>
              <td>{lookups.clientName(reservation.client_id)}</td>
              <td>{lookups.serviceName(reservation.service_id)}</td>
              <td><StatusBadge status={reservation.status} /></td>
              <td className="reservation-notes">{reservation.notes || '—'}</td>
              <td className="clients-table__actions">
                <button type="button" onClick={() => onOpen(reservation)} aria-label={`Ver reserva de ${lookups.clientName(reservation.client_id)} a las ${shortTime(reservation.starts_at)}`}>Ver ficha</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ReservationsPage({query, onQueryChange}: ReservationsPageProps) {
  const today = toIsoDate(new Date())
  const [preferences, setPreferences] = useState(() => loadAgendaPreferences(today))
  const {date, view, clientId} = preferences
  const [collection, setCollection] = useState<CollectionState>({status: 'loading'})
  const [lookup, setLookup] = useState<LookupState>({status: 'loading'})
  const [serviceFilter, setServiceFilter] = useState<number | null>(null)
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all')
  const [panel, setPanel] = useState<PanelState>(null)
  const [detail, setDetail] = useState<DetailState>({status: 'loading'})
  const [action, setAction] = useState<ActionState | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const newButtonRef = useRef<HTMLButtonElement>(null)
  const listRequest = useRef(0)
  const detailRequest = useRef(0)

  const updatePreferences = useCallback((changes: Partial<typeof preferences>) => {
    setPreferences((current) => {
      const next = {...current, ...changes}
      saveAgendaPreferences(next)
      return next
    })
  }, [])

  const loadLookups = useCallback(async () => {
    setLookup({status: 'loading'})
    const [clientsResult, servicesResult] = await Promise.all([window.desktopApi.clients.list(), window.desktopApi.services.list()])
    if (!clientsResult.ok || !servicesResult.ok) {
      const error = !clientsResult.ok ? clientsResult.error : (servicesResult as {ok: false; error: ApiError}).error
      setLookup({status: 'error', message: reservationErrorMessage(error, 'list')})
      return
    }
    setLookup({status: 'success', clients: clientsResult.data, services: servicesResult.data})
  }, [])

  const refresh = useCallback(async () => {
    const requestId = ++listRequest.current
    setCollection({status: 'loading'})
    const result = await window.desktopApi.reservations.list(clientId === null ? {date} : {date, clientId})
    if (listRequest.current !== requestId) return
    setCollection(result.ok
      ? {status: 'success', reservations: result.data}
      : {status: 'error', message: reservationErrorMessage(result.error, 'list')})
  }, [clientId, date])

  useEffect(() => {
    void loadLookups()
  }, [loadLookups])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const lookups = useMemo<Lookups>(() => {
    const clients = new Map(lookup.status === 'success' ? lookup.clients.map((client) => [client.id, client]) : [])
    const services = new Map(lookup.status === 'success' ? lookup.services.map((service) => [service.id, service]) : [])
    return {
      client: (id) => clients.get(id),
      service: (id) => services.get(id),
      clientName: (id) => clients.get(id)?.name ?? `Cliente #${id}`,
      serviceName: (id) => services.get(id)?.name ?? `Servicio #${id}`,
    }
  }, [lookup])

  const visibleReservations = useMemo(() => {
    if (collection.status !== 'success') return []
    const needle = query.trim().toLocaleLowerCase('es')
    return filterReservations(collection.reservations, serviceFilter, statusFilter).filter((reservation) => !needle ||
      [lookups.clientName(reservation.client_id), lookups.serviceName(reservation.service_id), reservation.notes ?? '', String(reservation.id)]
        .join(' ').toLocaleLowerCase('es').includes(needle))
  }, [collection, lookups, query, serviceFilter, statusFilter])

  function matchesScope(reservation: Reservation): boolean {
    return reservation.reservation_date === date && (clientId === null || reservation.client_id === clientId)
  }

  function applyReservation(reservation: Reservation) {
    setCollection((current) => {
      if (current.status !== 'success') return current
      const others = current.reservations.filter((item) => item.id !== reservation.id)
      return {status: 'success', reservations: matchesScope(reservation) ? [...others, reservation] : others}
    })
    setDetail((current) => current.status === 'success' && current.reservation.id === reservation.id ? {status: 'success', reservation} : current)
  }

  function dropReservation(reservationId: number) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', reservations: current.reservations.filter((item) => item.id !== reservationId)}
      : current)
  }

  function describeOutOfScope(reservation: Reservation): string {
    return matchesScope(reservation) ? '' : ` Ahora está el ${formatLongDate(reservation.reservation_date)}, fuera de la vista actual.`
  }

  const loadDetail = useCallback(async (reservationId: number) => {
    const requestId = ++detailRequest.current
    setDetail({status: 'loading'})
    const result = await window.desktopApi.reservations.get(reservationId)
    if (detailRequest.current !== requestId) return
    setDetail(result.ok
      ? {status: 'success', reservation: result.data}
      : {status: 'error', message: reservationErrorMessage(result.error, 'detail')})
  }, [])

  function openDetail(reservation: Reservation) {
    setPanel({type: 'detail', reservationId: reservation.id})
    void loadDetail(reservation.id)
  }

  function closePanel() {
    detailRequest.current += 1
    setPanel(null)
  }

  async function createReservation(input: ReservationInput): Promise<ApiResult<Reservation>> {
    const result = await window.desktopApi.reservations.create(input)
    if (result.ok) {
      applyReservation(result.data)
      setDetail({status: 'success', reservation: result.data})
      setPanel({type: 'detail', reservationId: result.data.id})
      setAnnouncement(`Reserva creada para las ${shortTime(result.data.starts_at)}.${describeOutOfScope(result.data)}`)
    }
    return result
  }

  async function updateReservation(input: ReservationInput): Promise<ApiResult<Reservation>> {
    if (panel?.type !== 'edit') {
      return {ok: false, error: {kind: 'invalid-request', message: 'No hay una reserva seleccionada para editar.'}}
    }
    const result = await window.desktopApi.reservations.update(panel.reservation.id, input)
    if (result.ok) {
      applyReservation(result.data)
      setDetail({status: 'success', reservation: result.data})
      setPanel({type: 'detail', reservationId: result.data.id})
      setAnnouncement(`Cambios de la reserva #${result.data.id} guardados.${describeOutOfScope(result.data)}`)
    }
    return result
  }

  function handleMissing(reservation: Reservation) {
    dropReservation(reservation.id)
    setAction(null)
    setPanel(null)
    setAnnouncement(`La reserva #${reservation.id} ya no existe; se ha retirado de la agenda.`)
    requestAnimationFrame(() => newButtonRef.current?.focus())
  }

  async function runTransition(reservation: Reservation, transition: Transition) {
    setAction((current) => current && {...current, busy: true, error: undefined})
    // PUT replaces the reservation, so the status change starts from the current server copy.
    const fresh = await window.desktopApi.reservations.get(reservation.id)
    if (fresh.ok && !allowedTransitions(fresh.data.status).some((item) => item.to === transition.to)) {
      applyReservation(fresh.data)
      setAction((current) => current && {...current, busy: false, error: `La reserva ya está ${statusLabels[fresh.data.status].toLocaleLowerCase('es')} y no admite este cambio.`})
      return
    }
    const result = fresh.ok
      ? await window.desktopApi.reservations.update(reservation.id, reservationToInput(fresh.data, {status: transition.to}))
      : fresh
    if (!result.ok) {
      if (result.error.status === 404) return handleMissing(reservation)
      setAction((current) => current && {...current, busy: false, error: reservationErrorMessage(result.error, 'transition')})
      return
    }
    applyReservation(result.data)
    setAction(null)
    setAnnouncement(`Reserva #${result.data.id}: ${statusLabels[result.data.status].toLocaleLowerCase('es')}.`)
  }

  async function deleteReservation(reservation: Reservation) {
    setAction((current) => current && {...current, busy: true, error: undefined})
    const result = await window.desktopApi.reservations.remove(reservation.id)
    if (!result.ok && result.error.status !== 404) {
      setAction((current) => current && {...current, busy: false, error: reservationErrorMessage(result.error, 'delete')})
      return
    }
    dropReservation(reservation.id)
    setAction(null)
    setPanel(null)
    setAnnouncement(result.ok ? `Reserva #${reservation.id} eliminada.` : `La reserva #${reservation.id} ya había sido eliminada por otra sesión.`)
    requestAnimationFrame(() => newButtonRef.current?.focus())
  }

  function dialogProps(current: ActionState): {title: string; description: string; actions: ConfirmAction[]} {
    const who = `${lookups.clientName(current.reservation.client_id)} · ${slotLabel(current.reservation)}`
    if (current.kind === 'delete') {
      return {
        title: `Eliminar la reserva #${current.reservation.id}`,
        description: `${who}. Se borrará definitivamente y desaparecerá del historial del cliente. Para conservar el historial, cancélala en su lugar.`,
        actions: [{label: 'Eliminar definitivamente', busyLabel: 'Eliminando…', tone: 'primary', onClick: () => void deleteReservation(current.reservation)}],
      }
    }
    return {
      title: `${current.transition.label} · reserva #${current.reservation.id}`,
      description: `${who}. ${current.transition.description}`,
      actions: [{label: current.transition.label, busyLabel: current.transition.busyLabel, tone: 'primary', onClick: () => void runTransition(current.reservation, current.transition)}],
    }
  }

  const loadBusySlots = useCallback((slotDate: string) => window.desktopApi.reservations.list({date: slotDate}), [])

  function clearFilters() {
    onQueryChange('')
    setServiceFilter(null)
    setStatusFilter('all')
    updatePreferences({clientId: null})
  }

  const clients = lookup.status === 'success' ? lookup.clients : []
  const services = lookup.status === 'success' ? lookup.services : []
  const activeCount = collection.status === 'success' ? collection.reservations.filter((item) => activeStatuses.includes(item.status)).length : 0
  const scopeLabel = `${formatLongDate(date)}${clientId === null ? '' : ` · ${lookups.clientName(clientId)}`}`

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <header className="page-heading clients-heading">
        <div>
          <p className="eyebrow">Gestión</p>
          <h1 tabIndex={-1}>Reservas</h1>
          <p>Agenda diaria de servicios: consulta, confirma, cancela y reasigna reservas.</p>
        </div>
        <div className="page-heading__actions">
          <button className="button button--secondary" type="button" onClick={() => void refresh()} disabled={collection.status === 'loading'}>Actualizar</button>
          <button className="button button--primary" type="button" onClick={() => setPanel({type: 'create'})} disabled={lookup.status !== 'success'} ref={newButtonRef}>
            <span aria-hidden="true">＋</span> Nueva reserva
          </button>
        </div>
      </header>

      <section className="content-card agenda-controls" aria-label="Fecha, vista y filtros">
        <div className="agenda-controls__date" role="group" aria-label="Día de la agenda">
          <button className="button button--secondary" type="button" onClick={() => updatePreferences({date: shiftIsoDate(date, -1)})} aria-label="Día anterior">‹</button>
          <label htmlFor="agenda-date" className="sr-only">Fecha</label>
          <input id="agenda-date" type="date" value={date} onChange={(event) => event.target.value && updatePreferences({date: event.target.value})} />
          <button className="button button--secondary" type="button" onClick={() => updatePreferences({date: shiftIsoDate(date, 1)})} aria-label="Día siguiente">›</button>
          <button className="button button--secondary" type="button" onClick={() => updatePreferences({date: today})} disabled={date === today}>Hoy</button>
        </div>
        <div className="view-toggle" role="group" aria-label="Vista">
          {(['agenda', 'list'] as AgendaView[]).map((item) => (
            <button key={item} type="button" aria-pressed={view === item} className={view === item ? 'view-toggle__active' : undefined} onClick={() => updatePreferences({view: item})}>
              {item === 'agenda' ? 'Agenda' : 'Listado'}
            </button>
          ))}
        </div>
        <div className="clients-toolbar__controls">
          <label className="clients-search" htmlFor="reservations-search">
            <img src={searchIcon} alt="" width="18" height="18" />
            <span className="sr-only">Buscar reservas</span>
            <input id="reservations-search" type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Cliente, servicio o notas…" />
          </label>
          <label><span>Cliente</span><select aria-label="Filtrar por cliente" value={clientId ?? ''} onChange={(event) => updatePreferences({clientId: event.target.value ? Number(event.target.value) : null})}><option value="">Todos</option>{clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}</select></label>
          <label><span>Servicio</span><select aria-label="Filtrar por servicio" value={serviceFilter ?? ''} onChange={(event) => setServiceFilter(event.target.value ? Number(event.target.value) : null)}><option value="">Todos</option>{services.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
          <label><span>Estado</span><select aria-label="Filtrar por estado" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilterValue)}><option value="all">Todos</option><option value="active">Activas</option>{(Object.keys(statusLabels) as ReservationStatus[]).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
        </div>
      </section>

      {lookup.status === 'error' && (
        <div className="inline-error catalog-banner" role="alert">
          <p>No se pudieron cargar clientes y servicios; se muestran sus identificadores y no se pueden crear reservas. {lookup.message}</p>
          <button type="button" onClick={() => void loadLookups()}>Reintentar</button>
        </div>
      )}

      {collection.status === 'loading' && <LoadingState title="Cargando la agenda" description={`Consultando las reservas del ${scopeLabel}.`} />}
      {collection.status === 'error' && <ErrorState title="No se pudo cargar la agenda" description={collection.message} onRetry={() => void refresh()} />}
      {collection.status === 'success' && collection.reservations.length === 0 && (
        <EmptyState title="No hay reservas" description={`La API no tiene reservas para ${scopeLabel}.`} />
      )}
      {collection.status === 'success' && collection.reservations.length > 0 && (
        <SuccessState announcement={`${visibleReservations.length} reservas visibles para ${scopeLabel}.`}>
          <section className="content-card clients-card" aria-labelledby="reservations-title">
            <div className="clients-toolbar">
              <div>
                <h2 id="reservations-title">{formatLongDate(date)}</h2>
                <p>{collection.reservations.length} reservas · {activeCount} activas{clientId === null ? '' : ` · ${lookups.clientName(clientId)}`}</p>
              </div>
            </div>
            {visibleReservations.length === 0 ? (
              <div className="clients-no-results"><h3>Sin coincidencias</h3><p>Ajusta la búsqueda, el cliente, el servicio o el estado.</p><button className="button button--secondary" type="button" onClick={clearFilters}>Limpiar filtros</button></div>
            ) : view === 'agenda'
              ? <AgendaView reservations={visibleReservations} lookups={lookups} onOpen={openDetail} />
              : <ListView reservations={visibleReservations} lookups={lookups} onOpen={openDetail} />}
          </section>
        </SuccessState>
      )}

      {(panel?.type === 'create' || panel?.type === 'edit') && !action && lookup.status === 'success' && (
        <ReservationFormDrawer
          mode={panel.type}
          reservation={panel.type === 'edit' ? panel.reservation : undefined}
          defaultDate={date}
          clients={lookup.clients}
          services={lookup.services}
          onClose={closePanel}
          onSubmit={panel.type === 'create' ? createReservation : updateReservation}
          onLoadBusySlots={loadBusySlots}
        />
      )}
      {panel?.type === 'detail' && !action && (
        <ReservationDetailDrawer
          state={detail}
          lookups={lookups}
          onClose={closePanel}
          onRetry={() => void loadDetail(panel.reservationId)}
          onEdit={(reservation) => setPanel({type: 'edit', reservation})}
          onTransition={(reservation, transition) => setAction({kind: 'transition', transition, reservation, busy: false})}
          onDelete={(reservation) => setAction({kind: 'delete', reservation, busy: false})}
        />
      )}
      {action && (
        <ConfirmDialog
          id="reservation-action"
          {...dialogProps(action)}
          busy={action.busy}
          error={action.error}
          cancelLabel="Volver"
          onCancel={() => setAction(null)}
        />
      )}
    </>
  )
}
