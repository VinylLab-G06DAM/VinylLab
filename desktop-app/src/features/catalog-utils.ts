import type {ApiError, Service, ServiceInput, Vinyl, VinylInput} from '../contracts'

export type StatusFilter = 'all' | 'active' | 'inactive'
export type StockFilter = 'all' | 'in-stock' | 'out-of-stock'
export type VinylSort = 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'stock-asc' | 'newest'
export type ServiceSort = 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'duration-asc' | 'newest'
export type CatalogEntity = 'vinyl' | 'service'
export type CatalogOperation = 'list' | 'detail' | 'create' | 'update' | 'deactivate' | 'activate' | 'delete' | 'relations'

export const FIRST_LP_YEAR = 1948
export const SERVICE_MAX_DURATION = 1440
export const RENTAL_MAX_DAYS = 30

export const euro = new Intl.NumberFormat('es-ES', {style: 'currency', currency: 'EUR'})

const normalize = (value: string) => value.trim().toLocaleLowerCase('es')

function compareText(left: string, right: string): number {
  return left.localeCompare(right, 'es', {sensitivity: 'base'})
}

function matchesStatus(active: boolean, filter: StatusFilter): boolean {
  return filter === 'all' || (filter === 'active' ? active : !active)
}

export function filterAndSortVinyls(
  vinyls: Vinyl[],
  query: string,
  status: StatusFilter,
  stock: StockFilter,
  genre: string,
  sort: VinylSort,
): Vinyl[] {
  const needle = normalize(query)
  return vinyls
    .filter((vinyl) => {
      if (!matchesStatus(vinyl.is_active, status)) return false
      if (stock === 'in-stock' && vinyl.stock === 0) return false
      if (stock === 'out-of-stock' && vinyl.stock > 0) return false
      if (genre && (vinyl.genre ?? '') !== genre) return false
      if (!needle) return true
      return [vinyl.name, vinyl.author, vinyl.genre ?? '', vinyl.label ?? '', String(vinyl.id)]
        .join(' ')
        .toLocaleLowerCase('es')
        .includes(needle)
    })
    .sort((left, right) => {
      switch (sort) {
        case 'name-desc': return -compareText(left.name, right.name)
        case 'price-asc': return left.price - right.price
        case 'price-desc': return right.price - left.price
        case 'stock-asc': return left.stock - right.stock
        case 'newest': return right.id - left.id
        default: return compareText(left.name, right.name)
      }
    })
}

export function vinylGenres(vinyls: Vinyl[]): string[] {
  return Array.from(new Set(vinyls.flatMap((vinyl) => vinyl.genre ? [vinyl.genre] : []))).sort(compareText)
}

export function filterAndSortServices(
  services: Service[],
  query: string,
  status: StatusFilter,
  sort: ServiceSort,
): Service[] {
  const needle = normalize(query)
  return services
    .filter((service) => {
      if (!matchesStatus(service.is_active, status)) return false
      if (!needle) return true
      return [service.name, service.description, String(service.id)]
        .join(' ')
        .toLocaleLowerCase('es')
        .includes(needle)
    })
    .sort((left, right) => {
      switch (sort) {
        case 'name-desc': return -compareText(left.name, right.name)
        case 'price-asc': return left.price - right.price
        case 'price-desc': return right.price - left.price
        case 'duration-asc': return left.duration_minutes - right.duration_minutes
        case 'newest': return right.id - left.id
        default: return compareText(left.name, right.name)
      }
    })
}

export function vinylToInput(vinyl: Vinyl, overrides: Partial<VinylInput> = {}): VinylInput {
  return {
    name: vinyl.name,
    author: vinyl.author,
    price: vinyl.price,
    stock: vinyl.stock,
    is_active: vinyl.is_active,
    genre: vinyl.genre,
    release_year: vinyl.release_year,
    cover_url: vinyl.cover_url,
    description: vinyl.description,
    label: vinyl.label,
    rental_price: vinyl.rental_price,
    rental_days: vinyl.rental_days,
    rental_available: vinyl.rental_available,
    ...overrides,
  }
}

export function serviceToInput(service: Service, overrides: Partial<ServiceInput> = {}): ServiceInput {
  return {
    name: service.name,
    description: service.description,
    price: service.price,
    duration_minutes: service.duration_minutes,
    is_active: service.is_active,
    ...overrides,
  }
}

export type VinylFormValues = {
  name: string
  author: string
  price: string
  stock: string
  genre: string
  releaseYear: string
  coverUrl: string
  label: string
  description: string
  rentalPrice: string
  rentalDays: string
  rentalAvailable: boolean
  isActive: boolean
}

export type VinylFormErrors = Partial<Record<keyof VinylFormValues, string>>

export function initialVinylFormValues(vinyl?: Vinyl): VinylFormValues {
  return {
    name: vinyl?.name ?? '',
    author: vinyl?.author ?? '',
    price: vinyl ? String(vinyl.price) : '',
    stock: vinyl ? String(vinyl.stock) : '0',
    genre: vinyl?.genre ?? '',
    releaseYear: vinyl?.release_year != null ? String(vinyl.release_year) : '',
    coverUrl: vinyl?.cover_url ?? '',
    label: vinyl?.label ?? '',
    description: vinyl?.description ?? '',
    rentalPrice: vinyl?.rental_price != null ? String(vinyl.rental_price) : '',
    rentalDays: String(vinyl?.rental_days ?? 7),
    rentalAvailable: vinyl?.rental_available ?? true,
    isActive: vinyl?.is_active ?? true,
  }
}

function parseDecimal(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null
  return Number(normalized)
}

function parseInteger(value: string): number | null {
  const trimmed = value.trim()
  return /^\d+$/.test(trimmed) ? Number(trimmed) : null
}

export function validateVinylForm(values: VinylFormValues, currentYear = new Date().getFullYear()): VinylFormErrors {
  const errors: VinylFormErrors = {}
  if (!values.name.trim()) errors.name = 'Introduce el título del disco.'
  else if (values.name.trim().length > 200) errors.name = 'El título admite como máximo 200 caracteres.'
  if (!values.author.trim()) errors.author = 'Introduce el artista o grupo.'
  else if (values.author.trim().length > 200) errors.author = 'El artista admite como máximo 200 caracteres.'
  if (parseDecimal(values.price) === null) errors.price = 'Introduce un precio mayor o igual que 0 con hasta dos decimales.'
  if (parseInteger(values.stock) === null) errors.stock = 'El stock debe ser un número entero mayor o igual que 0.'
  if (values.genre.trim().length > 100) errors.genre = 'El género admite como máximo 100 caracteres.'
  if (values.label.trim().length > 100) errors.label = 'El sello admite como máximo 100 caracteres.'
  if (values.description.trim().length > 2000) errors.description = 'La descripción admite como máximo 2000 caracteres.'
  if (values.releaseYear.trim()) {
    const year = parseInteger(values.releaseYear)
    if (year === null || year < FIRST_LP_YEAR || year > currentYear) {
      errors.releaseYear = `El año debe estar entre ${FIRST_LP_YEAR} y ${currentYear}.`
    }
  }
  if (values.coverUrl.trim() && !/^https?:\/\/\S+$/i.test(values.coverUrl.trim())) {
    errors.coverUrl = 'La portada debe ser una URL que empiece por http:// o https://.'
  }
  if (values.rentalPrice.trim() && parseDecimal(values.rentalPrice) === null) {
    errors.rentalPrice = 'Introduce un precio de alquiler mayor o igual que 0 o déjalo vacío.'
  }
  const rentalDays = parseInteger(values.rentalDays)
  if (rentalDays === null || rentalDays < 1 || rentalDays > RENTAL_MAX_DAYS) {
    errors.rentalDays = `Los días de alquiler deben estar entre 1 y ${RENTAL_MAX_DAYS}.`
  }
  return errors
}

const optionalText = (value: string) => value.trim() || null

export function toVinylInput(values: VinylFormValues): VinylInput {
  return {
    name: values.name.trim(),
    author: values.author.trim(),
    price: parseDecimal(values.price) ?? 0,
    stock: parseInteger(values.stock) ?? 0,
    is_active: values.isActive,
    genre: optionalText(values.genre),
    release_year: values.releaseYear.trim() ? parseInteger(values.releaseYear) : null,
    cover_url: optionalText(values.coverUrl),
    description: optionalText(values.description),
    label: optionalText(values.label),
    rental_price: values.rentalPrice.trim() ? parseDecimal(values.rentalPrice) : null,
    rental_days: parseInteger(values.rentalDays) ?? 7,
    rental_available: values.rentalAvailable,
  }
}

export type ServiceFormValues = {
  name: string
  description: string
  price: string
  durationMinutes: string
  isActive: boolean
}

export type ServiceFormErrors = Partial<Record<keyof ServiceFormValues, string>>

export function initialServiceFormValues(service?: Service): ServiceFormValues {
  return {
    name: service?.name ?? '',
    description: service?.description ?? '',
    price: service ? String(service.price) : '',
    durationMinutes: service ? String(service.duration_minutes) : '',
    isActive: service?.is_active ?? true,
  }
}

export function validateServiceForm(values: ServiceFormValues): ServiceFormErrors {
  const errors: ServiceFormErrors = {}
  if (!values.name.trim()) errors.name = 'Introduce el nombre del servicio.'
  else if (values.name.trim().length > 150) errors.name = 'El nombre admite como máximo 150 caracteres.'
  if (parseDecimal(values.price) === null) errors.price = 'Introduce un precio mayor o igual que 0 con hasta dos decimales.'
  const duration = parseInteger(values.durationMinutes)
  if (duration === null || duration < 1 || duration > SERVICE_MAX_DURATION) {
    errors.durationMinutes = `La duración debe ser un número entero de minutos entre 1 y ${SERVICE_MAX_DURATION}.`
  }
  return errors
}

export function toServiceInput(values: ServiceFormValues): ServiceInput {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    price: parseDecimal(values.price) ?? 0,
    duration_minutes: parseInteger(values.durationMinutes) ?? 1,
    is_active: values.isActive,
  }
}

const entityNames: Record<CatalogEntity, {singular: string; article: string}> = {
  vinyl: {singular: 'disco', article: 'El'},
  service: {singular: 'servicio', article: 'El'},
}

export const deleteBlockedMessages: Record<CatalogEntity, string> = {
  vinyl: 'Este disco está vinculado a pedidos o alquileres y la API no permite eliminarlo. Desactívalo para ocultarlo del catálogo móvil conservando el historial.',
  service: 'Este servicio tiene reservas asociadas (en cualquier estado) y la API no permite eliminarlo. Desactívalo para que no admita nuevas reservas conservando el historial.',
}

export function catalogErrorMessage(error: ApiError, entity: CatalogEntity, operation: CatalogOperation): string {
  const {singular, article} = entityNames[entity]
  if (error.kind === 'network') {
    return operation === 'create' || operation === 'update'
      ? 'No se pudo conectar con la API. Tus datos se conservan: comprueba el servicio y reintenta el envío.'
      : 'No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo.'
  }
  if (error.kind === 'invalid-response') {
    return 'La API devolvió datos incompatibles con el contrato. Actualiza la vista o inténtalo de nuevo.'
  }
  if (error.kind === 'configuration' || error.kind === 'invalid-request') return error.message
  if (error.status === 401 || error.kind === 'unauthorized') {
    return 'La sesión administrativa ya no es válida. Inicia sesión de nuevo para continuar.'
  }
  if (error.status === 400 || error.status === 422) {
    return `Revisa los campos enviados. ${error.message}`
  }
  if (error.status === 404) {
    return `${article} ${singular} ya no existe o fue eliminado por otra sesión. Actualiza el listado.`
  }
  if (error.status === 409) {
    return operation === 'delete'
      ? deleteBlockedMessages[entity]
      : `Los datos del ${singular} han cambiado o entran en conflicto con otros registros. Revisa la información y vuelve a intentarlo.`
  }
  return error.message
}

export function canRetry(error: ApiError): boolean {
  return error.kind === 'network' || (error.kind === 'http' && (error.status ?? 0) >= 500)
}
