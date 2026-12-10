import {FormEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import type {
  ApiResult,
  Client,
  ClientCreateInput,
  ClientUpdateInput,
  Reservation,
} from '../contracts'
import {BusyButton, EmptyState, ErrorState, LoadingState, SuccessState} from '../components/StateViews'
import {useModalFocus} from '../hooks/useModalFocus'
import {statusLabels} from './reservation-utils'
import searchIcon from '../assets/figma/icon-6.svg'
import {
  clientErrorMessage,
  filterAndSortClients,
  initialClientFormValues,
  toClientCreateInput,
  toClientUpdateInput,
  validateClientForm,
  type ClientFilter,
  type ClientFormErrors,
  type ClientFormMode,
  type ClientFormValues,
  type ClientSort,
} from './client-utils'

type ClientsPageProps = {
  query: string
  onQueryChange: (value: string) => void
}

type CollectionState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; clients: Client[]}

type DetailState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; client: Client; reservations: Reservation[]; relationsError?: string}

type PanelState =
  | {type: 'create'}
  | {type: 'detail'; clientId: number}
  | {type: 'edit'; client: Client}
  | null

type DeleteState = {
  client: Client
  busy: boolean
  error?: string
}

function ClientAvatar({client, size = 'medium'}: {client: Client; size?: 'medium' | 'large'}) {
  const [failed, setFailed] = useState(false)
  const initial = client.name.trim().charAt(0).toLocaleUpperCase('es') || 'C'
  return (
    <span className={`client-avatar client-avatar--${size}`} aria-hidden="true">
      {client.avatar && !failed
        ? <img src={client.avatar} alt="" onError={() => setFailed(true)} />
        : initial}
    </span>
  )
}

function ClientStatus({active}: {active: boolean}) {
  return (
    <span className={`status-badge ${active ? 'status-badge--active' : 'status-badge--inactive'}`}>
      {active ? 'Activo' : 'Inactivo'}
    </span>
  )
}

function formatReservationDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('es-ES', {
    day: '2-digit', month: 'short', year: 'numeric',
  }).format(date)
}

type ClientFormDrawerProps = {
  mode: ClientFormMode
  client?: Client
  onClose: () => void
  onSubmit: (input: ClientCreateInput | ClientUpdateInput) => Promise<ApiResult<Client>>
}

function ClientFormDrawer({mode, client, onClose, onSubmit}: ClientFormDrawerProps) {
  const panelRef = useRef<HTMLElement>(null)
  const [values, setValues] = useState<ClientFormValues>(() => initialClientFormValues(client))
  const [errors, setErrors] = useState<ClientFormErrors>({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const title = mode === 'create' ? 'Nuevo cliente' : 'Editar cliente'

  const close = useCallback(() => {
    if (!busy) onClose()
  }, [busy, onClose])
  useModalFocus(panelRef, close)

  function updateField<K extends keyof ClientFormValues>(field: K, value: ClientFormValues[K]) {
    setValues((current) => ({...current, [field]: value}))
    setErrors((current) => ({...current, [field]: undefined}))
    setServerError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const nextErrors = validateClientForm(values, mode)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      const firstField = Object.keys(nextErrors)[0]
      document.getElementById(`client-${mode}-${firstField}`)?.focus()
      return
    }

    setBusy(true)
    setServerError('')
    const input = mode === 'create' ? toClientCreateInput(values) : toClientUpdateInput(values)
    const result = await onSubmit(input)
    if (!result.ok) {
      setServerError(clientErrorMessage(result.error, mode === 'edit' ? 'update' : 'create'))
      setBusy(false)
    }
  }

  function describedBy(field: keyof ClientFormValues): string | undefined {
    return errors[field] ? `client-${mode}-${field}-error` : undefined
  }

  return (
    <div className="client-overlay">
      <section className="client-drawer" role="dialog" aria-modal="true" aria-labelledby={`client-${mode}-title`} ref={panelRef}>
        <header className="client-drawer__header">
          <div>
            <p className="eyebrow">Clientes</p>
            <h2 id={`client-${mode}-title`}>{title}</h2>
            <p>{mode === 'create' ? 'Añade una persona al directorio.' : 'Actualiza los datos confirmados por la API.'}</p>
          </div>
          <button className="client-drawer__close" type="button" onClick={close} disabled={busy} aria-label={`Cerrar ${title.toLocaleLowerCase('es')}`} data-autofocus>
            ×
          </button>
        </header>

        <form className="client-form" onSubmit={handleSubmit} aria-busy={busy} noValidate>
          {serverError && <div className="form-alert" role="alert"><strong>No se pudo guardar</strong><span>{serverError}</span></div>}

          <label htmlFor={`client-${mode}-name`}>Nombre completo</label>
          <input
            id={`client-${mode}-name`}
            value={values.name}
            onChange={(event) => updateField('name', event.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={describedBy('name')}
            maxLength={160}
            required
          />
          {errors.name && <span className="field-error" id={`client-${mode}-name-error`}>{errors.name}</span>}

          <label htmlFor={`client-${mode}-email`}>Correo electrónico</label>
          <input
            id={`client-${mode}-email`}
            type="email"
            value={values.email}
            onChange={(event) => updateField('email', event.target.value)}
            aria-invalid={Boolean(errors.email)}
            aria-describedby={describedBy('email')}
            maxLength={254}
            required
          />
          {errors.email && <span className="field-error" id={`client-${mode}-email-error`}>{errors.email}</span>}

          {mode === 'create' && (
            <>
              <label htmlFor="client-create-password">Contraseña inicial</label>
              <input
                id="client-create-password"
                type="password"
                autoComplete="new-password"
                value={values.password}
                onChange={(event) => updateField('password', event.target.value)}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'client-create-password-error' : 'client-create-password-hint'}
                minLength={4}
                maxLength={256}
                required
              />
              {errors.password
                ? <span className="field-error" id="client-create-password-error">{errors.password}</span>
                : <span className="field-hint" id="client-create-password-hint">Mínimo 4 caracteres según el contrato actual.</span>}
            </>
          )}

          <label htmlFor={`client-${mode}-phone`}>Teléfono <span>(opcional)</span></label>
          <input
            id={`client-${mode}-phone`}
            type="tel"
            value={values.phone}
            onChange={(event) => updateField('phone', event.target.value)}
            maxLength={40}
          />

          <label htmlFor={`client-${mode}-avatar`}>URL del avatar <span>(opcional)</span></label>
          <input
            id={`client-${mode}-avatar`}
            type="url"
            value={values.avatar}
            onChange={(event) => updateField('avatar', event.target.value)}
            aria-invalid={Boolean(errors.avatar)}
            aria-describedby={describedBy('avatar')}
          />
          {errors.avatar && <span className="field-error" id={`client-${mode}-avatar-error`}>{errors.avatar}</span>}

          <label className="client-form__check" htmlFor={`client-${mode}-active`}>
            <input
              id={`client-${mode}-active`}
              type="checkbox"
              checked={values.isActive}
              onChange={(event) => updateField('isActive', event.target.checked)}
            />
            <span><strong>Cliente activo</strong><small>Puede usar los flujos habilitados por la API móvil.</small></span>
          </label>

          <footer className="client-form__actions">
            <button className="button button--secondary" type="button" onClick={close} disabled={busy}>Cancelar</button>
            <BusyButton className="button button--primary" type="submit" busy={busy} busyLabel="Guardando…">
              {mode === 'create' ? 'Crear cliente' : 'Guardar cambios'}
            </BusyButton>
          </footer>
        </form>
      </section>
    </div>
  )
}

type DetailDrawerProps = {
  state: DetailState
  onClose: () => void
  onRetry: () => void
  onRetryRelations: () => void
  onEdit: (client: Client) => void
  onDelete: (client: Client) => void
}

function ClientDetailDrawer({state, onClose, onRetry, onRetryRelations, onEdit, onDelete}: DetailDrawerProps) {
  const panelRef = useRef<HTMLElement>(null)
  useModalFocus(panelRef, onClose)

  return (
    <div className="client-overlay">
      <section className="client-drawer client-drawer--detail" role="dialog" aria-modal="true" aria-labelledby="client-detail-title" ref={panelRef}>
        <header className="client-drawer__header">
          <div><p className="eyebrow">Ficha</p><h2 id="client-detail-title">Detalle del cliente</h2></div>
          <button className="client-drawer__close" type="button" onClick={onClose} aria-label="Cerrar ficha del cliente" data-autofocus>×</button>
        </header>

        {state.status === 'loading' && <LoadingState title="Cargando ficha" description="Consultando el cliente y sus reservas." compact />}
        {state.status === 'error' && <ErrorState title="No se pudo abrir la ficha" description={state.message} onRetry={onRetry} />}
        {state.status === 'success' && (
          <div className="client-detail">
            <div className="client-detail__identity">
              <ClientAvatar client={state.client} size="large" />
              <div><h3>{state.client.name}</h3><p>{state.client.email}</p><ClientStatus active={state.client.is_active} /></div>
            </div>

            <dl className="client-detail__data">
              <div><dt>Identificador</dt><dd>#{state.client.id}</dd></div>
              <div><dt>Teléfono</dt><dd>{state.client.phone || 'No indicado'}</dd></div>
              <div><dt>Avatar</dt><dd>{state.client.avatar ? 'Configurado' : 'Sin avatar'}</dd></div>
              <div><dt>Estado</dt><dd>{state.client.is_active ? 'Activo' : 'Inactivo'}</dd></div>
            </dl>

            <section className="client-relations" aria-labelledby="client-reservations-title">
              <div className="client-relations__heading">
                <div><h3 id="client-reservations-title">Reservas de servicios</h3><p>Relación disponible mediante `client_id`.</p></div>
                <span>{state.reservations.length}</span>
              </div>
              {state.relationsError && (
                <div className="inline-error" role="alert">
                  <p>{state.relationsError}</p>
                  <button type="button" onClick={onRetryRelations}>Reintentar relaciones</button>
                </div>
              )}
              {!state.relationsError && state.reservations.length === 0 && <p className="client-relations__empty">Este cliente no tiene reservas disponibles.</p>}
              {!state.relationsError && state.reservations.length > 0 && (
                <ul className="reservation-list">
                  {state.reservations.map((reservation, index) => (
                    <li key={reservation.id ?? `${reservation.reservation_date}-${reservation.starts_at}-${index}`}>
                      <div><strong>{formatReservationDate(reservation.reservation_date)}</strong><span>{reservation.starts_at}–{reservation.ends_at}</span></div>
                      <div><span>Servicio #{reservation.service_id}</span><span className={`status-badge ${reservation.status === 'CANCELLED' ? 'status-badge--inactive' : 'status-badge--active'}`}>{statusLabels[reservation.status]}</span></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <footer className="client-detail__actions">
              <button className="button button--secondary" type="button" onClick={() => onDelete(state.client)}>Dar de baja</button>
              <button className="button button--primary" type="button" onClick={() => onEdit(state.client)}>Editar cliente</button>
            </footer>
          </div>
        )}
      </section>
    </div>
  )
}

type DeleteDialogProps = {
  state: DeleteState
  onCancel: () => void
  onConfirm: () => void
}

function DeleteClientDialog({state, onCancel, onConfirm}: DeleteDialogProps) {
  const dialogRef = useRef<HTMLElement>(null)
  const close = useCallback(() => {
    if (!state.busy) onCancel()
  }, [onCancel, state.busy])
  useModalFocus(dialogRef, close)

  return (
    <div className="client-overlay client-overlay--confirm">
      <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-client-title" aria-describedby="delete-client-description" ref={dialogRef}>
        <span className="confirm-dialog__mark" aria-hidden="true">!</span>
        <h2 id="delete-client-title">Dar de baja a {state.client.name}</h2>
        <p id="delete-client-description">Se eliminará el cliente. La API aplicará las reglas vigentes sobre sus relaciones y puede rechazar la operación si los datos han cambiado.</p>
        {state.error && <div className="form-alert" role="alert"><strong>No se pudo eliminar</strong><span>{state.error}</span></div>}
        <div className="confirm-dialog__actions">
          <button className="button button--secondary" type="button" onClick={close} disabled={state.busy} data-autofocus>Conservar cliente</button>
          <BusyButton className="button button--primary" type="button" busy={state.busy} busyLabel="Eliminando…" onClick={onConfirm}>
            Confirmar baja
          </BusyButton>
        </div>
      </section>
    </div>
  )
}

export function ClientsPage({query, onQueryChange}: ClientsPageProps) {
  const [collection, setCollection] = useState<CollectionState>({status: 'loading'})
  const [filter, setFilter] = useState<ClientFilter>('all')
  const [sort, setSort] = useState<ClientSort>('name-asc')
  const [panel, setPanel] = useState<PanelState>(null)
  const [detail, setDetail] = useState<DetailState>({status: 'loading'})
  const [deleteState, setDeleteState] = useState<DeleteState | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const newClientButtonRef = useRef<HTMLButtonElement>(null)
  const detailRequest = useRef(0)

  const refresh = useCallback(async () => {
    setCollection({status: 'loading'})
    const result = await window.desktopApi.clients.list()
    setCollection(result.ok
      ? {status: 'success', clients: result.data}
      : {status: 'error', message: clientErrorMessage(result.error, 'list')})
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const visibleClients = useMemo(
    () => collection.status === 'success'
      ? filterAndSortClients(collection.clients, query, filter, sort)
      : [],
    [collection, filter, query, sort],
  )

  function replaceClient(client: Client) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', clients: current.clients.map((item) => item.id === client.id ? client : item)}
      : current)
  }

  function appendClient(client: Client) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', clients: [...current.clients.filter((item) => item.id !== client.id), client]}
      : {status: 'success', clients: [client]})
  }

  const loadDetail = useCallback(async (clientId: number) => {
    const requestId = ++detailRequest.current
    setDetail({status: 'loading'})
    const [clientResult, reservationsResult] = await Promise.all([
      window.desktopApi.clients.get(clientId),
      window.desktopApi.reservations.list({clientId}),
    ])
    if (detailRequest.current !== requestId) return
    if (!clientResult.ok) {
      setDetail({status: 'error', message: clientErrorMessage(clientResult.error, 'detail')})
      return
    }
    replaceClient(clientResult.data)
    setDetail({
      status: 'success',
      client: clientResult.data,
      reservations: reservationsResult.ok ? reservationsResult.data : [],
      relationsError: reservationsResult.ok ? undefined : clientErrorMessage(reservationsResult.error, 'relations'),
    })
  }, [])

  function openDetail(client: Client) {
    setPanel({type: 'detail', clientId: client.id})
    void loadDetail(client.id)
  }

  async function retryRelations() {
    if (detail.status !== 'success') return
    const result = await window.desktopApi.reservations.list({clientId: detail.client.id})
    setDetail((current) => current.status === 'success'
      ? {...current, reservations: result.ok ? result.data : [], relationsError: result.ok ? undefined : clientErrorMessage(result.error, 'relations')}
      : current)
  }

  async function createClient(input: ClientCreateInput | ClientUpdateInput): Promise<ApiResult<Client>> {
    const result = await window.desktopApi.clients.create(input as ClientCreateInput)
    if (result.ok) {
      appendClient(result.data)
      setDetail({status: 'success', client: result.data, reservations: []})
      setPanel({type: 'detail', clientId: result.data.id})
      setAnnouncement(`Cliente ${result.data.name} creado correctamente.`)
    }
    return result
  }

  async function updateClient(input: ClientCreateInput | ClientUpdateInput): Promise<ApiResult<Client>> {
    if (panel?.type !== 'edit') {
      return {ok: false, error: {kind: 'invalid-request', message: 'No hay un cliente seleccionado para editar.'}}
    }
    const result = await window.desktopApi.clients.update(panel.client.id, input as ClientUpdateInput)
    if (result.ok) {
      replaceClient(result.data)
      setDetail((current) => current.status === 'success'
        ? {
            ...current,
            client: result.data,
            reservations: current.client.id === result.data.id ? current.reservations : [],
            relationsError: current.client.id === result.data.id ? current.relationsError : undefined,
          }
        : {status: 'success', client: result.data, reservations: []})
      setPanel({type: 'detail', clientId: result.data.id})
      setAnnouncement(`Cambios de ${result.data.name} guardados.`)
    }
    return result
  }

  function askDelete(client: Client) {
    setDeleteState({client, busy: false})
  }

  async function confirmDelete() {
    if (!deleteState || deleteState.busy) return
    const client = deleteState.client
    setDeleteState({...deleteState, busy: true, error: undefined})
    const result = await window.desktopApi.clients.remove(client.id)

    if (!result.ok && result.error.status !== 404) {
      setDeleteState({client, busy: false, error: clientErrorMessage(result.error, 'delete')})
      return
    }

    setCollection((current) => current.status === 'success'
      ? {status: 'success', clients: current.clients.filter((item) => item.id !== client.id)}
      : current)
    setDeleteState(null)
    setPanel(null)
    setAnnouncement(result.ok
      ? `Cliente ${result.data.client.name} eliminado.`
      : `El cliente ${client.name} ya había sido eliminado por otra sesión.`)
    requestAnimationFrame(() => newClientButtonRef.current?.focus())
  }

  function closePanel() {
    detailRequest.current += 1
    setPanel(null)
  }

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <header className="page-heading clients-heading">
        <div>
          <p className="eyebrow">Gestión</p>
          <h1 tabIndex={-1}>Clientes</h1>
          <p>Consulta y administra la información disponible en la API.</p>
        </div>
        <button className="button button--primary" type="button" onClick={() => setPanel({type: 'create'})} ref={newClientButtonRef}>
          <span aria-hidden="true">＋</span> Nuevo cliente
        </button>
      </header>

      {collection.status === 'loading' && <LoadingState title="Cargando clientes" description="Consultando el directorio administrativo." />}
      {collection.status === 'error' && <ErrorState title="No se pudieron cargar los clientes" description={collection.message} onRetry={() => void refresh()} />}
      {collection.status === 'success' && collection.clients.length === 0 && (
        <EmptyState title="Todavía no hay clientes" description="Crea el primer cliente para empezar a gestionar el directorio." />
      )}
      {collection.status === 'success' && collection.clients.length > 0 && (
        <SuccessState announcement={`${visibleClients.length} clientes visibles.`}>
          <section className="content-card clients-card" aria-labelledby="clients-list-title">
            <div className="clients-toolbar">
              <div>
                <h2 id="clients-list-title">Directorio de clientes</h2>
                <p>{collection.clients.length} registrados · {collection.clients.filter((client) => client.is_active).length} activos</p>
              </div>
              <div className="clients-toolbar__controls">
                <label className="clients-search" htmlFor="clients-search">
                  <img src={searchIcon} alt="" width="18" height="18" />
                  <span className="sr-only">Buscar clientes</span>
                  <input id="clients-search" type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Nombre, correo, teléfono o ID…" />
                </label>
                <label><span>Estado</span><select value={filter} onChange={(event) => setFilter(event.target.value as ClientFilter)}><option value="all">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select></label>
                <label><span>Orden</span><select value={sort} onChange={(event) => setSort(event.target.value as ClientSort)}><option value="name-asc">Nombre A–Z</option><option value="name-desc">Nombre Z–A</option><option value="newest">Más recientes</option></select></label>
              </div>
            </div>

            {visibleClients.length === 0 ? (
              <div className="clients-no-results"><h3>Sin coincidencias</h3><p>Ajusta la búsqueda, el estado o el orden.</p><button className="button button--secondary" type="button" onClick={() => { onQueryChange(''); setFilter('all'); setSort('name-asc') }}>Limpiar filtros</button></div>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table clients-table">
                  <thead><tr><th scope="col">Cliente</th><th scope="col">Contacto</th><th scope="col">Estado</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
                  <tbody>
                    {visibleClients.map((client) => (
                      <tr key={client.id}>
                        <th scope="row">
                          <button className="client-name" type="button" onClick={() => openDetail(client)}>
                            <ClientAvatar client={client} />
                            <span><strong>{client.name}</strong><small>Cliente #{client.id}</small></span>
                          </button>
                        </th>
                        <td><span className="table-primary">{client.email}</span><span className="table-secondary">{client.phone || 'Sin teléfono'}</span></td>
                        <td><ClientStatus active={client.is_active} /></td>
                        <td className="clients-table__actions">
                          <button type="button" onClick={() => openDetail(client)}>Ver ficha</button>
                          <button type="button" onClick={() => setPanel({type: 'edit', client})}>Editar</button>
                          <button type="button" className="clients-table__delete" onClick={() => askDelete(client)}>Baja</button>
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

      {panel?.type === 'create' && !deleteState && <ClientFormDrawer mode="create" onClose={closePanel} onSubmit={createClient} />}
      {panel?.type === 'edit' && !deleteState && <ClientFormDrawer mode="edit" client={panel.client} onClose={closePanel} onSubmit={updateClient} />}
      {panel?.type === 'detail' && !deleteState && (
        <ClientDetailDrawer
          state={detail}
          onClose={closePanel}
          onRetry={() => void loadDetail(panel.clientId)}
          onRetryRelations={() => void retryRelations()}
          onEdit={(client) => setPanel({type: 'edit', client})}
          onDelete={askDelete}
        />
      )}
      {deleteState && <DeleteClientDialog state={deleteState} onCancel={() => setDeleteState(null)} onConfirm={() => void confirmDelete()} />}
    </>
  )
}
