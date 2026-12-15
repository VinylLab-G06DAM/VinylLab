import {FormEvent, useCallback, useEffect, useMemo, useRef, useState} from 'react'
import type {ApiError, ApiResult, Vinyl, VinylInput} from '../contracts'
import {BusyButton, EmptyState, ErrorState, LoadingState, SuccessState} from '../components/StateViews'
import searchIcon from '../assets/figma/icon-6.svg'
import {Badge, BadgeList, ConfirmDialog, Drawer, Field, FormAlert, type ConfirmAction} from './CatalogUi'
import {
  FIRST_LP_YEAR,
  RENTAL_MAX_DAYS,
  canRetry,
  catalogErrorMessage,
  deleteBlockedMessages,
  euro,
  filterAndSortVinyls,
  initialVinylFormValues,
  toVinylInput,
  validateVinylForm,
  vinylGenres,
  vinylToInput,
  type StatusFilter,
  type StockFilter,
  type VinylFormErrors,
  type VinylFormValues,
  type VinylSort,
} from './catalog-utils'

type VinylsPageProps = {
  query: string
  onQueryChange: (value: string) => void
}

type CollectionState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; vinyls: Vinyl[]}

type DetailState =
  | {status: 'loading'}
  | {status: 'error'; message: string}
  | {status: 'success'; vinyl: Vinyl}

type PanelState =
  | {type: 'create'}
  | {type: 'detail'; vinylId: number}
  | {type: 'edit'; vinyl: Vinyl}
  | null

type ActionKind = 'delete' | 'deactivate' | 'activate'

type ActionState = {
  kind: ActionKind
  vinyl: Vinyl
  busy: boolean
  error?: string
}

type FormMode = 'create' | 'edit'

const UNDELETABLE_DESCRIPTION = 'vinculado a pedidos o alquileres; solo se puede desactivar'

function VinylBadges({vinyl, undeletable}: {vinyl: Vinyl; undeletable: boolean}) {
  return (
    <BadgeList>
      {vinyl.is_active
        ? <Badge tone="active" description="visible en el catálogo móvil">Activo</Badge>
        : <Badge tone="inactive" description="oculto en el catálogo móvil">Inactivo</Badge>}
      {vinyl.stock === 0 && <Badge tone="out-of-stock" description="se muestra como agotado">Sin stock</Badge>}
      {undeletable && <Badge tone="locked" description={UNDELETABLE_DESCRIPTION}>No eliminable</Badge>}
    </BadgeList>
  )
}

function VinylCover({vinyl, size = 'medium'}: {vinyl: Vinyl; size?: 'medium' | 'large'}) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`vinyl-cover vinyl-cover--${size}`} aria-hidden="true">
      {vinyl.cover_url && !failed
        ? <img src={vinyl.cover_url} alt="" onError={() => setFailed(true)} />
        : <span className="vinyl-cover__record" />}
    </span>
  )
}

type VinylFormDrawerProps = {
  mode: FormMode
  vinyl?: Vinyl
  onClose: () => void
  onSubmit: (input: VinylInput) => Promise<ApiResult<Vinyl>>
}

function VinylFormDrawer({mode, vinyl, onClose, onSubmit}: VinylFormDrawerProps) {
  const [values, setValues] = useState<VinylFormValues>(() => initialVinylFormValues(vinyl))
  const [errors, setErrors] = useState<VinylFormErrors>({})
  const [serverError, setServerError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const title = mode === 'create' ? 'Nuevo disco' : 'Editar disco'
  const currentYear = new Date().getFullYear()
  const idFor = (field: keyof VinylFormValues) => `vinyl-${mode}-${field}`

  function updateField<K extends keyof VinylFormValues>(field: K, value: VinylFormValues[K]) {
    setValues((current) => ({...current, [field]: value}))
    setErrors((current) => ({...current, [field]: undefined}))
    setServerError(null)
  }

  async function submit() {
    if (busy) return
    const nextErrors = validateVinylForm(values, currentYear)
    setErrors(nextErrors)
    const firstInvalid = Object.keys(nextErrors)[0] as keyof VinylFormValues | undefined
    if (firstInvalid) {
      document.getElementById(idFor(firstInvalid))?.focus()
      return
    }
    setBusy(true)
    setServerError(null)
    const result = await onSubmit(toVinylInput(values))
    if (!result.ok) {
      setServerError(result.error)
      setBusy(false)
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submit()
  }

  const textInput = (field: keyof VinylFormValues, props: {maxLength?: number; inputMode?: 'decimal' | 'numeric'; type?: string} = {}) =>
    (describedBy: string | undefined) => (
      <input
        id={idFor(field)}
        type={props.type ?? 'text'}
        inputMode={props.inputMode}
        maxLength={props.maxLength}
        value={values[field] as string}
        onChange={(event) => updateField(field, event.target.value)}
        aria-invalid={Boolean(errors[field])}
        aria-describedby={describedBy}
      />
    )

  return (
    <Drawer
      id={`vinyl-${mode}`}
      eyebrow="Discos"
      title={title}
      subtitle={mode === 'create' ? 'Añade un vinilo al catálogo.' : 'Los cambios sustituyen la ficha completa en la API.'}
      closeLabel={`Cerrar ${title.toLocaleLowerCase('es')}`}
      busy={busy}
      wide
      onClose={onClose}
    >
      <form className="client-form catalog-form" onSubmit={handleSubmit} aria-busy={busy} noValidate>
        {serverError && (
          <FormAlert
            title="No se pudo guardar"
            message={catalogErrorMessage(serverError, 'vinyl', mode === 'create' ? 'create' : 'update')}
            onRetry={canRetry(serverError) ? () => void submit() : undefined}
            retryLabel="Reintentar envío"
          />
        )}

        <fieldset className="catalog-form__group">
          <legend>Datos principales</legend>
          <div className="catalog-form__grid">
            <Field id={idFor('name')} label="Título" error={errors.name}>{textInput('name', {maxLength: 200})}</Field>
            <Field id={idFor('author')} label="Artista" error={errors.author}>{textInput('author', {maxLength: 200})}</Field>
            <Field id={idFor('price')} label="Precio (€)" error={errors.price}>{textInput('price', {inputMode: 'decimal'})}</Field>
            <Field id={idFor('stock')} label="Stock (unidades)" error={errors.stock} hint="Con 0 unidades el disco se muestra como agotado.">
              {textInput('stock', {inputMode: 'numeric'})}
            </Field>
            <Field id={idFor('genre')} label="Género" optional error={errors.genre}>{textInput('genre', {maxLength: 100})}</Field>
            <Field id={idFor('releaseYear')} label="Año de edición" optional error={errors.releaseYear} hint={`Entre ${FIRST_LP_YEAR} y ${currentYear}.`}>
              {textInput('releaseYear', {inputMode: 'numeric'})}
            </Field>
            <Field id={idFor('label')} label="Sello" optional error={errors.label}>{textInput('label', {maxLength: 100})}</Field>
            <Field id={idFor('coverUrl')} label="URL de portada" optional error={errors.coverUrl}>{textInput('coverUrl', {type: 'url'})}</Field>
          </div>
          <Field id={idFor('description')} label="Descripción" optional error={errors.description}>
            {(describedBy) => (
              <textarea
                id={idFor('description')}
                rows={3}
                maxLength={2000}
                value={values.description}
                onChange={(event) => updateField('description', event.target.value)}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={describedBy}
              />
            )}
          </Field>
        </fieldset>

        <fieldset className="catalog-form__group">
          <legend>Alquiler en tienda</legend>
          <div className="catalog-form__grid">
            <Field id={idFor('rentalPrice')} label="Precio de alquiler (€)" optional error={errors.rentalPrice} hint="Vacío desactiva el alquiler.">
              {textInput('rentalPrice', {inputMode: 'decimal'})}
            </Field>
            <Field id={idFor('rentalDays')} label="Días de alquiler" error={errors.rentalDays} hint={`Entre 1 y ${RENTAL_MAX_DAYS}.`}>
              {textInput('rentalDays', {inputMode: 'numeric'})}
            </Field>
          </div>
          <label className="client-form__check" htmlFor={idFor('rentalAvailable')}>
            <input
              id={idFor('rentalAvailable')}
              type="checkbox"
              checked={values.rentalAvailable}
              onChange={(event) => updateField('rentalAvailable', event.target.checked)}
            />
            <span><strong>Disponible para alquiler</strong><small>Permite reservas de alquiler desde la app móvil.</small></span>
          </label>
        </fieldset>

        <label className="client-form__check" htmlFor={idFor('isActive')}>
          <input id={idFor('isActive')} type="checkbox" checked={values.isActive} onChange={(event) => updateField('isActive', event.target.checked)} />
          <span><strong>Disco activo</strong><small>Los discos inactivos no se muestran en el catálogo móvil.</small></span>
        </label>

        <footer className="client-form__actions">
          <button className="button button--secondary" type="button" onClick={onClose} disabled={busy}>Cancelar</button>
          <BusyButton className="button button--primary" type="submit" busy={busy} busyLabel="Guardando…">
            {mode === 'create' ? 'Crear disco' : 'Guardar cambios'}
          </BusyButton>
        </footer>
      </form>
    </Drawer>
  )
}

type VinylDetailDrawerProps = {
  state: DetailState
  undeletable: boolean
  onClose: () => void
  onRetry: () => void
  onEdit: (vinyl: Vinyl) => void
  onAction: (kind: ActionKind, vinyl: Vinyl) => void
}

function VinylDetailDrawer({state, undeletable, onClose, onRetry, onEdit, onAction}: VinylDetailDrawerProps) {
  return (
    <Drawer id="vinyl-detail" eyebrow="Ficha" title="Detalle del disco" closeLabel="Cerrar ficha del disco" wide onClose={onClose}>
      {state.status === 'loading' && <LoadingState title="Cargando ficha" description="Consultando el disco en la API." compact />}
      {state.status === 'error' && <ErrorState title="No se pudo abrir la ficha" description={state.message} onRetry={onRetry} />}
      {state.status === 'success' && (
        <div className="client-detail">
          <div className="client-detail__identity">
            <VinylCover vinyl={state.vinyl} size="large" />
            <div>
              <h3>{state.vinyl.name}</h3>
              <p>{state.vinyl.author}</p>
              <VinylBadges vinyl={state.vinyl} undeletable={undeletable} />
            </div>
          </div>

          {undeletable && (
            <p className="catalog-note catalog-note--locked" id="vinyl-detail-locked">
              <strong>No eliminable.</strong> {deleteBlockedMessages.vinyl}
            </p>
          )}
          {state.vinyl.stock === 0 && (
            <p className="catalog-note">
              <strong>Sin stock.</strong> {state.vinyl.is_active ? 'Sigue visible en el catálogo móvil como agotado.' : 'Además está inactivo y no se muestra en móvil.'}
            </p>
          )}

          <dl className="client-detail__data">
            <div><dt>Identificador</dt><dd>#{state.vinyl.id}</dd></div>
            <div><dt>Precio</dt><dd>{euro.format(state.vinyl.price)}</dd></div>
            <div><dt>Stock</dt><dd>{state.vinyl.stock} {state.vinyl.stock === 1 ? 'unidad' : 'unidades'}</dd></div>
            <div><dt>Estado</dt><dd>{state.vinyl.is_active ? 'Activo' : 'Inactivo'}</dd></div>
            <div><dt>Género</dt><dd>{state.vinyl.genre || 'No indicado'}</dd></div>
            <div><dt>Año</dt><dd>{state.vinyl.release_year ?? 'No indicado'}</dd></div>
            <div><dt>Sello</dt><dd>{state.vinyl.label || 'No indicado'}</dd></div>
            <div>
              <dt>Alquiler</dt>
              <dd>
                {state.vinyl.rental_price === null || !state.vinyl.rental_available
                  ? 'No disponible'
                  : `${euro.format(state.vinyl.rental_price)} · ${state.vinyl.rental_days} días`}
              </dd>
            </div>
          </dl>
          {state.vinyl.description && <p className="catalog-description">{state.vinyl.description}</p>}

          <footer className="client-detail__actions">
            <button
              className="button button--secondary"
              type="button"
              onClick={() => onAction('delete', state.vinyl)}
              aria-describedby={undeletable ? 'vinyl-detail-locked' : undefined}
            >
              Eliminar
            </button>
            <button className="button button--secondary" type="button" onClick={() => onAction(state.vinyl.is_active ? 'deactivate' : 'activate', state.vinyl)}>
              {state.vinyl.is_active ? 'Desactivar' : 'Reactivar'}
            </button>
            <button className="button button--primary" type="button" onClick={() => onEdit(state.vinyl)}>Editar disco</button>
          </footer>
        </div>
      )}
    </Drawer>
  )
}

function actionDialogCopy(action: ActionState, undeletable: boolean): {title: string; description: string} {
  const {vinyl} = action
  if (action.kind === 'delete' && undeletable) {
    return {
      title: `No se puede eliminar ${vinyl.name}`,
      description: vinyl.is_active
        ? deleteBlockedMessages.vinyl
        : `${deleteBlockedMessages.vinyl} Ya está desactivado, así que no se mostrará en el catálogo móvil.`,
    }
  }
  if (action.kind === 'delete') {
    return {
      title: `Eliminar ${vinyl.name}`,
      description: 'Se eliminará definitivamente del catálogo. Si solo quieres retirarlo, desactívalo: se conservará y dejará de mostrarse en la app móvil.',
    }
  }
  if (action.kind === 'deactivate') {
    return {
      title: `Desactivar ${vinyl.name}`,
      description: 'Dejará de mostrarse en el catálogo móvil, pero conservará sus datos y podrás reactivarlo más tarde.',
    }
  }
  return {
    title: `Reactivar ${vinyl.name}`,
    description: vinyl.stock === 0
      ? 'Volverá a mostrarse en el catálogo móvil como agotado, porque no tiene stock.'
      : 'Volverá a mostrarse en el catálogo móvil.',
  }
}

export function VinylsPage({query, onQueryChange}: VinylsPageProps) {
  const [collection, setCollection] = useState<CollectionState>({status: 'loading'})
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [stockFilter, setStockFilter] = useState<StockFilter>('all')
  const [genre, setGenre] = useState('')
  const [sort, setSort] = useState<VinylSort>('name-asc')
  const [panel, setPanel] = useState<PanelState>(null)
  const [detail, setDetail] = useState<DetailState>({status: 'loading'})
  const [action, setAction] = useState<ActionState | null>(null)
  const [undeletable, setUndeletable] = useState<Set<number>>(() => new Set())
  const [announcement, setAnnouncement] = useState('')
  const newButtonRef = useRef<HTMLButtonElement>(null)
  const detailRequest = useRef(0)

  const refresh = useCallback(async () => {
    setCollection({status: 'loading'})
    const result = await window.desktopApi.vinyls.list()
    setCollection(result.ok
      ? {status: 'success', vinyls: result.data}
      : {status: 'error', message: catalogErrorMessage(result.error, 'vinyl', 'list')})
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const allVinyls = useMemo(() => collection.status === 'success' ? collection.vinyls : [], [collection])
  const genres = useMemo(() => vinylGenres(allVinyls), [allVinyls])
  const visibleVinyls = useMemo(
    () => filterAndSortVinyls(allVinyls, query, statusFilter, stockFilter, genre, sort),
    [allVinyls, genre, query, sort, statusFilter, stockFilter],
  )

  function upsertVinyl(vinyl: Vinyl) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', vinyls: [...current.vinyls.filter((item) => item.id !== vinyl.id), vinyl]}
      : {status: 'success', vinyls: [vinyl]})
    setDetail((current) => current.status === 'success' && current.vinyl.id === vinyl.id ? {status: 'success', vinyl} : current)
  }

  function dropVinyl(vinylId: number) {
    setCollection((current) => current.status === 'success'
      ? {status: 'success', vinyls: current.vinyls.filter((item) => item.id !== vinylId)}
      : current)
  }

  const loadDetail = useCallback(async (vinylId: number) => {
    const requestId = ++detailRequest.current
    setDetail({status: 'loading'})
    const result = await window.desktopApi.vinyls.get(vinylId)
    if (detailRequest.current !== requestId) return
    if (!result.ok) {
      setDetail({status: 'error', message: catalogErrorMessage(result.error, 'vinyl', 'detail')})
      return
    }
    setCollection((current) => current.status === 'success'
      ? {status: 'success', vinyls: current.vinyls.map((item) => item.id === vinylId ? result.data : item)}
      : current)
    setDetail({status: 'success', vinyl: result.data})
  }, [])

  function openDetail(vinyl: Vinyl) {
    setPanel({type: 'detail', vinylId: vinyl.id})
    void loadDetail(vinyl.id)
  }

  function closePanel() {
    detailRequest.current += 1
    setPanel(null)
  }

  async function createVinyl(input: VinylInput): Promise<ApiResult<Vinyl>> {
    const result = await window.desktopApi.vinyls.create(input)
    if (result.ok) {
      upsertVinyl(result.data)
      setDetail({status: 'success', vinyl: result.data})
      setPanel({type: 'detail', vinylId: result.data.id})
      setAnnouncement(`Disco ${result.data.name} creado correctamente.`)
    }
    return result
  }

  async function updateVinyl(input: VinylInput): Promise<ApiResult<Vinyl>> {
    if (panel?.type !== 'edit') {
      return {ok: false, error: {kind: 'invalid-request', message: 'No hay un disco seleccionado para editar.'}}
    }
    const result = await window.desktopApi.vinyls.update(panel.vinyl.id, {...input, expected_stock: panel.vinyl.stock})
    if (result.ok) {
      upsertVinyl(result.data)
      setDetail({status: 'success', vinyl: result.data})
      setPanel({type: 'detail', vinylId: result.data.id})
      setAnnouncement(`Cambios de ${result.data.name} guardados.`)
    }
    return result
  }

  function handleMissing(vinyl: Vinyl) {
    dropVinyl(vinyl.id)
    setAction(null)
    setPanel(null)
    setAnnouncement(`El disco ${vinyl.name} ya no existe; se ha retirado del listado.`)
    requestAnimationFrame(() => newButtonRef.current?.focus())
  }

  async function setActive(vinyl: Vinyl, isActive: boolean) {
    const operation = isActive ? 'activate' : 'deactivate'
    setAction((current) => current && {...current, busy: true, error: undefined})
    // PUT replaces the whole record, so start from the server copy to avoid overwriting concurrent stock changes.
    const fresh = await window.desktopApi.vinyls.get(vinyl.id)
    const result = fresh.ok
      ? await window.desktopApi.vinyls.update(vinyl.id, {
        ...vinylToInput(fresh.data, {is_active: isActive}), expected_stock: fresh.data.stock,
      })
      : fresh
    if (!result.ok) {
      if (result.error.status === 404) {
        handleMissing(vinyl)
        return
      }
      setAction((current) => current && {...current, busy: false, error: catalogErrorMessage(result.error, 'vinyl', operation)})
      return
    }
    upsertVinyl(result.data)
    setAction(null)
    setAnnouncement(isActive ? `Disco ${result.data.name} reactivado.` : `Disco ${result.data.name} desactivado; ya no se muestra en el catálogo móvil.`)
  }

  async function deleteVinyl(vinyl: Vinyl) {
    setAction((current) => current && {...current, busy: true, error: undefined})
    const result = await window.desktopApi.vinyls.remove(vinyl.id)
    if (!result.ok && result.error.status === 409) {
      setUndeletable((current) => new Set(current).add(vinyl.id))
      setAction((current) => current && {...current, busy: false})
      setAnnouncement(deleteBlockedMessages.vinyl)
      return
    }
    if (!result.ok && result.error.status !== 404) {
      setAction((current) => current && {...current, busy: false, error: catalogErrorMessage(result.error, 'vinyl', 'delete')})
      return
    }
    dropVinyl(vinyl.id)
    setAction(null)
    setPanel(null)
    setAnnouncement(result.ok ? `Disco ${vinyl.name} eliminado.` : `El disco ${vinyl.name} ya había sido eliminado por otra sesión.`)
    requestAnimationFrame(() => newButtonRef.current?.focus())
  }

  function dialogActions(current: ActionState): ConfirmAction[] {
    const {vinyl} = current
    const deactivate: ConfirmAction = {label: current.kind === 'delete' ? 'Desactivar en su lugar' : 'Desactivar disco', busyLabel: 'Desactivando…', tone: current.kind === 'delete' && !undeletable.has(vinyl.id) ? 'secondary' : 'primary', onClick: () => void setActive(vinyl, false)}
    if (current.kind === 'deactivate') return [deactivate]
    if (current.kind === 'activate') {
      return [{label: 'Reactivar disco', busyLabel: 'Reactivando…', tone: 'primary', onClick: () => void setActive(vinyl, true)}]
    }
    const actions: ConfirmAction[] = vinyl.is_active ? [deactivate] : []
    if (!undeletable.has(vinyl.id)) {
      actions.push({label: 'Eliminar definitivamente', busyLabel: 'Eliminando…', tone: 'primary', onClick: () => void deleteVinyl(vinyl)})
    }
    return actions
  }

  const activeCount = allVinyls.filter((vinyl) => vinyl.is_active).length
  const outOfStockCount = allVinyls.filter((vinyl) => vinyl.stock === 0).length

  function clearFilters() {
    onQueryChange('')
    setStatusFilter('all')
    setStockFilter('all')
    setGenre('')
    setSort('name-asc')
  }

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>
      <header className="page-heading clients-heading">
        <div>
          <p className="eyebrow">Gestión</p>
          <h1 tabIndex={-1}>Discos</h1>
          <p>Inventario de vinilos, stock y disponibilidad en el catálogo móvil.</p>
        </div>
        <div className="page-heading__actions">
          <button className="button button--secondary" type="button" onClick={() => void refresh()} disabled={collection.status === 'loading'}>Actualizar</button>
          <button className="button button--primary" type="button" onClick={() => setPanel({type: 'create'})} ref={newButtonRef}>
            <span aria-hidden="true">＋</span> Nuevo disco
          </button>
        </div>
      </header>

      {collection.status === 'loading' && <LoadingState title="Cargando discos" description="Consultando el inventario administrativo." />}
      {collection.status === 'error' && <ErrorState title="No se pudieron cargar los discos" description={collection.message} onRetry={() => void refresh()} />}
      {collection.status === 'success' && collection.vinyls.length === 0 && (
        <EmptyState title="Todavía no hay discos" description="Crea el primer vinilo para empezar a gestionar el inventario." />
      )}
      {collection.status === 'success' && collection.vinyls.length > 0 && (
        <SuccessState announcement={`${visibleVinyls.length} discos visibles.`}>
          <section className="content-card clients-card" aria-labelledby="vinyls-list-title">
            <div className="clients-toolbar">
              <div>
                <h2 id="vinyls-list-title">Catálogo de discos</h2>
                <p>{collection.vinyls.length} registrados · {activeCount} activos · {outOfStockCount} sin stock</p>
              </div>
              <div className="clients-toolbar__controls">
                <label className="clients-search" htmlFor="vinyls-search">
                  <img src={searchIcon} alt="" width="18" height="18" />
                  <span className="sr-only">Buscar discos</span>
                  <input id="vinyls-search" type="search" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Título, artista o sello…" />
                </label>
                <label><span>Estado</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}><option value="all">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select></label>
                <label><span>Stock</span><select value={stockFilter} onChange={(event) => setStockFilter(event.target.value as StockFilter)}><option value="all">Todo</option><option value="in-stock">Con stock</option><option value="out-of-stock">Sin stock</option></select></label>
                <label><span>Género</span><select value={genre} onChange={(event) => setGenre(event.target.value)}><option value="">Todos</option>{genres.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                <label><span>Orden</span><select value={sort} onChange={(event) => setSort(event.target.value as VinylSort)}><option value="name-asc">Título A–Z</option><option value="name-desc">Título Z–A</option><option value="price-asc">Precio ascendente</option><option value="price-desc">Precio descendente</option><option value="stock-asc">Menos stock</option><option value="newest">Más recientes</option></select></label>
              </div>
            </div>

            {visibleVinyls.length === 0 ? (
              <div className="clients-no-results"><h3>Sin coincidencias</h3><p>Ajusta la búsqueda, el estado, el stock o el género.</p><button className="button button--secondary" type="button" onClick={clearFilters}>Limpiar filtros</button></div>
            ) : (
              <div className="data-table-wrap">
                <table className="data-table clients-table">
                  <thead><tr><th scope="col">Disco</th><th scope="col">Género</th><th scope="col">Precio</th><th scope="col">Stock</th><th scope="col">Estado</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead>
                  <tbody>
                    {visibleVinyls.map((vinyl) => (
                      <tr key={vinyl.id} className={vinyl.is_active ? undefined : 'catalog-row--inactive'}>
                        <th scope="row">
                          <button className="client-name" type="button" onClick={() => openDetail(vinyl)}>
                            <VinylCover vinyl={vinyl} />
                            <span><strong>{vinyl.name}</strong><small>{vinyl.author} · #{vinyl.id}</small></span>
                          </button>
                        </th>
                        <td>{vinyl.genre || 'Sin género'}</td>
                        <td>{euro.format(vinyl.price)}</td>
                        <td className={vinyl.stock === 0 ? 'catalog-stock--empty' : undefined}>{vinyl.stock}</td>
                        <td><VinylBadges vinyl={vinyl} undeletable={undeletable.has(vinyl.id)} /></td>
                        <td className="clients-table__actions">
                          <button type="button" onClick={() => openDetail(vinyl)} aria-label={`Ver ficha de ${vinyl.name}`}>Ver ficha</button>
                          <button type="button" onClick={() => setPanel({type: 'edit', vinyl})} aria-label={`Editar ${vinyl.name}`}>Editar</button>
                          <button type="button" onClick={() => setAction({kind: vinyl.is_active ? 'deactivate' : 'activate', vinyl, busy: false})} aria-label={`${vinyl.is_active ? 'Desactivar' : 'Reactivar'} ${vinyl.name}`}>
                            {vinyl.is_active ? 'Desactivar' : 'Reactivar'}
                          </button>
                          <button type="button" className="clients-table__delete" onClick={() => setAction({kind: 'delete', vinyl, busy: false})} aria-label={`Eliminar ${vinyl.name}`}>Eliminar</button>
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

      {panel?.type === 'create' && !action && <VinylFormDrawer mode="create" onClose={closePanel} onSubmit={createVinyl} />}
      {panel?.type === 'edit' && !action && <VinylFormDrawer mode="edit" vinyl={panel.vinyl} onClose={closePanel} onSubmit={updateVinyl} />}
      {panel?.type === 'detail' && !action && (
        <VinylDetailDrawer
          state={detail}
          undeletable={undeletable.has(panel.vinylId)}
          onClose={closePanel}
          onRetry={() => void loadDetail(panel.vinylId)}
          onEdit={(vinyl) => setPanel({type: 'edit', vinyl})}
          onAction={(kind, vinyl) => setAction({kind, vinyl, busy: false})}
        />
      )}
      {action && (
        <ConfirmDialog
          id="vinyl-action"
          {...actionDialogCopy(action, undeletable.has(action.vinyl.id))}
          busy={action.busy}
          error={action.error}
          cancelLabel={action.kind === 'delete' && undeletable.has(action.vinyl.id) ? 'Cerrar' : 'Cancelar'}
          actions={dialogActions(action)}
          onCancel={() => setAction(null)}
        />
      )}
    </>
  )
}
