import {describe, expect, it} from 'vitest'
import type {Reservation, Service} from '../contracts'
import {
  allowedTransitions,
  canEditReservation,
  filterReservations,
  groupByHour,
  initialReservationFormValues,
  reservationErrorMessage,
  shiftIsoDate,
  toReservationInput,
  validateReservationForm,
} from './reservation-utils'

const service: Service = {id: 3, name: 'Limpieza', description: '', price: 10, duration_minutes: 45, is_active: true}

const reservation: Reservation = {
  id: 1, client_id: 7, service_id: 3, reservation_date: '2030-06-12', starts_at: '10:00:00',
  ends_at: '10:45:00', status: 'PENDING', notes: null,
}

const now = new Date(2030, 5, 12, 12, 0)

describe('validateReservationForm', () => {
  const valid = {...initialReservationFormValues(undefined, '2030-06-13'), clientId: '7', serviceId: '3', startsAt: '19:15'}

  it('aplica horario de lunes a sábado de 10:00 a 20:00 con la duración del servicio', () => {
    expect(validateReservationForm(valid, service, undefined, now)).toEqual({})
    expect(validateReservationForm({...valid, startsAt: '19:30'}, service, undefined, now).startsAt).toMatch(/20:00/)
    expect(validateReservationForm({...valid, startsAt: '09:30'}, service, undefined, now).startsAt).toBeDefined()
    expect(validateReservationForm({...valid, date: '2030-06-16'}, service, undefined, now).date).toMatch(/domingos/)
    expect(validateReservationForm({...valid, date: '2030-06-12', startsAt: '11:00'}, service, undefined, now).startsAt).toMatch(/pasada/)
  })

  it('permite editar una reserva pasada sin moverla, pero no reprogramarla al pasado', () => {
    const past = {...reservation, starts_at: '10:00:00'}
    const values = initialReservationFormValues(past, '2030-06-12')
    expect(validateReservationForm({...values, notes: 'Atendido'}, service, past, now)).toEqual({})
    expect(validateReservationForm({...values, startsAt: '11:00'}, service, past, now).startsAt).toBeDefined()
  })

  it('rechaza servicios inactivos solo para nuevas asignaciones', () => {
    const inactive = {...service, is_active: false}
    expect(validateReservationForm(valid, inactive, undefined, now).serviceId).toMatch(/inactivo/)
    const values = initialReservationFormValues(reservation, '2030-06-12')
    expect(validateReservationForm(values, inactive, reservation, now).serviceId).toBeUndefined()
  })

  it('calcula la hora de fin con la duración del servicio', () => {
    expect(toReservationInput({...valid, notes: '  '}, service)).toEqual({
      client_id: 7, service_id: 3, reservation_date: '2030-06-13', starts_at: '19:15:00', ends_at: '20:00:00',
      status: 'PENDING', notes: null,
    })
  })
})

describe('transiciones y agenda', () => {
  it('solo ofrece transiciones y edición sobre reservas activas', () => {
    expect(allowedTransitions('PENDING').map((item) => item.to)).toEqual(['CONFIRMED', 'CANCELLED'])
    expect(allowedTransitions('CONFIRMED').map((item) => item.to)).toEqual(['COMPLETED', 'CANCELLED'])
    expect(allowedTransitions('CANCELLED')).toEqual([])
    expect(allowedTransitions('COMPLETED')).toEqual([])
    expect(canEditReservation('CONFIRMED')).toBe(true)
    expect(canEditReservation('CANCELLED')).toBe(false)
  })

  it('filtra localmente por servicio y estado y agrupa por hora', () => {
    const list = [
      {...reservation, id: 2, starts_at: '12:30:00', ends_at: '13:15:00', status: 'CANCELLED' as const},
      reservation,
      {...reservation, id: 3, service_id: 4, starts_at: '12:00:00', ends_at: '12:45:00', status: 'CONFIRMED' as const},
    ]
    expect(filterReservations(list, null, 'active').map((item) => item.id)).toEqual([1, 3])
    expect(filterReservations(list, 3, 'all').map((item) => item.id)).toEqual([1, 2])
    expect(groupByHour(list).get(12)?.map((item) => item.id)).toEqual([3, 2])
    expect(groupByHour(list).get(15)).toEqual([])
  })

  it('desplaza fechas respetando cambios de mes', () => {
    expect(shiftIsoDate('2030-06-30', 1)).toBe('2030-07-01')
    expect(shiftIsoDate('2030-03-01', -1)).toBe('2030-02-28')
  })
})

describe('reservationErrorMessage', () => {
  it('traduce los errores del servidor y explica cómo continuar', () => {
    expect(reservationErrorMessage({kind: 'http', status: 409, message: 'La operación entra en conflicto con los datos actuales. Slot not available'}, 'create'))
      .toMatch(/ocupada.*Elige otra hora/)
    expect(reservationErrorMessage({kind: 'http', status: 400, message: 'La API rechazó los datos enviados. Reservation must last 45 minutes'}, 'update'))
      .toMatch(/45 minutos/)
    expect(reservationErrorMessage({kind: 'http', status: 500, message: 'x'}, 'list')).toMatch(/servidor/)
    expect(reservationErrorMessage({kind: 'unauthorized', status: 401, message: 'x'}, 'list')).toMatch(/sesión/)
    expect(reservationErrorMessage({kind: 'http', status: 404, message: 'El recurso solicitado ya no existe. User not found'}, 'update')).toMatch(/cliente/)
  })
})
