import type {ApiError, Reservation, ReservationInput, ReservationStatus, Service} from '../contracts'

// Business rules from SDD/specs/004-reservations (RN-2, RN-7, RN-8); the server stays authoritative.
export const OPENING_MINUTES = 10 * 60
export const CLOSING_MINUTES = 20 * 60
export const AGENDA_HOURS = Array.from({length: 10}, (_, index) => 10 + index)

export type AgendaView = 'agenda' | 'list'
export type StatusFilterValue = ReservationStatus | 'all' | 'active'
export type ReservationOperation = 'list' | 'detail' | 'create' | 'update' | 'transition' | 'delete'

export const statusLabels: Record<ReservationStatus, string> = {
  PENDING: 'Pendiente',
  CONFIRMED: 'Confirmada',
  CANCELLED: 'Cancelada',
  COMPLETED: 'Completada',
}

export const activeStatuses: ReservationStatus[] = ['PENDING', 'CONFIRMED']

export type Transition = {
  to: ReservationStatus
  label: string
  busyLabel: string
  description: string
}

const transitions: Record<ReservationStatus, Transition[]> = {
  PENDING: [
    {to: 'CONFIRMED', label: 'Confirmar', busyLabel: 'Confirmando…', description: 'La reserva quedará confirmada para el cliente.'},
    {to: 'CANCELLED', label: 'Cancelar reserva', busyLabel: 'Cancelando…', description: 'La reserva se conservará en el historial y su franja quedará libre.'},
  ],
  CONFIRMED: [
    {to: 'COMPLETED', label: 'Marcar completada', busyLabel: 'Guardando…', description: 'Registra que el servicio se ha prestado. Es un estado final.'},
    {to: 'CANCELLED', label: 'Cancelar reserva', busyLabel: 'Cancelando…', description: 'La reserva se conservará en el historial y su franja quedará libre.'},
  ],
  CANCELLED: [],
  COMPLETED: [],
}

/** Transitions offered by the desktop: cancelled and completed reservations are final. */
export function allowedTransitions(status: ReservationStatus): Transition[] {
  return transitions[status]
}

/** Only active reservations can be edited or reassigned (client, service or slot). */
export function canEditReservation(status: ReservationStatus): boolean {
  return activeStatuses.includes(status)
}

export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function fromMinutes(total: number): string {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function shortTime(time: string): string {
  return time.slice(0, 5)
}

export function toApiTime(time: string): string {
  return `${shortTime(time)}:00`
}

export function endTimeFor(startsAt: string, durationMinutes: number): string | null {
  if (!/^\d{2}:\d{2}/.test(startsAt)) return null
  return fromMinutes(toMinutes(startsAt) + durationMinutes)
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function parseIsoDate(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

export function shiftIsoDate(value: string, days: number): string {
  const date = parseIsoDate(value) ?? new Date()
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

export function isSunday(value: string): boolean {
  return parseIsoDate(value)?.getDay() === 0
}

export function formatLongDate(value: string): string {
  const date = parseIsoDate(value)
  return date
    ? new Intl.DateTimeFormat('es-ES', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}).format(date)
    : value
}

export function sortByStart(reservations: Reservation[]): Reservation[] {
  return [...reservations].sort((left, right) =>
    left.reservation_date.localeCompare(right.reservation_date) ||
    toMinutes(left.starts_at) - toMinutes(right.starts_at) ||
    left.id - right.id)
}

export function filterReservations(
  reservations: Reservation[],
  serviceId: number | null,
  status: StatusFilterValue,
): Reservation[] {
  return sortByStart(reservations.filter((reservation) => {
    if (serviceId !== null && reservation.service_id !== serviceId) return false
    if (status === 'active') return activeStatuses.includes(reservation.status)
    return status === 'all' || reservation.status === status
  }))
}

export function groupByHour(reservations: Reservation[]): Map<number, Reservation[]> {
  const groups = new Map<number, Reservation[]>(AGENDA_HOURS.map((hour) => [hour, []]))
  for (const reservation of sortByStart(reservations)) {
    const hour = Math.floor(toMinutes(reservation.starts_at) / 60)
    const bucket = groups.get(hour)
    if (bucket) bucket.push(reservation)
    else groups.set(hour, [reservation])
  }
  return new Map([...groups.entries()].sort(([left], [right]) => left - right))
}

export type ReservationFormValues = {
  clientId: string
  serviceId: string
  date: string
  startsAt: string
  status: ReservationStatus
  notes: string
}

export type ReservationFormErrors = Partial<Record<keyof ReservationFormValues, string>>

export function initialReservationFormValues(reservation: Reservation | undefined, defaultDate: string): ReservationFormValues {
  return {
    clientId: reservation ? String(reservation.client_id) : '',
    serviceId: reservation ? String(reservation.service_id) : '',
    date: reservation?.reservation_date ?? defaultDate,
    startsAt: reservation ? shortTime(reservation.starts_at) : '',
    status: reservation?.status ?? 'PENDING',
    notes: reservation?.notes ?? '',
  }
}

function isRescheduled(values: ReservationFormValues, previous?: Reservation): boolean {
  if (!previous) return true
  return previous.reservation_date !== values.date ||
    shortTime(previous.starts_at) !== values.startsAt ||
    String(previous.service_id) !== values.serviceId
}

export function validateReservationForm(
  values: ReservationFormValues,
  service: Service | undefined,
  previous: Reservation | undefined,
  now = new Date(),
): ReservationFormErrors {
  const errors: ReservationFormErrors = {}
  if (!values.clientId) errors.clientId = 'Selecciona el cliente.'
  if (!values.serviceId || !service) errors.serviceId = 'Selecciona el servicio.'
  else if (!service.is_active && String(previous?.service_id) !== values.serviceId) {
    errors.serviceId = 'Este servicio está inactivo y no admite nuevas reservas.'
  }
  const date = parseIsoDate(values.date)
  if (!date) errors.date = 'Selecciona una fecha válida.'
  if (!/^\d{2}:\d{2}$/.test(values.startsAt)) errors.startsAt = 'Indica la hora de inicio.'
  if (errors.date || errors.startsAt || !service || !isRescheduled(values, previous)) return errors

  if (isSunday(values.date)) errors.date = 'VinylLab cierra los domingos. Elige un día de lunes a sábado.'
  const start = toMinutes(values.startsAt)
  const end = start + service.duration_minutes
  if (start < OPENING_MINUTES || end > CLOSING_MINUTES) {
    errors.startsAt = `Con ${service.duration_minutes} min, la reserva debe empezar a las 10:00 o más tarde y terminar a las 20:00 o antes.`
  } else if (date) {
    const startDate = new Date(date)
    startDate.setHours(Math.floor(start / 60), start % 60, 0, 0)
    if (startDate < now) errors.startsAt = 'No se puede reservar ni mover una reserva a una hora pasada.'
  }
  return errors
}

export function toReservationInput(values: ReservationFormValues, service: Service): ReservationInput {
  return {
    client_id: Number(values.clientId),
    service_id: Number(values.serviceId),
    reservation_date: values.date,
    starts_at: toApiTime(values.startsAt),
    ends_at: toApiTime(endTimeFor(values.startsAt, service.duration_minutes) ?? values.startsAt),
    status: values.status,
    notes: values.notes.trim() || null,
  }
}

export function reservationToInput(reservation: Reservation, overrides: Partial<ReservationInput> = {}): ReservationInput {
  return {
    client_id: reservation.client_id,
    service_id: reservation.service_id,
    reservation_date: reservation.reservation_date,
    starts_at: reservation.starts_at,
    ends_at: reservation.ends_at,
    status: reservation.status,
    notes: reservation.notes,
    ...overrides,
  }
}

const serverDetails: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/Slot not available/i, () => 'La franja ya está ocupada por otra reserva activa.'],
  [/closed on Sundays/i, () => 'VinylLab cierra los domingos.'],
  [/between 10:00 and 20:00/i, () => 'La reserva debe estar entre las 10:00 y las 20:00.'],
  [/cannot start in the past/i, () => 'No se puede reservar ni mover una reserva al pasado.'],
  [/must last (\d+) minutes/i, (match) => `La reserva debe durar exactamente ${match[1]} minutos, la duración del servicio.`],
  [/Invalid time range/i, () => 'La hora de fin debe ser posterior a la de inicio.'],
  [/Service is not active/i, () => 'El servicio está inactivo y no admite nuevas reservas.'],
  [/Reservation not found/i, () => 'La reserva ya no existe.'],
  [/Service not found/i, () => 'El servicio seleccionado ya no existe.'],
  [/User not found/i, () => 'El cliente seleccionado ya no existe.'],
]

function translatedDetail(message: string): string | null {
  for (const [pattern, translate] of serverDetails) {
    const match = message.match(pattern)
    if (match) return translate(match)
  }
  return null
}

export function reservationErrorMessage(error: ApiError, operation: ReservationOperation): string {
  const isWrite = operation === 'create' || operation === 'update'
  if (error.kind === 'network') {
    return isWrite
      ? 'No se pudo conectar con la API. Tus datos se conservan: comprueba el servicio y reintenta el envío.'
      : 'No se pudo conectar con la API. Comprueba el servicio y vuelve a intentarlo.'
  }
  if (error.kind === 'invalid-response') {
    return 'La API devolvió datos incompatibles con el contrato. Actualiza la vista o inténtalo de nuevo.'
  }
  if (error.kind === 'configuration' || error.kind === 'invalid-request') return error.message
  if (error.status === 401 || error.kind === 'unauthorized') {
    return 'La sesión administrativa ha caducado o ya no es válida. Inicia sesión de nuevo para continuar.'
  }
  const detail = translatedDetail(error.message)
  if (error.status === 409) {
    return `${detail ?? 'La franja entra en conflicto con otra reserva activa.'} Elige otra hora o fecha; los demás datos se conservan.`
  }
  if (error.status === 400) return `${detail ?? 'La API rechazó la reserva.'} Revisa la fecha, la hora y el servicio.`
  if (error.status === 422) return `Revisa los campos enviados. ${error.message}`
  if (error.status === 404) {
    return detail && !/reserva ya no existe/.test(detail)
      ? `${detail} Actualiza los datos y vuelve a intentarlo.`
      : 'La reserva ya no existe o fue eliminada por otra sesión. Actualiza la agenda.'
  }
  if ((error.status ?? 0) >= 500) {
    return 'El servidor de reservas falló al procesar la solicitud. Vuelve a intentarlo en unos segundos.'
  }
  return error.message
}

export function canRetryReservation(error: ApiError): boolean {
  return error.kind === 'network' || (error.kind === 'http' && (error.status ?? 0) >= 500)
}

const preferencesKey = 'vinyllab.desktop.reservations'

export type AgendaPreferences = {date: string; view: AgendaView; clientId: number | null}

export function loadAgendaPreferences(today: string): AgendaPreferences {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(preferencesKey) ?? 'null') as Partial<AgendaPreferences> | null
    return {
      date: typeof stored?.date === 'string' && parseIsoDate(stored.date) ? stored.date : today,
      view: stored?.view === 'list' ? 'list' : 'agenda',
      clientId: Number.isInteger(stored?.clientId) && (stored?.clientId as number) > 0 ? stored?.clientId as number : null,
    }
  } catch {
    return {date: today, view: 'agenda', clientId: null}
  }
}

export function saveAgendaPreferences(preferences: AgendaPreferences): void {
  try {
    window.sessionStorage.setItem(preferencesKey, JSON.stringify(preferences))
  } catch {
    // Storage may be unavailable; the agenda keeps working with in-memory state.
  }
}
